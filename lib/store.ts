import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AuditResult, Issue, Project, Severity } from "@/lib/types";

export type { AuditResult, Issue, Project, Severity } from "@/lib/types";

const PENALTY: Record<Severity, number> = { high: 20, medium: 10, low: 5 };

export function scoreOf(issues: Issue[]): number {
  const lost = issues.reduce((sum, issue) => sum + PENALTY[issue.severity], 0);
  return Math.max(0, Math.min(100, 100 - lost));
}

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "projects.json");

async function readFileSafe(): Promise<Project[]> {
  try {
    const parsed = JSON.parse(await readFile(DATA_FILE, "utf8"));
    return Array.isArray(parsed) ? (parsed as Project[]) : [];
  } catch {
    return [];
  }
}

async function writeFileSafe(projects: Project[]) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(projects, null, 2), "utf8");
}

// ponytail: satu antrean agar scan paralel tidak saling menimpa file.
// Pindah ke SQLite saat data tumbuh atau butuh query riwayat.
let tail: Promise<unknown> = Promise.resolve();
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task);
  tail = run.catch(() => undefined);
  return run;
}

export function listProjects(): Promise<Project[]> {
  return exclusive(readFileSafe);
}

export function addProject(name: string, url: string): Promise<Project> {
  return exclusive(async () => {
    const projects = await readFileSafe();
    const project: Project = {
      id: crypto.randomUUID(),
      name,
      url,
      lastChecked: null,
      status: 0,
      isOnline: false,
      responseTime: 0,
      healthScore: 0,
      issues: [],
    };
    projects.push(project);
    await writeFileSafe(projects);
    return project;
  });
}

export function removeProject(id: string): Promise<boolean> {
  return exclusive(async () => {
    const projects = await readFileSafe();
    const next = projects.filter((p) => p.id !== id);
    if (next.length === projects.length) return false;
    await writeFileSafe(next);
    return true;
  });
}

export function updateProject(id: string, result: AuditResult): Promise<Project | null> {
  return exclusive(async () => {
    const projects = await readFileSafe();
    const index = projects.findIndex((p) => p.id === id);
    if (index === -1) return null;
    projects[index] = { ...projects[index], ...result };
    await writeFileSafe(projects);
    return projects[index];
  });
}
