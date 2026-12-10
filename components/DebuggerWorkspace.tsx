"use client";import { readJson } from "@/lib/http";


import { useState } from "react";
import Swal from "sweetalert2";
import {
  Bug,
  Clock,
  Code2,
  Copy,
  Cpu,
  FileText,
  LoaderCircle,
  Monitor,
  Play,
  Printer,
  ShieldCheck,
  Smartphone,
  SquareArrowOutUpRight,
  Tablet,     
  X,
} from "lucide-react";
import { checkedLabel, scoreTone, type Project } from "@/lib/types";
import { downloadMarkdownReport, openPrintablePdfReport } from "@/lib/reportGenerator";
import { Toast } from "@/lib/swal";
import { buildSolution } from "@/lib/remediation";
import type { TechDetection, TechStackReport } from "@/lib/techDetector";

type DebugTab = "bugs" | "tester" | "preview" | "tech";
type Device = "desktop" | "tablet" | "mobile";

type DebugResult = {
  url: string;
  method: string;
  status: number;
  statusText: string;
  responseTime: number;
  headers: Record<string, string>;
  body: string;
  bodyTruncated?: boolean;
  error?: string;
};

const SEVERITY: Record<string, { label: string; className: string }> = {
  high: { label: "Kritis", className: "bg-red-500/15 text-red-400" },
  medium: { label: "Sedang", className: "bg-amber-500/15 text-amber-400" },
  low: { label: "Ringan", className: "bg-sky-500/15 text-sky-400" },
};

type Props = {
  projects: Project[];
  initialProjectId: string | null;
  initialTab?: DebugTab;
};

