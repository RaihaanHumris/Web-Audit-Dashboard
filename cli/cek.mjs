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

program.parseAsync(process.argv).catch(handleCommandError);
