"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  ExternalLink,
  FileText,
  Grid2X2,
  List,
  LoaderCircle,
  Plus,
  Printer,
  RefreshCw,
  Rocket,
  CloudDownload,
  Search,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { checkedLabel, hostOf, type Project } from "@/lib/types";
import { downloadMarkdownReport, openPrintablePdfReport } from "@/lib/reportGenerator";
import { confirmDialog, Toast } from "@/lib/swal";

type Filter = "all" | "fix" | "healthy";
type SortOption = "score-asc" | "score-desc" | "latency-desc" | "checked-desc";
type ViewMode = "table" | "grid";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "fix", label: "Perlu Perbaikan" },
  { key: "healthy", label: "Sehat" },
];

const needsFix = (p: Project) => p.lastChecked !== null && (p.issues.length > 0 || !p.isOnline);
const healthy = (p: Project) => p.lastChecked !== null && p.issues.length === 0 && p.isOnline;

const scoreColor = (score: number, unscanned: boolean) =>
  unscanned ? "#52525b" : score >= 80 ? "#34d399" : score >= 50 ? "#fbbf24" : "#f87171";

function ScoreRing({ project }: { project: Project }) {
  const unscanned = project.lastChecked === null;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dash = unscanned ? circumference : circumference - (circumference * project.healthScore) / 100;
  const color = scoreColor(project.healthScore, unscanned);

  return (
    <div className="relative grid size-16 shrink-0 place-items-center" title="Health score">
      <svg viewBox="0 0 64 64" className="size-16 -rotate-90">
        <circle cx="32" cy="32" r={radius} fill="none" stroke="#27272a" strokeWidth="6" />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dash}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute text-sm font-semibold tabular-nums" style={{ color }}>
        {unscanned ? "–" : project.healthScore}
      </span>
    </div>
  );
}

type Props = {
  projects: Project[];
  loading: boolean;
  error: string | null;
  scanning: string[];
  scanningAll: boolean;
  onAdd: (name: string, url: string) => Promise<boolean>;
  onScan: (project: Project) => Promise<boolean>;
  onScanAll: () => Promise<boolean>;
  onRefresh: () => Promise<Project[]>;
  onRemove: (project: Project) => Promise<boolean>;
  onDebug: (project: Project) => void;
  onTech: (project: Project) => void;
};

