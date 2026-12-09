#!/usr/bin/env node

import { Command } from "commander";
import { fetchApi, findProjects, handleCommandError, printProjectDetails, printProjectsTable, saveConfig, pc } from "./shared.mjs";

const program = new Command();
program.name("cek").description("Cek proyek dan konfigurasi Web Auditor");

program.command("project [nama]").description("Daftar proyek atau detail proyek tertentu").action(async (query) => {
  const projects = await fetchApi("/api/projects");
  if (!query) {
    printProjectsTable(projects);
    return;
  }
  const selected = findProjects(projects, query);
  if (selected.length === 0) throw new Error(`Proyek '${query}' tidak ditemukan.`);
  selected.forEach(printProjectDetails);
});

program.command("config")
  .description("Simpan URL server online dan CLI_API_KEY")
  .option("--url <url>", "URL server Web Auditor")
  .option("--key <key>", "CLI_API_KEY")
  .action(async ({ url, key }) => {
    const saved = await saveConfig({ url, key });
    console.log(pc.green("Konfigurasi CLI tersimpan."));
    console.log(`Server: ${saved.url}`);
  });

program.command("tech <nama-proyek>")
  .description("Deteksi framework, hosting, analytics, SDK, dan header yang terekspos")
  .action(async (query) => {
    const projects = await fetchApi("/api/projects");
    const selected = findProjects(projects, query);
    if (selected.length === 0) throw new Error(`Proyek '${query}' tidak ditemukan.`);

    for (const project of selected) {
      const result = await fetchApi("/api/tech-stack", {
        method: "POST",
        body: JSON.stringify({ url: project.url }),
      });
      console.log(`\n${pc.bold(project.name)} · ${project.url}`);
      if (result.technologies.length === 0) console.log(pc.dim("Tidak ada teknologi yang dikenali."));
      for (const item of result.technologies) {
        console.log(`  ${pc.cyan(item.category)} · ${item.name} (${item.confidence})${item.detail ? ` — ${item.detail}` : ""}`);
      }
      console.log(`  X-Powered-By: ${result.poweredByHidden ? pc.green("tersembunyi · aman") : pc.yellow("terekspos")}`);
      for (const header of result.exposedHeaders) {
        console.log(`  Header ${header.name}: ${header.value}${header.version ? ` · versi ${header.version}` : ""}`);
      }
    }
  });

program.parseAsync(process.argv).catch(handleCommandError);
