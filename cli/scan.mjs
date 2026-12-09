#!/usr/bin/env node

import { Command } from "commander";
import { fetchApi, findProjects, handleCommandError, printIssues, pc } from "./shared.mjs";

const program = new Command();
program.name("scan").description("Jalankan audit website dari terminal");

program.command("project <nama>").description("Audit satu proyek atau ketik 'semua'").action(async (query) => {
  const projects = await fetchApi("/api/projects");
  const selected = query.trim().toLowerCase() === "semua" ? projects : findProjects(projects, query);
  if (selected.length === 0) throw new Error(`Proyek '${query}' tidak ditemukan.`);

  for (const project of selected) {
    console.log(pc.cyan(`\nMemindai ${project.name} (${project.url})…`));
    const result = await fetchApi("/api/audit", {
      method: "POST",
      body: JSON.stringify({ id: project.id, url: project.url }),
    });
    const scoreColor = result.healthScore >= 80 ? pc.green : result.healthScore >= 50 ? pc.yellow : pc.red;
    console.log(`${pc.bold("Health Score:")} ${scoreColor(`${result.healthScore}/100`)} · ${result.isOnline ? pc.green("ONLINE") : pc.red("OFFLINE")} · ${result.responseTime} ms`);
    printIssues(result);
  }
});

program.parseAsync(process.argv).catch(handleCommandError);
