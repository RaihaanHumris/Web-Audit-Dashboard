#!/usr/bin/env node

import { Command } from "commander";
import { fetchApi, handleCommandError, pc } from "./shared.mjs";

const program = new Command();
program.name("sync").description("Sinkronisasi proyek Vercel");

program.command("project").alias("vercel").description("Tarik proyek terbaru dari Vercel").action(async () => {
  const result = await fetchApi("/api/vercel/sync", { method: "POST" });
  console.log(pc.green(`Sinkronisasi selesai: ${result.syncedCount} proyek baru ditambahkan.`));
  console.log(pc.dim(`${result.skippedCount} proyek dilewati dari ${result.totalVercelProjects} proyek Vercel.`));
});

program.parseAsync(process.argv).catch(handleCommandError);