export default function DebuggerWorkspace({ projects, initialProjectId, initialTab = "bugs" }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(initialProjectId);
  const [tab, setTab] = useState<DebugTab>(initialTab);
  const [testPath, setTestPath] = useState("/");
  const [testMethod, setTestMethod] = useState<"GET" | "POST">("GET");
  const [result, setResult] = useState<DebugResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  const [techReport, setTechReport] = useState<TechStackReport | null>(null);
  const [scanningTech, setScanningTech] = useState(false);
  const [techError, setTechError] = useState<string | null>(null);
  const [issueOverrides, setIssueOverrides] = useState<Record<string, Project["issues"]>>({});
  const [issueFilter, setIssueFilter] = useState<"open" | "ignored">("open");
  const [scoreOverrides, setScoreOverrides] = useState<Record<string, number>>({});

  const project = projects.find((p) => p.id === selectedId) ?? projects[0] ?? null;
  const currentIssues = project ? issueOverrides[project.id] ?? project.issues : [];
  const solutionFor = (issue: Project["issues"][number]) => {
    const rule = issue.ruleKey ?? "";
    const contextual = rule.startsWith("missing:") || rule === "security:x-powered-by" || (project?.stack?.toLowerCase().includes("vite") && (rule.startsWith("seo:") || rule.startsWith("menu:")));
    return contextual ? buildSolution({ code: rule, stack: project?.stack, evidence: issue.evidence }) : issue.solution;
  };

  async function toggleIssue(issue: Project["issues"][number], status: "open" | "ignored") {
    if (!project || !issue.id) return;
    let ignoreReason: string | null = null;
    if (status === "ignored") {
      const answer = await Swal.fire({ title: "Abaikan temuan?", input: "text", inputLabel: "Alasan singkat", inputPlaceholder: "Contoh: ditangani oleh CDN", showCancelButton: true, confirmButtonText: "Abaikan", cancelButtonText: "Batal", confirmButtonColor: "#10b981", background: "#121214", color: "#f4f4f5", inputValidator: (value) => value.trim() ? undefined : "Alasan wajib diisi" });
      if (!answer.isConfirmed) return;
      ignoreReason = String(answer.value).trim();
    }
    try {
      const response = await fetch(`/api/issues/${issue.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status, ignoreReason }) });
      const result = await readJson<{ healthScore: number }>(response);
      setScoreOverrides((previous) => ({ ...previous, [project.id]: result.healthScore }));
      setIssueOverrides((previous) => ({ ...previous, [project.id]: currentIssues.map((item) => item.id === issue.id ? { ...item, status, ignoreReason } : item) }));
      void Toast.fire({ icon: "success", title: status === "ignored" ? "Temuan diabaikan" : "Temuan diaktifkan kembali" });
    } catch (error) { void Toast.fire({ icon: "error", title: error instanceof Error ? error.message : "Gagal mengubah status temuan" }); }
  }

  async function scanTechStack() {
    if (!project || scanningTech) return;
    setScanningTech(true);
    setTechError(null);
    try {
      const res = await fetch("/api/tech-stack", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: project.url }),
      });
      setTechReport(await readJson<TechStackReport>(res));
    } catch (err) {
      setTechError(err instanceof Error ? err.message : "Tech Stack scan gagal");
    } finally {
      setScanningTech(false);
    }
  }

  async function testRoute() {
    if (!project) return;
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch("/api/debug-test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: project.url, path: testPath || "/", method: testMethod }),
      });
      setResult(await readJson<DebugResult>(res));
    } catch (err) {
      setResult({
        url: `${project.url}${testPath || "/"}`,
        method: testMethod,
        status: 0,
        statusText: err instanceof Error ? err.message : "Test route gagal",
        responseTime: 0,
        headers: {},
        body: "",
        error: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setTesting(false);
    }
  }

  async function copyProjectUrl() {
    if (!project) return;
    try {
      await navigator.clipboard.writeText(project.url);
      void Toast.fire({ icon: "success", title: "Kode berhasil disalin" });
    } catch {
      void Toast.fire({ icon: "error", title: "Gagal menyalin URL proyek" });
    }
  }

  if (projects.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-white/[0.08] p-12 text-center text-sm text-zinc-500">
        Belum ada proyek untuk didebug. Tambahkan website di menu Daftar Proyek &amp; Audit.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-zinc-400">
            Uji route, telusuri temuan, dan cek tampilan responsif per proyek.
          </p>
        </div>
        {project && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <select
              value={project.id}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setResult(null);
                setTechReport(null);
                setTechError(null);
              }}
              className="max-w-[220px] rounded-md border border-white/[0.08] bg-zinc-900/40 px-3 py-2 text-sm text-zinc-200 outline-none focus:border-emerald-500/60"
            >
              {projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            {project.lastChecked !== null && (
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${scoreTone(scoreOverrides[project.id] ?? project.healthScore)}`}>
                Skor {scoreOverrides[project.id] ?? project.healthScore}
              </span>
            )}
            <button
              onClick={() => void copyProjectUrl()}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.06]"
            >
              <Copy className="size-3.5" /> Copy URL
            </button>
            <button
              onClick={() => downloadMarkdownReport(project)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.06]"
            >
              <FileText className="size-3.5" /> Export .MD
            </button>
            <button
              onClick={() => {
                try { openPrintablePdfReport(project); }
                catch (err) { void Toast.fire({ icon: "error", title: err instanceof Error ? err.message : "Gagal membuka laporan PDF" }); }
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.06]"
            >
              <Printer className="size-3.5" /> Export PDF
            </button>
          </div>
        )}
      </header>

      {project && (
        <div className="flex gap-1 overflow-x-auto border-b border-white/[0.08]">
          {(
            [
              { key: "bugs", label: "Bug & Solusi", icon: Bug },
              { key: "tester", label: "Live Route Tester", icon: Code2 },
              { key: "preview", label: "Responsive Preview", icon: Monitor },
              { key: "tech", label: "Tech Stack & SDK", icon: Cpu },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm transition ${
                tab === key
                  ? "border-emerald-500 text-zinc-100"
                  : "border-transparent text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>
      )}

      {project && tab === "tech" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Tech Stack &amp; Dependency Detector</h2>
              <p className="mt-1 text-xs text-zinc-500">Deteksi berbasis HTML dan HTTP headers publik dari {project.url}.</p>
            </div>
            <button
              onClick={() => void scanTechStack()}
              disabled={scanningTech}
              className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {scanningTech ? <LoaderCircle className="size-3.5 animate-spin" /> : <Cpu className="size-3.5" />}
              Scan Ulang Tech Stack
            </button>
          </div>

          {techError && <p className="rounded-md border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-xs text-red-300">{techError}</p>}

          {!techReport && !scanningTech && !techError && (
            <div className="rounded-lg border border-dashed border-white/[0.08] bg-zinc-900/20 px-5 py-10 text-center text-sm text-zinc-500">Jalankan scan untuk mendeteksi framework, layanan, analytics, dan library UI.</div>
          )}

          {techReport && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-zinc-900/40 px-4 py-3">
                <p className="text-xs text-zinc-400">HTTP {techReport.status} <span className="text-zinc-600">·</span> {techReport.technologies.length} teknologi terdeteksi</p>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${techReport.poweredByHidden ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-300"}`}>
                  X-Powered-By {techReport.poweredByHidden ? "tersembunyi · Aman" : "terekspos · Perlu ditinjau"}
                </span>
              </div>
              {!techReport.poweredByHidden && (
                <div className="rounded-md border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-xs text-amber-200">
                  Header framework terdeteksi: {techReport.exposedHeaders.find((item) => item.name.toLowerCase() === "x-powered-by")?.value ?? "X-Powered-By"}. Nonaktifkan dengan <code className="font-mono">poweredByHeader: false</code> di Next.js.
                </div>
              )}
              {techReport.exposedHeaders.some((item) => item.name.toLowerCase() === "server") && (
                <p className="text-[11px] text-zinc-500">Server header: {techReport.exposedHeaders.filter((item) => item.name.toLowerCase() === "server").map((item) => item.value).join(", ")}</p>
              )}
              {techReport.technologies.length === 0 ? (
                <div className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-5 text-sm text-zinc-500">Tidak ada teknologi yang dapat dikenali dari respons publik ini.</div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {[...new Set(techReport.technologies.map((item) => item.category))].map((category) => (
                    <section key={category} className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{category}</h3>
                      <div className="mt-3 flex flex-col gap-2">
                        {techReport.technologies.filter((item: TechDetection) => item.category === category).map((technology) => (
                          <div key={technology.name} className="flex items-start justify-between gap-3 rounded-md border border-white/[0.05] bg-black/20 px-3 py-2">
                            <div><p className="text-sm font-medium text-zinc-100">{technology.name}</p>{technology.detail && <p className="mt-0.5 text-[10px] leading-relaxed text-zinc-500">{technology.detail}</p>}</div>
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] ${technology.confidence === "High" ? "bg-emerald-500/10 text-emerald-400" : "bg-sky-500/10 text-sky-300"}`}>{technology.confidence}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {project && tab === "bugs" && (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-zinc-500">
            {project.lastChecked === null
              ? "Proyek belum pernah dipindai."
              : `Terakhir dipindai ${checkedLabel(project.lastChecked)} · ${project.issues.length} temuan`}
          </p>
          <div className="flex gap-1">
            {(["open", "ignored"] as const).map((filter) => <button key={filter} onClick={() => setIssueFilter(filter)} className={`rounded-md px-3 py-1.5 text-xs ${issueFilter === filter ? "bg-emerald-500/15 text-emerald-300" : "bg-white/[0.04] text-zinc-400"}`}>{filter === "open" ? "Open" : "Diabaikan"}</button>)}
          </div>
          <div className="flex flex-col gap-2">
            {currentIssues.filter((issue) => (issue.status ?? "open") === issueFilter).length === 0 ? (
              <p className="flex items-center gap-2 rounded-md bg-emerald-500/10 px-3 py-3 text-sm text-emerald-400">
                <ShieldCheck className="size-4" />
                Tidak ada temuan. Konfigurasi website terlihat sehat.
              </p>
            ) : (
              currentIssues.filter((issue) => (issue.status ?? "open") === issueFilter).map((issue) => (
                <div
                  key={`${issue.type}-${issue.title}`}
                  className="rounded-md border border-white/[0.07] bg-zinc-900/30 p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-sm font-medium text-zinc-100">{issue.title}</p>{issue.evidence && <p className="mt-1 font-mono text-[10px] text-zinc-500">{issue.evidence}</p>}</div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        SEVERITY[issue.severity]?.className ?? SEVERITY.low.className
                      }`}
                    >
                      {SEVERITY[issue.severity]?.label ?? "Ringan"}
                    </span>
                  </div>
                  <pre className="mt-2 whitespace-pre-wrap rounded-md bg-black/30 p-2.5 text-xs leading-relaxed text-zinc-400">{solutionFor(issue)}</pre>
                  <div className="mt-2 flex items-center gap-2">
                    <button onClick={() => void navigator.clipboard.writeText(solutionFor(issue)).then(() => Toast.fire({ icon: "success", title: "Solusi disalin" }))} className="inline-flex items-center gap-1 rounded border border-white/10 px-2 py-1 text-[11px] text-zinc-300"><Copy className="size-3"/> Copy solusi</button>
                    {issue.status === "ignored" ? <button onClick={() => void toggleIssue(issue, "open")} className="text-[11px] text-emerald-300">Aktifkan lagi</button> : <button onClick={() => void toggleIssue(issue, "ignored")} className="text-[11px] text-zinc-400">Abaikan</button>}
                    {issue.ignoreReason && <span className="text-[11px] text-zinc-500">Alasan: {issue.ignoreReason}</span>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {project && tab === "tester" && (
        <div className="flex flex-col gap-4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!testing) testRoute();
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              value={testPath}
              onChange={(event) => setTestPath(event.target.value)}
              placeholder="/login atau /api/health"
              className="flex-1 rounded-md border border-white/[0.08] bg-zinc-900/40 px-3 py-2 font-mono text-sm outline-none transition placeholder:text-zinc-500 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20"
            />
            <div className="flex gap-1 rounded-md border border-white/[0.08] bg-zinc-900/40 p-1">
              {(["GET", "POST"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setTestMethod(option)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    testMethod === option
                      ? "bg-white/[0.08] text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={testing}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {testing ? <LoaderCircle className="size-4 animate-spin" /> : <Play className="size-4" />}
              Test Route
            </button>
          </form>

          {result && (
            <div className="rounded-md border border-white/[0.07] bg-zinc-900/30 p-3.5">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span
                  className={`rounded-full px-2 py-0.5 font-mono font-medium ${
                    result.status === 0
                      ? "bg-red-500/15 text-red-400"
                      : result.status < 300
                        ? "bg-emerald-500/15 text-emerald-400"
                        : result.status < 500
                          ? "bg-amber-500/15 text-amber-400"
                          : "bg-red-500/15 text-red-400"
                  }`}
                >
                  {result.status === 0 ? "ERROR" : `${result.status} ${result.statusText}`}
                </span>
                <span className="text-zinc-400">{result.method}</span>
                <span className="truncate font-mono text-zinc-500">{result.url}</span>
                {result.responseTime > 0 && (
                  <span className="inline-flex items-center gap-1 text-zinc-400">
                    <Clock className="size-3" />
                    {result.responseTime} ms
                  </span>
                )}
              </div>

              {result.error && (
                <p className="mt-2 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-xs text-red-300">
                  <X className="size-3.5" />
                  {result.error}
                </p>
              )}

              {Object.keys(result.headers).length > 0 && (
                <div className="mt-3">
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">Header</p>
                  <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-zinc-400">
                    {Object.entries(result.headers).map(([key, value]) => (
                      <li key={key} className="truncate">
                        <span className="text-zinc-500">{key}:</span> {value}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.body && (
                <div className="mt-3">
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">
                    Body {result.bodyTruncated ? "(dipotong)" : ""}
                  </p>
                  <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-2.5 text-[11px] leading-relaxed text-zinc-300">
                    {result.body}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {project && tab === "preview" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 rounded-md border border-white/[0.08] bg-zinc-900/40 p-1">
              {(
                [
                  { key: "desktop", label: "Desktop", icon: Monitor },
                  { key: "tablet", label: "Tablet", icon: Tablet },
                  { key: "mobile", label: "Mobile", icon: Smartphone },
                ] as const
              ).map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setDevice(key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    device === key ? "bg-white/[0.08] text-zinc-100" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  <Icon className="size-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <a
              href={project.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.06]"
            >
              <SquareArrowOutUpRight className="size-3.5" />
              Buka di Tab Baru
            </a>
          </div>

          <div className="overflow-auto rounded-md border border-white/[0.08] bg-zinc-900/30 p-2">
            <iframe
              key={`${project.id}-${device}`}
              src={project.url}
              title={`Preview ${project.name}`}
              className={`mx-auto block h-[65vh] rounded-lg bg-white ${
                device === "desktop"
                  ? "w-full"
                  : device === "tablet"
                    ? "w-[768px] max-w-full"
                    : "w-[390px] max-w-full"
              }`}
            />
          </div>
          <p className="text-[11px] text-zinc-500">
            Kalau preview kosong, situs memblokir iframe lewat X-Frame-Options atau CSP frame-ancestors.
            Pakai tombol Buka di Tab Baru.
          </p>
        </div>
      )}
    </div>
  );
}
