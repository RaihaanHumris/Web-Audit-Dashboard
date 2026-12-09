import { readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pc from "picocolors";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(scriptDir, "..", ".env.local");
export const configPath = path.join(os.homedir(), ".web-auditor-cli.json");
export const DEFAULT_URL = "https://dev.raihaanhumris.my.id";
export { pc };

export async function readProjectEnv() {
  try {
    const text = await readFile(envPath, "utf8");
    const values = {};
    for (const line of text.split(/\r?\n/)) {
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

export async function readConfig() {
  try {
    const parsed = JSON.parse(await readFile(configPath, "utf8"));
    return { url: typeof parsed.url === "string" ? parsed.url : "", key: typeof parsed.key === "string" ? parsed.key : "" };
  } catch {
    return { url: "", key: "" };
  }
}

export async function getConfig(overrides = {}) {
  const saved = await readConfig();
  const env = await readProjectEnv();
  const rawUrl = overrides.url || saved.url || process.env.WEB_AUDITOR_URL || process.env.AUDITOR_URL || env.WEB_AUDITOR_URL || env.AUDITOR_URL || env.NEXT_PUBLIC_APP_URL || env.VERCEL_URL || DEFAULT_URL;
  const key = overrides.key || saved.key || process.env.CLI_API_KEY || env.CLI_API_KEY || "";
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`).origin;
  } catch {
    throw new Error("URL server tidak valid. Gunakan URL seperti https://auditor.example.com.");
  }
  return { url, key: key.trim() };
}

export async function saveConfig({ url, key }) {
  const config = await getConfig({ url, key });
  if (!config.key) throw new Error("CLI_API_KEY belum tersedia. Gunakan --key atau atur CLI_API_KEY di .env.local.");
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  return config;
}

export async function fetchApi(apiPath, options = {}) {
  const config = await getConfig();
  if (!config.key) throw new Error(`CLI_API_KEY belum dikonfigurasi. Jalankan cek config --url ${config.url} --key <CLI_API_KEY>.`);

  let response;
  try {
    response = await fetch(new URL(apiPath, `${config.url}/`), {
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${config.key}`,
        ...options.headers,
      },
    });
  } catch (error) {
    throw new Error(`Gagal terhubung ke ${config.url}: ${error instanceof Error ? error.message : "koneksi gagal"}`);
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error(`Server merespons ${response.status} ${response.statusText} tanpa JSON. Periksa URL dan CLI_API_KEY.`);
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error || `Request gagal (HTTP ${response.status})`);
  return data;
}

export function findProjects(projects, query) {
  const normalized = query.trim().toLowerCase();
  return projects.filter((project) => `${project.name} ${project.url}`.toLowerCase().includes(normalized));
}

export function printProjectsTable(projects) {
  const columns = [
    ["No", 3], ["Nama", 24], ["URL", 34], ["Status", 10], ["Latency", 10], ["Health Score", 12], ["Total Issues", 12],
  ];
  const border = `+${columns.map(([, width]) => "-".repeat(width + 2)).join("+")}+`;
  console.log(border);
  console.log(`|${columns.map(([label, width]) => ` ${String(label).padEnd(width)} `).join("|")}|`);
  console.log(border);
  for (const [index, project] of projects.entries()) {
    const online = Boolean(project.isOnline);
    const values = [
      String(index + 1),
      project.name,
      project.url,
      online ? "ONLINE" : "OFFLINE",
      project.lastChecked ? `${project.responseTime} ms` : "—",
      project.lastChecked ? `${project.healthScore}/100` : "—",
      String(project.issues?.length ?? 0),
    ];
    console.log(`|${values.map((value, columnIndex) => {
      const cell = String(value).length > columns[columnIndex][1]
        ? `${String(value).slice(0, columns[columnIndex][1] - 1)}…`
        : String(value);
      const padded = cell.padEnd(columns[columnIndex][1]);
      return ` ${columnIndex === 3 ? (online ? pc.green(padded) : pc.red(padded)) : padded} `;
    }).join("|")}|`);
  }
  if (projects.length === 0) console.log("| Tidak ada proyek yang ditemukan.");
  console.log(border);
}

export function printProjectDetails(project) {
  console.log(`\n${pc.bold(project.name)} · ${project.url}`);
  console.log(`Status: ${project.isOnline ? pc.green(`ONLINE (${project.status})`) : pc.red("OFFLINE")}  |  Health: ${project.healthScore}/100  |  Latency: ${project.responseTime} ms`);
  console.log(`Terakhir dicek: ${project.lastChecked || "Belum pernah"}  |  Total issues: ${project.issues?.length ?? 0}`);
  printIssues(project);
}

export function printIssues(project) {
  const issues = Array.isArray(project.issues) ? project.issues : [];
  console.log(`\n${pc.bold(project.name)} ${pc.dim(`(${project.url})`)}`);
  if (issues.length === 0) {
    console.log(pc.green("  Tidak ada celah atau bug tersimpan."));
    return;
  }
  for (const issue of issues) {
    const severity = issue.severity === "high" ? pc.red("KRITIS") : issue.severity === "medium" ? pc.yellow("SEDANG") : pc.cyan("RENDAH");
    console.log(`  ${severity} · ${issue.type} · ${issue.title}`);
    console.log(`  ${pc.dim(`Solusi: ${issue.solution}`)}`);
  }
}

export async function handleCommandError(error) {
  console.error(pc.red(`Error: ${error instanceof Error ? error.message : String(error)}`));
  process.exitCode = 1;
}
