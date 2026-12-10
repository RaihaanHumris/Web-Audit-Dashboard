import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditIssues, deployLogs, projects, type ProjectRow } from "@/db/schema";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_SETTINGS,
  issueCategory,
  type AppSettings,
  type AuditResult,
  type Issue,
  type LogEntry,
  type LogKind,
  type Project,
  type Severity,
} from "@/lib/types";

export type { AuditResult, Issue, Project, Severity } from "@/lib/types";

const PENALTY: Record<Severity, number> = { high: 20, medium: 10, low: 5 };

export function scoreOf(issues: Issue[]): number {
  const lost = issues.reduce((sum, issue) => sum + PENALTY[issue.severity], 0);
  return Math.max(0, Math.min(100, 100 - lost));
}

// Kolom audit_issues menyimpan kategori; `type` di UI diturunkan lagi dari kategori itu.
const TYPE_BY_CATEGORY: Record<string, string> = {
  Security: "security",
  SEO: "seo",
  Performance: "offline",
  "Broken Links": "broken-link",
};

const toProject = (row: ProjectRow, issues: Issue[]): Project => ({
  id: row.id,
  name: row.name,
  url: row.url,
  stack: row.stack,
  lastChecked: row.lastChecked ? row.lastChecked.toISOString() : null,
  status: row.status,
  isOnline: row.isOnline,
  responseTime: row.responseTime,
  healthScore: row.healthScore,
  issues,
});

export async function listProjects(): Promise<Project[]> {
  const rows = await db.select().from(projects).orderBy(asc(projects.createdAt));
  if (rows.length === 0) return [];

  const issueRows = await db
    .select()
    .from(auditIssues)
    .where(inArray(auditIssues.projectId, rows.map((row) => row.id)));

  const grouped = new Map<string, Issue[]>();
  for (const issue of issueRows) {
    const list = grouped.get(issue.projectId) ?? [];
    list.push({
      id: issue.id,
      type: TYPE_BY_CATEGORY[issue.category] ?? issue.category.toLowerCase(),
      severity: issue.severity,
      title: issue.title,
      solution: issue.solution,
      ruleKey: issue.ruleKey ?? "legacy:" + issue.title,
      evidence: issue.evidence ?? "",
      status: issue.status ?? "open",
      ignoreReason: issue.ignoreReason ?? null,
    });
    grouped.set(issue.projectId, list);
  }

  return rows.map((row) => toProject(row, grouped.get(row.id) ?? []));
}

export async function getProjectStack(id: string): Promise<string | null> {
  const [row] = await db.select({ stack: projects.stack }).from(projects).where(eq(projects.id, id)).limit(1);
  return row?.stack ?? null;
}

export async function addProject(name: string, url: string, stack?: string): Promise<Project> {
  const [row] = await db.insert(projects).values({ name, url, stack: stack ?? null }).returning();
  return toProject(row, []);
}

export async function syncVercelProject(input: {
  name: string;
  url: string;
  stack: string;
}): Promise<{ created: boolean; project: Project }> {
  const [existing] = await db.select().from(projects).where(eq(projects.url, input.url)).limit(1);
  if (existing) {
    if (existing.name !== input.name || existing.stack !== input.stack) {
      const [updated] = await db
        .update(projects)
        .set({ name: input.name, stack: input.stack })
        .where(eq(projects.id, existing.id))
        .returning();
      return { created: false, project: toProject(updated, []) };
    }
    return { created: false, project: toProject(existing, []) };
  }

  const [createdRow] = await db
    .insert(projects)
    .values({ name: input.name, url: input.url, stack: input.stack })
    .returning();
  return { created: true, project: toProject(createdRow, []) };
}

export async function removeProject(id: string): Promise<boolean> {
  const removed = await db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id });
  return removed.length > 0;
}