export default function ProjectsManager({
  projects,
  loading,
  error,
  scanning,
  scanningAll,
  onAdd,
  onScan,
  onScanAll,
  onRefresh,
  onRemove,
  onDebug,
  onTech,
}: Props) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("score-asc");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [page, setPage] = useState(1);
  const [syncingVercel, setSyncingVercel] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = projects.filter((project) => {
      const matchesFilter = filter === "all" ? true : filter === "fix" ? needsFix(project) : healthy(project);
      const matchesQuery = !needle || `${project.name} ${project.url}`.toLowerCase().includes(needle);
      return matchesFilter && matchesQuery;
    });
    return filtered.sort((a, b) => {
      if (sortBy === "score-desc") return b.healthScore - a.healthScore;
      if (sortBy === "latency-desc") return b.responseTime - a.responseTime;
      if (sortBy === "checked-desc") return (b.lastChecked ? Date.parse(b.lastChecked) : 0) - (a.lastChecked ? Date.parse(a.lastChecked) : 0);
      return a.healthScore - b.healthScore;
    });
  }, [projects, filter, query, sortBy]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageProjects = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const busy = scanningAll || scanning.length > 0;

  const countOf = (key: Filter) =>
    key === "all"
      ? projects.length
      : projects.filter((p) => (key === "fix" ? needsFix(p) : healthy(p))).length;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !url.trim()) return;
    setAdding(true);
    const ok = await onAdd(name.trim(), url.trim());
    setAdding(false);
    if (ok) {
      setName("");
      setUrl("");
      setManualOpen(false);
      setPage(1);
      void Toast.fire({ icon: "success", title: "Proyek berhasil ditambahkan" });
    } else {
      void Toast.fire({ icon: "error", title: "Gagal menambahkan proyek" });
    }
  }

  async function addSample() {
    setAdding(true);
    const added = await onAdd("Contoh Proyek", "example.com");
    setAdding(false);
    void Toast.fire({ icon: added ? "success" : "error", title: added ? "Proyek contoh berhasil ditambahkan" : "Gagal menambahkan proyek" });
  }

  async function runScan(project: Project) {
    const ok = await onScan(project);
    void Toast.fire({ icon: ok ? "success" : "error", title: ok ? `Scan ${project.name} selesai` : `Scan ${project.name} gagal` });
  }

  async function runScanAll() {
    const ok = await onScanAll();
    void Toast.fire({ icon: ok ? "success" : "error", title: ok ? "Scan semua proyek selesai" : "Scan proyek gagal" });
  }

  async function remove(project: Project) {
    const confirmed = await confirmDialog({
      title: "Hapus proyek?",
      text: `${project.name} akan dihapus beserta data audit terkait.`,
      confirmText: "Hapus Proyek",
      variant: "danger",
    });
    if (!confirmed) return;
    let ok = false;
    try {
      ok = await onRemove(project);
    } catch {
      ok = false;
    }
    void Toast.fire({ icon: ok ? "success" : "error", title: ok ? "Proyek berhasil dihapus" : "Gagal menghapus proyek" });
  }

  function exportMarkdown(project: Project) {
    try {
      downloadMarkdownReport(project);
      void Toast.fire({ icon: "success", title: "Laporan Markdown diunduh" });
    } catch {
      void Toast.fire({ icon: "error", title: "Gagal mengekspor laporan Markdown" });
    }
  }

  function exportPdf(project: Project) {
    try {
      openPrintablePdfReport(project);
      void Toast.fire({ icon: "success", title: "Laporan PDF siap dicetak" });
    } catch (err) {
      void Toast.fire({ icon: "error", title: err instanceof Error ? err.message : "Gagal membuka laporan PDF" });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">Kelola, pindai, dan pantau semua website.</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-2 rounded-md border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.07]"
          >
            <Plus className="size-4" /> Tambah Manual
          </button>
          <button
            onClick={() => void (async () => {
              setSyncingVercel(true);
              try {
                const response = await fetch("/api/vercel/sync", { method: "POST" });
                const result = await response.json() as { error?: string; syncedCount?: number };
                if (!response.ok) throw new Error(result.error || "Sinkronisasi Vercel gagal");
                await onRefresh();
                setPage(1);
                void Toast.fire({ icon: "success", title: `${result.syncedCount ?? 0} proyek baru disinkronkan` });
              } catch (err) {
                void Toast.fire({ icon: "error", title: err instanceof Error ? err.message : "Sinkronisasi Vercel gagal" });
              } finally {
                setSyncingVercel(false);
              }
            })()}
            disabled={syncingVercel || busy}
            className="inline-flex items-center gap-2 rounded-md border border-white/[0.09] bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.07] disabled:opacity-50"
          >
            {syncingVercel ? <LoaderCircle className="size-4 animate-spin" /> : <CloudDownload className="size-4" />}
            Sync dari Vercel
          </button>
          <button
            onClick={() => void runScanAll()}
            disabled={busy || projects.length === 0 || syncingVercel}
            className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-emerald-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${scanningAll ? "animate-spin" : ""}`} />
            Scan Semua Proyek
          </button>
        </div>
      </header>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2 rounded-lg border border-white/[0.07] bg-zinc-900/30 p-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => { setFilter(key); setPage(1); }}
              className={`rounded-md px-2.5 py-1.5 text-xs transition ${
                filter === key ? "bg-white/[0.08] text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {label}<span className="ml-1.5 text-[10px] text-zinc-500">{countOf(key)}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(1); }}
              placeholder="Cari nama atau URL proyek..."
              className="w-full rounded-md border border-white/[0.08] bg-zinc-950/60 py-1.5 pl-8 pr-2.5 text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-emerald-500/50 sm:w-56"
            />
          </label>
          <select
            value={sortBy}
            onChange={(event) => { setSortBy(event.target.value as SortOption); setPage(1); }}
            aria-label="Urutkan proyek"
            className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-2.5 py-1.5 text-xs text-zinc-300 outline-none focus:border-emerald-500/50"
          >
            <option value="score-asc">Skor Terendah</option>
            <option value="score-desc">Skor Tertinggi</option>
            <option value="latency-desc">Latency Terlambat</option>
            <option value="checked-desc">Terbaru Dicek</option>
          </select>
          <div className="flex rounded-md border border-white/[0.08] p-0.5">
            <button onClick={() => setViewMode("table")} title="Tampilan tabel" aria-label="Tampilan tabel" className={`rounded p-1.5 ${viewMode === "table" ? "bg-white/[0.1] text-zinc-100" : "text-zinc-500 hover:text-zinc-300"}`}><List className="size-3.5" /></button>
            <button onClick={() => setViewMode("grid")} title="Tampilan kartu" aria-label="Tampilan kartu" className={`rounded p-1.5 ${viewMode === "grid" ? "bg-white/[0.1] text-zinc-100" : "text-zinc-500 hover:text-zinc-300"}`}><Grid2X2 className="size-3.5" /></button>
          </div>
        </div>
      </div>

      {loading && <p className="py-10 text-center text-sm text-zinc-500">Memuat proyek…</p>}

      {!loading && projects.length === 0 && (
        <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-white/[0.08] bg-zinc-900/30 px-6 py-14 text-center">
          <span className="grid size-20 place-items-center rounded-full bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/20">
            <Rocket className="size-8 text-emerald-400/80" />
          </span>
          <div className="max-w-md">
            <h2 className="text-base font-semibold text-zinc-100">Belum ada proyek</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              Tambahkan satu website, lalu tekan <span className="text-zinc-200">Scan</span>.
              Auditor memeriksa status HTTP, header keamanan, SEO dasar, dan link rusak, lalu
              memberi skor kesehatan 0-100 beserta solusi perbaikannya.
            </p>
          </div>
          <button
            onClick={addSample}
            disabled={adding}
            className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {adding ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Tambah Contoh Proyek (example.com)
          </button>
        </div>
      )}

      {!loading && projects.length > 0 && visible.length === 0 && (
        <div className="rounded-lg border border-dashed border-white/[0.08] bg-zinc-900/30 p-12 text-center text-sm text-zinc-500">
          Tidak ada proyek pada filter ini.
        </div>
      )}

      {viewMode === "table" && !loading && visible.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-white/[0.08] bg-zinc-900/30">
          <table className="w-full min-w-[1000px] border-collapse text-left">
            <thead className="border-b border-white/[0.08] bg-white/[0.02] text-[10px] uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-3 py-2.5 font-medium">Proyek</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Health Score</th>
                <th className="px-3 py-2.5 font-medium">Latency</th>
                <th className="px-3 py-2.5 font-medium">Temuan</th>
                <th className="px-3 py-2.5 font-medium">Terakhir Dicek</th>
                <th className="px-3 py-2.5 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {pageProjects.map((project) => {
                const critical = project.issues.filter((issue) => issue.severity === "high").length;
                const warning = project.issues.length - critical;
                const unscanned = project.lastChecked === null;
                const tone = unscanned ? "#52525b" : project.healthScore >= 80 ? "#34d399" : project.healthScore >= 50 ? "#fbbf24" : "#f87171";
                return (
                  <tr key={project.id} className="group hover:bg-white/[0.025]">
                    <td className="max-w-[230px] px-3 py-2">
                      <p className="truncate text-xs font-semibold text-zinc-100">{project.name}</p>
                      <a href={project.url} target="_blank" rel="noreferrer" className="mt-0.5 block truncate text-[10px] text-zinc-500 hover:text-zinc-300">{hostOf(project.url)}</a>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-semibold tracking-wide ${unscanned ? "bg-zinc-700/40 text-zinc-400" : project.isOnline ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>
                        {unscanned ? "BELUM DIPINDAI" : project.isOnline ? `ONLINE ${project.status}` : "OFFLINE"}
                      </span>
                    </td>
                    <td className="w-32 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="w-7 font-mono text-xs tabular-nums" style={{ color: tone }}>{unscanned ? "—" : project.healthScore}</span>
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.07]"><span className="block h-full rounded-full" style={{ width: `${unscanned ? 0 : project.healthScore}%`, backgroundColor: tone }} /></span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs tabular-nums text-zinc-300">{unscanned ? "—" : `${project.responseTime} ms`}</td>
                    <td className="px-3 py-2">
                      {unscanned ? <span className="text-xs text-zinc-600">—</span> : <span className="inline-flex gap-1 font-mono text-[10px] tabular-nums"><span className={`rounded px-1.5 py-0.5 ${critical ? "bg-red-500/10 text-red-400" : "bg-white/[0.04] text-zinc-500"}`}>K {critical}</span><span className={`rounded px-1.5 py-0.5 ${warning ? "bg-amber-500/10 text-amber-400" : "bg-white/[0.04] text-zinc-500"}`}>W {warning}</span></span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-[10px] text-zinc-500">{checkedLabel(project.lastChecked)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => void runScan(project)} disabled={busy} title="Scan ulang" aria-label={`Scan ulang ${project.name}`} className="rounded border border-white/[0.08] p-1.5 text-zinc-400 hover:bg-white/[0.07] disabled:opacity-40"><RefreshCw className={`size-3 ${scanning.includes(project.id) ? "animate-spin" : ""}`} /></button>
                        <button onClick={() => onDebug(project)} className="rounded border border-white/[0.08] px-2 py-1.5 text-[10px] text-zinc-300 hover:bg-white/[0.07]">Debug</button>
                        <button onClick={() => onTech(project)} title="Buka Tech Stack & SDK" aria-label={`Tech Stack ${project.name}`} className="rounded border border-white/[0.08] p-1.5 text-sky-300 hover:bg-white/[0.07]"><Cpu className="size-3" /></button>
                        <button onClick={() => exportPdf(project)} title="Export PDF" aria-label={`Export PDF ${project.name}`} className="rounded border border-white/[0.08] p-1.5 text-zinc-400 hover:bg-white/[0.07]"><Printer className="size-3" /></button>
                        <button onClick={() => exportMarkdown(project)} title="Export Markdown" aria-label={`Export Markdown ${project.name}`} className="rounded border border-white/[0.08] p-1.5 text-zinc-400 hover:bg-white/[0.07]"><FileText className="size-3" /></button>
                        <button onClick={() => void remove(project)} title="Hapus proyek" aria-label={`Hapus ${project.name}`} className="rounded border border-red-500/20 p-1.5 text-red-400 hover:bg-red-500/10"><Trash2 className="size-3" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {viewMode === "grid" && (
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {pageProjects.map((project) => {
          const critical = project.issues.filter((i) => i.severity === "high").length;
          const warning = project.issues.length - critical;
          const unscanned = project.lastChecked === null;

          return (
            <article
              key={project.id}
              className="flex flex-col gap-4 rounded-lg border border-white/[0.07] bg-gradient-to-br from-zinc-900/90 to-zinc-900/60 p-4 shadow-sm shadow-black/20 transition hover:border-white/[0.09] hover:shadow-md hover:shadow-black/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold text-zinc-100">{project.name}</h2>
                  <a
                    href={project.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-zinc-500 transition hover:text-zinc-300"
                  >
                    <span className="truncate">{hostOf(project.url)}</span>
                    <ExternalLink className="size-3 shrink-0" />
                  </a>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    unscanned
                      ? "bg-zinc-700/40 text-zinc-400"
                      : project.isOnline
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-red-500/15 text-red-400"
                  }`}
                >
                  {unscanned ? (
                    <Clock className="size-3" />
                  ) : project.isOnline ? (
                    <CheckCircle2 className="size-3" />
                  ) : (
                    <XCircle className="size-3" />
                  )}
                  {unscanned
                    ? "BELUM DIPINDAI"
                    : project.isOnline
                      ? `ONLINE · ${project.status}`
                      : "OFFLINE"}
                </span>
              </div>

              <div className="flex items-center gap-4">
                <ScoreRing project={project} />
                <dl className="grid min-w-0 flex-1 grid-cols-3 gap-2 text-center">
                  <div className="rounded-md border border-white/[0.06] bg-zinc-950/50 px-2 py-2">
                    <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Latency</dt>
                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-200">
                      {unscanned ? "—" : `${project.responseTime} ms`}
                    </dd>
                  </div>
                  <div className="rounded-md border border-white/[0.06] bg-zinc-950/50 px-2 py-2">
                    <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Kritis</dt>
                    <dd
                      className={`mt-0.5 text-sm font-semibold tabular-nums ${
                        critical > 0 ? "text-red-400" : "text-zinc-400"
                      }`}
                    >
                      {unscanned ? "—" : critical}
                    </dd>
                  </div>
                  <div className="rounded-md border border-white/[0.06] bg-zinc-950/50 px-2 py-2">
                    <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Warning</dt>
                    <dd
                      className={`mt-0.5 text-sm font-semibold tabular-nums ${
                        warning > 0 ? "text-amber-400" : "text-zinc-400"
                      }`}
                    >
                      {unscanned ? "—" : warning}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <Clock className="size-3" />
                  {checkedLabel(project.lastChecked)}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => exportMarkdown(project)}
                    title="Unduh laporan Markdown"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] px-2.5 py-1.5 text-xs font-medium transition hover:border-white/25 hover:bg-white/[0.06]"
                  >
                    <FileText className="size-3.5" />
                    Export .MD
                  </button>
                  <button
                    onClick={() => exportPdf(project)}
                    title="Cetak atau simpan sebagai PDF"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] px-2.5 py-1.5 text-xs font-medium transition hover:border-white/25 hover:bg-white/[0.06]"
                  >
                    <Printer className="size-3.5" />
                    Export PDF
                  </button>
                  <button
                    onClick={() => void runScan(project)}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] px-3 py-1.5 text-xs font-medium transition hover:border-white/25 hover:bg-white/[0.06] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`size-3.5 ${scanning.includes(project.id) ? "animate-spin" : ""}`}
                    />
                    Scan Ulang
                  </button>
                  <button
                    onClick={() => onDebug(project)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] px-3 py-1.5 text-xs font-medium transition hover:border-white/25 hover:bg-white/[0.06]"
                  >
                    <ShieldAlert className="size-3.5" />
                    Detail &amp; Debug
                  </button>
                  <button
                    onClick={() => onTech(project)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:border-white/25 hover:bg-white/[0.06]"
                  >
                    <Cpu className="size-3.5" /> Tech Stack
                  </button>
                  <button
                    onClick={() => void remove(project)}
                    aria-label={`Hapus ${project.name}`}
                    className="rounded-lg border border-red-500/30 p-1.5 text-red-400 transition hover:bg-red-500/10"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>
      )}

      {!loading && projects.length > 0 && visible.length > 0 && (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3 text-xs text-zinc-500">
          <span>Menampilkan {(currentPage - 1) * pageSize + 1}-{Math.min(currentPage * pageSize, visible.length)} dari {visible.length} proyek</span>
          <div className="flex items-center gap-2">
            <span className="tabular-nums">Halaman {currentPage} / {pageCount}</span>
            <button onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage <= 1} className="rounded border border-white/[0.08] p-1.5 text-zinc-300 hover:bg-white/[0.06] disabled:opacity-30" aria-label="Halaman sebelumnya"><ChevronLeft className="size-3.5" /></button>
            <button onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={currentPage >= pageCount} className="rounded border border-white/[0.08] p-1.5 text-zinc-300 hover:bg-white/[0.06] disabled:opacity-30" aria-label="Halaman berikutnya"><ChevronRight className="size-3.5" /></button>
          </div>
        </footer>
      )}

      {manualOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setManualOpen(false); }}>
          <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="add-project-title" className="w-full max-w-md rounded-xl border border-white/[0.1] bg-[#121214] p-5 shadow-2xl shadow-black/60">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="add-project-title" className="text-base font-semibold text-zinc-100">Tambah Proyek Manual</h2>
                <p className="mt-1 text-xs text-zinc-500">Masukkan nama dan URL website yang ingin diaudit.</p>
              </div>
              <button type="button" onClick={() => setManualOpen(false)} aria-label="Tutup dialog" className="rounded-md px-2 py-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200">×</button>
            </div>
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-zinc-400">Nama proyek
                <input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Nama proyek" required className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-emerald-500/50" />
              </label>
              <label className="flex flex-col gap-1.5 text-xs text-zinc-400">URL website
                <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://contoh.com" required className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-emerald-500/50" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setManualOpen(false)} className="rounded-md border border-white/[0.09] px-3 py-2 text-xs text-zinc-300 hover:bg-white/[0.05]">Batal</button>
              <button type="submit" disabled={adding} className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 disabled:opacity-50">
                {adding ? <LoaderCircle className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                Tambah Proyek
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
