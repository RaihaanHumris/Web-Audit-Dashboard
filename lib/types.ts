export type Severity = "high" | "medium" | "low";

export type Issue = {
  id?: string;
  type: string;
  severity: Severity;
  title: string;
  solution: string;
  ruleKey?: string;
  evidence?: string;
  status?: "open" | "ignored";
  ignoreReason?: string | null;
};

export type Project = {
  id: string;
  name: string;
  url: string;
  stack?: string | null;
  lastChecked: string | null;
  status: number;
  isOnline: boolean;
  responseTime: number;
  healthScore: number;
  issues: Issue[];
};

export type AuditResult = Omit<Project, "id" | "name" | "url">;

export type View =
  | "overview"
  | "projects"
  | "ssl"
  | "debugger"
  | "seo"
  | "speed"
  | "reports"
  | "logs"
  | "settings"
  | "cli-docs";

export type SslReport = {
  host: string;
  https: boolean;
  protocol: string | null;
  issuer: string | null;
  subject: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
  authorized: boolean | null;
  latencies: number[];
  error: string | null;
};

export type DomainReport = {
  isSubdomainPlatform: boolean;
  domain: string | null;
  status: string;
  daysRemaining: number | null;
  expiresAt: string | null;
  registeredAt: string | null;
  registrar: string | null;
  error?: string;
};

export type SpeedReport = {
  url: string;
  status: number;
  responseTime: number;
  htmlBytes: number;
  scripts: number;
  stylesheets: number;
  images: number;
  inlineScriptBytes: number;
  heavyImages: { src: string; bytes: number }[];
  suggestions: string[];
};

export type LogKind = "deploy" | "bug" | "todo";

export type LogEntry = {
  id: string;
  projectId: string;
  kind: LogKind;
  message: string;
  createdAt: string;
};

export type VercelSyncResult = {
  syncedCount: number;
  skippedCount: number;
  totalVercelProjects: number;
  newProjects: Project[];
};

export type AppSettings = {
  intervalMinutes: number;
  responseThresholdMs: number;
  webhookUrl: string;
};

export const DEFAULT_SETTINGS: AppSettings = {
  intervalMinutes: 0,
  responseThresholdMs: 1500,
  webhookUrl: "",
};

// Kategori ringkas untuk grafik distribusi temuan.
export function issueCategory(issue: Issue): "Security" | "Performance" | "SEO" | "Broken Links" {
  if (issue.type === "seo") return "SEO";
  if (issue.type === "broken-link") return "Broken Links";
  if (issue.type === "offline") return "Performance";
  return "Security";
}

export const scoreTone = (score: number) =>
  score >= 80
    ? "text-emerald-400 bg-emerald-500/15 ring-emerald-500/30"
    : score >= 50
      ? "text-amber-400 bg-amber-500/15 ring-amber-500/30"
      : "text-red-400 bg-red-500/15 ring-red-500/30";

export const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

export const checkedLabel = (iso: string | null) => {
  if (!iso) return "belum dipindai";
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} jam lalu`;
  return `${Math.floor(minutes / 1440)} hari lalu`;
};