export async function updateProject(id: string, result: AuditResult): Promise<Project | null> {
  const previous = await db.select().from(auditIssues).where(eq(auditIssues.projectId, id));
  const retained = new Map(previous.filter((x) => x.status === "ignored").map((x) => [x.ruleKey, x]));
  const persistedIssues = result.issues.map((issue) => {
    const ruleKey = issue.ruleKey ?? issue.type + ":" + issue.title;
    const old = retained.get(ruleKey);
    return { ...issue, ruleKey, evidence: issue.evidence ?? "", status: old ? "ignored" as const : "open" as const, ignoreReason: old?.ignoreReason ?? null };
  });
  const healthScore = scoreOf(persistedIssues.filter((issue) => issue.status === "open"));
  const [row] = await db
    .update(projects)
    .set({
      lastChecked: result.lastChecked ? new Date(result.lastChecked) : null,
      status: result.status,
      isOnline: result.isOnline,
      responseTime: result.responseTime,
      healthScore: result.isOnline ? healthScore : 0,
    })
    .where(eq(projects.id, id))
    .returning();

  if (!row) return null;

  // Temuan diganti utuh tiap scan — riwayat per audit tidak disimpan.
  await db.delete(auditIssues).where(eq(auditIssues.projectId, id));
  let savedIssues: Issue[] = [];
  if (persistedIssues.length > 0) {
    const inserted = await db.insert(auditIssues).values(
      persistedIssues.map((issue) => ({
        projectId: id,
        category: issueCategory(issue),
        severity: issue.severity,
        title: issue.title,
        solution: issue.solution,
        ruleKey: issue.ruleKey,
        evidence: issue.evidence,
        status: issue.status,
        ignoreReason: issue.ignoreReason,
      })),
    ).returning();
    savedIssues = inserted.map((issue) => ({
      id: issue.id,
      type: TYPE_BY_CATEGORY[issue.category] ?? issue.category.toLowerCase(),
      severity: issue.severity,
      title: issue.title,
      solution: issue.solution,
      ruleKey: issue.ruleKey,
      evidence: issue.evidence,
      status: issue.status,
      ignoreReason: issue.ignoreReason,
    }));
  }

  return toProject({ ...row, healthScore: result.isOnline ? healthScore : 0 }, savedIssues);
}

export async function updateIssueStatus(id: string, status: "open" | "ignored", ignoreReason: string | null) {
  const [issue] = await db.update(auditIssues).set({ status, ignoreReason: status === "ignored" ? ignoreReason : null }).where(eq(auditIssues.id, id)).returning();
  if (!issue) return null;
  const rows = await db.select().from(auditIssues).where(eq(auditIssues.projectId, issue.projectId));
  const score = scoreOf(rows.filter((item) => item.status === "open").map((item) => ({ severity: item.severity } as Issue)));
  const [project] = await db.update(projects).set({ healthScore: score }).where(eq(projects.id, issue.projectId)).returning();
  return { issue, project };
}

// ---------- deploy log ----------

export async function listLogs(): Promise<LogEntry[]> {
  const rows = await db.select().from(deployLogs).orderBy(desc(deployLogs.createdAt)).limit(500);
  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    kind: row.type,
    message: row.note,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function addLog(input: {
  projectId: string;
  kind: LogKind;
  message: string;
}): Promise<LogEntry> {
  const [row] = await db
    .insert(deployLogs)
    .values({ projectId: input.projectId, type: input.kind, note: input.message })
    .returning();

  return {
    id: row.id,
    projectId: row.projectId,
    kind: row.type,
    message: row.note,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function removeLog(id: string): Promise<boolean> {
  const removed = await db.delete(deployLogs).where(eq(deployLogs.id, id)).returning({ id: deployLogs.id });
  return removed.length > 0;
}

// ---------- settings (tetap file lokal, di luar cakupan tabel) ----------

const SETTINGS_FILE = path.join(process.cwd(), "data", "settings.json");

export async function getSettings(): Promise<AppSettings> {
  try {
    const parsed = JSON.parse(await readFile(SETTINGS_FILE, "utf8")) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const next: AppSettings = { ...(await getSettings()), ...patch };
  await mkdir(path.dirname(SETTINGS_FILE), { recursive: true });
  await writeFile(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf8");
  return next;
}
