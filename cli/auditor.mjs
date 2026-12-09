#!/usr/bin/env node

import { readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import pc from "picocolors";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectEnvPath = path.resolve(scriptDir, "..", ".env.local");
const configPath = path.join(os.homedir(), ".web-auditor-cli.json");

async function readProjectEnv() {
  try {
    const source = await readFile(projectEnvPath, "utf8");
    const values = {};
    for (const line of source.split(/\r?\n/)) {
      const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (!match) continue;
      let value = match[2];
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      } else {
        value = value.replace(/\s+#.*$/, "");
      }
      values[match[1]] = value;
    }
    return values;
  } catch {
    return {};
  }
}

async function readConfig() {
  try {
    return JSON.parse(await readFile(configPath, "utf8"));
  } catch {
    return {};
  }
}

async function requireConfig() {
  const saved = await readConfig();
  const env = await readProjectEnv();
  const baseUrl = (saved.url || process.env.WEB_AUDITOR_URL || process.env.AUDITOR_URL || env.WEB_AUDITOR_URL || env.AUDITOR_URL || env.NEXT_PUBLIC_APP_URL || env.VERCEL_URL || "").trim();
  const key = (saved.key || process.env.CLI_API_KEY || env.CLI_API_KEY || "").trim();
  if (!baseUrl || !key) {
    throw new Error(`Konfigurasi belum lengkap. Jalankan: auditor config --url https://domain-vercel-anda --key <CLI_API_KEY> (file: ${configPath})`);
  }
  let normalizedUrl;
  try {
    normalizedUrl = new URL(/^https?:\/\//i.test(baseUrl) ? baseUrl : `https://${baseUrl}`).origin;
  } catch {
    throw new Error("URL server pada konfigurasi tidak valid.");
  }
  return { url: normalizedUrl, key };
}

async function api(endpoint, options = {}) {
  const config = await requireConfig();
  let response;
  try {
    response = await fetch(`${config.url}${endpoint}`, {
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${config.key}`,
        ...options.headers,
      },
    });
  } catch (error) {
    throw new Error(`Tidak dapat terhubung ke ${config.url}: ${error instanceof Error ? error.message : "koneksi gagal"}`);
  }
  const type = response.headers.get("content-type") || "";
  if (!type.includes("application/json")) {
    throw new Error(`Server membalas ${response.status} ${response.statusText} tanpa JSON. Periksa URL dan CLI_API_KEY.`);
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error || `Permintaan gagal (${response.status})`);
  return data;
}

function short(value, max) {
  const text = String(value ?? "—");
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function printTable(rows) {
  const columns = [
    { key: "no", label: "No", width: 3 },
    { key: "name", label: "Nama Proyek", width: 25 },
    { key: "url", label: "URL", width: 36 },
    { key: "status", label: "Status", width: 10 },
    { key: "response", label: "Response", width: 10 },
    { key: "score", label: "Health", width: 8 },
    { key: "issues", label: "Celah/Bug", width: 9 },
  ];
  const line = `+${columns.map(({ width }) => "-".repeat(width + 2)).join("+")}+`;
  console.log(line);
  console.log(`|${columns.map(({ label, width }) => ` ${label.padEnd(width)} `).join("|")}|`);
  console.log(line);
  if (rows.length === 0) {
    console.log(`| ${"Tidak ada proyek".padEnd(columns.reduce((sum, column) => sum + column.width + 3, -1))}|`);
  }
  rows.forEach((row, index) => {
    const values = {
      no: String(index + 1),
      name: short(row.name, 25),
      url: short(row.url, 36),
      status: row.isOnline ? "Online" : "Offline",
      response: row.lastChecked ? `${row.responseTime} ms` : "—",
      score: row.lastChecked ? `${row.healthScore}/100` : "—",
      issues: String(row.issues?.length ?? 0),
    };
    console.log(`|${columns.map(({ key, width }) => {
      const cell = values[key].padEnd(width);
      return ` ${key === "status" ? (row.isOnline ? pc.green(cell) : pc.red(cell)) : cell} `;
    }).join("|")}|`);
  });
  console.log(line);
}

function projectMatches(project, query) {
  const needle = query.trim().toLowerCase();
  return `${project.name} ${project.url}`.toLowerCase().includes(needle);
}

function printIssues(project) {
  console.log(`\n${pc.bold(project.name)} ${pc.dim(`(${project.url})`)}`);
  if (!project.issues?.length) {
    console.log(pc.green("  Tidak ada celah atau bug yang tersimpan."));
    return;
  }
  for (const issue of project.issues) {
    const severity = issue.severity === "high" ? pc.red("KRITIS") : issue.severity === "medium" ? pc.yellow("SEDANG") : pc.cyan("RENDAH");
    console.log(`  ${severity} · ${issue.type} · ${issue.title}`);
    console.log(`  ${pc.dim(`Solusi: ${issue.solution}`)}`);
  }
}

const program = new Command();
program.name("auditor").description("CLI Web Auditor untuk proyek, sinkronisasi, dan audit website").version("1.0.0");

program
  .command("config")
  .description("Simpan URL server dan API key untuk penggunaan CLI global")
  .option("--url <url>", "URL Web Auditor yang sudah di-deploy")
  .option("--key <key>", "Nilai CLI_API_KEY")
  .action(async (options) => {
    const existing = await readConfig();
    const env = await readProjectEnv();
    const url = options.url || existing.url || process.env.WEB_AUDITOR_URL || process.env.AUDITOR_URL || env.WEB_AUDITOR_URL || env.AUDITOR_URL || env.NEXT_PUBLIC_APP_URL || env.VERCEL_URL;
    const key = options.key || existing.key || process.env.CLI_API_KEY || env.CLI_API_KEY;
    if (!url || !key) {
      throw new Error("URL atau key belum tersedia. Isi --url/--key, environment, atau .env.local proyek.");
    }
    const normalizedUrl = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).origin;
    await writeFile(configPath, `${JSON.stringify({ url: normalizedUrl, key }, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    console.log(pc.green(`Konfigurasi tersimpan di ${configPath}`));
    console.log(pc.dim(`Server: ${normalizedUrl}`));
  });

program
  .command("list")
  .alias("status")
  .description("Tampilkan daftar proyek dan status audit")
  .action(async () => {
    const projects = await api("/api/projects");
    printTable(projects);
  });

program
  .command("sync")
  .description("Sinkronkan proyek dari akun Vercel")
  .action(async () => {
    const result = await api("/api/vercel/sync", { method: "POST" });
    console.log(pc.green(`Sinkronisasi selesai: ${result.syncedCount} proyek baru ditambahkan.`));
    console.log(pc.dim(`${result.skippedCount} dilewati dari ${result.totalVercelProjects} proyek Vercel.`));
  });

program
  .command("scan [query]")
  .description("Audit satu proyek berdasarkan nama/URL, atau semua proyek dengan --all")
  .option("--all", "Audit seluruh proyek secara berurutan")
  .action(async (query, options) => {
    const projects = await api("/api/projects");
    const selected = options.all ? projects : query ? projects.filter((project) => projectMatches(project, query)) : [];
    if (selected.length === 0) {
      throw new Error(query || options.all ? "Proyek yang cocok tidak ditemukan." : "Masukkan nama/URL proyek atau gunakan opsi --all.");
    }
    for (const project of selected) {
      console.log(pc.cyan(`\nMemindai ${project.name} (${project.url})…`));
      const result = await api("/api/audit", {
        method: "POST",
        body: JSON.stringify({ id: project.id, url: project.url }),
      });
      console.log(`${pc.bold("Health Score:")} ${result.healthScore}/100 · ${result.isOnline ? pc.green("Online") : pc.red("Offline")} · ${result.responseTime} ms`);
      printIssues(result);
    }
  });

program
  .command("issues [query]")
  .description("Tampilkan celah/bug tersimpan untuk proyek atau seluruh proyek")
  .action(async (query) => {
    const projects = await api("/api/projects");
    const selected = query ? projects.filter((project) => projectMatches(project, query)) : projects;
    if (query && selected.length === 0) throw new Error("Proyek yang cocok tidak ditemukan.");
    selected.forEach(printIssues);
  });

program.parseAsync(process.argv).catch((error) => {
  console.error(pc.red(`Error: ${error instanceof Error ? error.message : String(error)}`));
  process.exitCode = 1;
});
