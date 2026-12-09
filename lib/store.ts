import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  AppSettings,
  AuditResult,
  Issue,
  LogEntry,
  LogKind,
  Project,
  Severity,
} from "@/lib/types";
import { DEFAULT_SETTINGS } from "@/lib/types";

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

// ---------- log & settings (file terpisah, antrean yang sama) ----------

const LOGS_FILE = path.join(DATA_DIR, "logs.json");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

async function readArray<T>(file: string): Promise<T[]> {
  try {
    const parsed = JSON.parse(await readFile(file, "utf8"));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeJson(file: string, value: unknown) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(file, JSON.stringify(value, null, 2), "utf8");
}

export function listLogs(): Promise<LogEntry[]> {
  return exclusive(() => readArray<LogEntry>(LOGS_FILE));
}

export function addLog(input: { projectId: string; kind: LogKind; message: string }): Promise<LogEntry> {
  return exclusive(async () => {
    const logs = await readArray<LogEntry>(LOGS_FILE);
    const entry: LogEntry = {
      id: crypto.randomUUID(),
      projectId: input.projectId,
      kind: input.kind,
      message: input.message,
      createdAt: new Date().toISOString(),
    };
    logs.unshift(entry);
    await writeJson(LOGS_FILE, logs.slice(0, 500));
    return entry;
  });
}

export function removeLog(id: string): Promise<boolean> {
  return exclusive(async () => {
    const logs = await readArray<LogEntry>(LOGS_FILE);
    const next = logs.filter((log) => log.id !== id);
    if (next.length === logs.length) return false;
    await writeJson(LOGS_FILE, next);
    return true;
  });
}

export function getSettings(): Promise<AppSettings> {
  return exclusive(readFileSafeSettings);
}

export function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  return exclusive(async () => {
    const current = await readFileSafeSettings();
    const next: AppSettings = { ...current, ...patch };
    await writeJson(SETTINGS_FILE, next);
    return next;
  });
}

async function readFileSafeSettings(): Promise<AppSettings> {
  try {
    const parsed = JSON.parse(await readFile(SETTINGS_FILE, "utf8")) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
