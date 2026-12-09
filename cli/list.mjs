#!/usr/bin/env node

import { Command } from "commander";
import { fetchApi, findProjects, handleCommandError, printIssues, printProjectsTable } from "./shared.mjs";

const program = new Command();
program.name("list").description("Daftar proyek dan temuan Web Auditor");

program.command("project").alias("projects").description("Tampilkan seluruh proyek").action(async () => {
  printProjectsTable(await fetchApi("/api/projects"));
});

program.command("bug [nama]").description("Tampilkan celah dan bug pada proyek (kosong = semua)").action(async (query) => {
  const projects = await fetchApi("/api/projects");
  const selected = query ? findProjects(projects, query) : projects;
  if (query && selected.length === 0) throw new Error(`Proyek '${query}' tidak ditemukan.`);
  selected.forEach(printIssues);
});

program.parseAsync(process.argv).catch(handleCommandError);
