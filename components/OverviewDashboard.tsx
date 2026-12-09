"use client";

import { useMemo } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, AlertTriangle, Plus, TrendingUp } from "lucide-react";
import { checkedLabel, hostOf, issueCategory, scoreTone, type Project } from "@/lib/types";

const CATEGORY_COLORS: Record<string, string> = {
  Security: "#f59e0b",
  Performance: "#818cf8",
  SEO: "#34d399",
  "Broken Links": "#fb7185",
};

const shortName = (project: Project) =>
  project.name.length > 14 ? `${project.name.slice(0, 13)}…` : project.name;

const tooltipStyle = {
  backgroundColor: "#09090b",
  border: "1px solid rgba(255,255,255,0.09)",
  borderRadius: 8,
  fontSize: 12,
  color: "#e4e4e7",
};

type Props = {
  projects: Project[];
  onManage: () => void;
  onDebug: (project: Project) => void;
  responseThreshold?: number;
};

function ChartEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="relative h-full overflow-hidden rounded-md">
      <div className="absolute inset-0" aria-hidden>
        {[0, 25, 50, 75, 100].map((y) => (
          <div
            key={`y${y}`}
            style={{ bottom: `${y}%` }}
            className="absolute inset-x-0 border-t border-white/[0.05]"
          />
        ))}
        {[0, 20, 40, 60, 80, 100].map((x) => (
          <div
            key={`x${x}`}
            style={{ left: `${x}%` }}
            className="absolute inset-y-0 border-l border-white/[0.04]"
          />
        ))}
      </div>
      <div className="relative grid h-full place-items-center px-4">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <p className="text-xs text-zinc-500">Belum ada data untuk divisualisasikan.</p>
          <button
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.06]"
          >
            <Plus className="size-3.5" />
            Tambah Proyek Pertama
          </button>
        </div>
      </div>
    </div>
  );
}

export default function OverviewDashboard({ projects, onManage, onDebug, responseThreshold = 1500 }: Props) {
  const scanned = projects.filter((p) => p.lastChecked !== null);

  const summary = useMemo(() => {
    const online = projects.filter((p) => p.isOnline).length;
    const issues = projects.reduce((sum, p) => sum + p.issues.length, 0);
    const average = scanned.length
      ? Math.round(scanned.reduce((sum, p) => sum + p.healthScore, 0) / scanned.length)
      : 0;
    return { total: projects.length, online, issues, average };
  }, [projects, scanned]);

  const scoreData = useMemo(
    () =>
      scanned
        .slice()
        .sort((a, b) => b.healthScore - a.healthScore)
        .map((p) => ({
          name: shortName(p),
          skor: p.healthScore,
          respon: p.responseTime,
        })),
    [scanned],
  );

  const categoryData = useMemo(() => {
    const counts: Record<string, number> = { Security: 0, Performance: 0, SEO: 0, "Broken Links": 0 };
    for (const project of projects) {
      for (const issue of project.issues) counts[issueCategory(issue)] += 1;
    }
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [projects]);

  const recent = useMemo(
    () =>
      scanned
        .slice()
        .sort((a, b) => (b.lastChecked ?? "").localeCompare(a.lastChecked ?? ""))
        .slice(0, 5),
    [scanned],
  );

  const attention = useMemo(
    () => scanned.slice().sort((a, b) => a.healthScore - b.healthScore).slice(0, 3),
    [scanned],
  );

  const onlineShare = summary.total ? Math.round((summary.online / summary.total) * 100) : 0;

  const kpis = [
    { label: "Total Website", value: summary.total, sub: "terdaftar di auditor" },
    { label: "Website Online", value: summary.online, sub: `${onlineShare}% dari total` },
    { label: "Avg Health Score", value: summary.average, sub: "skala 0–100" },
    { label: "Total Issues", value: summary.issues, sub: `${scanned.length} proyek dipindai` },
  ];

  const totalIssues = categoryData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-zinc-400">
          Ringkasan kesehatan seluruh website yang Anda pantau.
        </p>
        <button
          onClick={onManage}
          className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-zinc-100"
        >
          <TrendingUp className="size-3.5" />
          Kelola proyek
        </button>
      </header>

      <section
        aria-label="Ringkasan metrik"
        className="grid grid-cols-1 divide-y divide-white/[0.08] overflow-hidden rounded-lg border border-white/[0.08] bg-zinc-900/40 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      >
        {kpis.map(({ label, value, sub }) => (
          <div key={label} className="px-5 py-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">{label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-zinc-50">
              {value}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">{sub}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-5">
        <div className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4 xl:col-span-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-medium text-zinc-200">Health Score vs Response Time</h2>
            <span className="text-[11px] text-zinc-600">skor 0–100 · ms</span>
          </div>
          <div className="mt-4 h-64">
            {scoreData.length === 0 ? (
              <ChartEmpty onAdd={onManage} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={scoreData} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#71717a", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    yAxisId="score"
                    domain={[0, 100]}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="time"
                    orientation="right"
                    tick={{ fill: "#71717a", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Bar yAxisId="score" dataKey="skor" name="Health Score" fill="#34d399" radius={[4, 4, 0, 0]} barSize={24} />
                  <Line
                    yAxisId="time"
                    type="linear"
                    dataKey="respon"
                    name="Response (ms)"
                    stroke="#818cf8"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#818cf8" }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4 xl:col-span-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-medium text-zinc-200">Distribusi Kategori Celah</h2>
            <span className="text-[11px] text-zinc-600">{totalIssues} temuan</span>
          </div>
          <div className="mt-2 h-64">
            {totalIssues === 0 ? (
              <ChartEmpty onAdd={onManage} />
            ) : (
              <div className="flex h-full flex-col">
                <ResponsiveContainer width="100%" height="70%">
                  <PieChart>
                    <Pie
                      data={categoryData.filter((item) => item.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={70}
                      paddingAngle={2}
                      stroke="#09090b"
                    >
                      {categoryData
                        .filter((item) => item.value > 0)
                        .map((item) => (
                          <Cell key={item.name} fill={CATEGORY_COLORS[item.name]} />
                        ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
                <ul className="mt-auto grid grid-cols-2 gap-1 text-[11px] text-zinc-400">
                  {categoryData.map((item) => (
                    <li key={item.name} className="flex items-center gap-1.5">
                      <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: CATEGORY_COLORS[item.name] }}
                      />
                      <span className="truncate">{item.name}</span>
                      <span className="ml-auto tabular-nums text-zinc-500">{item.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-white/[0.07] bg-zinc-900/30">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <h2 className="text-sm font-medium text-zinc-200">Ringkasan Performa Lintas Proyek</h2>
          <span className="text-[11px] text-zinc-600">{projects.length} proyek</span>
        </div>
        {projects.length === 0 ? (
          <p className="px-4 py-6 text-sm text-zinc-500">Belum ada proyek untuk dibandingkan.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] uppercase tracking-wide text-zinc-500">
                  <th className="px-4 py-2 font-medium">Website</th>
                  <th className="px-4 py-2 text-right font-medium">Response</th>
                  <th className="px-4 py-2 text-right font-medium">Skor Keamanan</th>
                  <th className="px-4 py-2 text-right font-medium">Status SEO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {projects.map((project) => {
                  const seoIssues = project.issues.filter((issue) => issueCategory(issue) === "SEO").length;
                  const seo =
                    project.lastChecked === null
                      ? { label: "Belum dianalisis", tone: "text-zinc-500" }
                      : seoIssues === 0
                        ? { label: "Sehat", tone: "text-emerald-400" }
                        : { label: `${seoIssues} isu`, tone: "text-amber-400" };
                  return (
                    <tr key={project.id} className="transition hover:bg-white/[0.02]">
                      <td className="max-w-[280px] px-4 py-2.5">
                        <p className="truncate text-zinc-200">{project.name}</p>
                        <p className="truncate text-[11px] text-zinc-500">{hostOf(project.url)}</p>
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-2.5 text-right tabular-nums ${
                          project.lastChecked !== null && project.responseTime > responseThreshold
                            ? "text-amber-400"
                            : "text-zinc-300"
                        }`}
                      >
                        {project.lastChecked === null ? "—" : `${project.responseTime} ms`}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <span
                          className={`inline-flex min-w-9 justify-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${scoreTone(
                            project.healthScore,
                          )}`}
                        >
                          {project.lastChecked === null ? "–" : project.healthScore}
                        </span>
                      </td>
                      <td className={`whitespace-nowrap px-4 py-2.5 text-right text-[11px] font-medium ${seo.tone}`}>
                        {seo.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
          <h2 className="flex items-center gap-2 text-sm font-medium text-zinc-200">
            <Activity className="size-4 text-emerald-400" />
            Aktivitas Audit Terakhir
          </h2>
          <ul className="mt-2 flex flex-col divide-y divide-white/[0.06]">
            {recent.length === 0 && (
              <li className="py-3 text-sm text-zinc-500">Belum ada audit yang dijalankan.</li>
            )}
            {recent.map((project) => (
              <li key={project.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm text-zinc-200">{project.name}</p>
                  <p className="truncate text-[11px] text-zinc-500">{hostOf(project.url)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-[11px] text-zinc-500">
                  {checkedLabel(project.lastChecked)}
                  <span className={`rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${scoreTone(project.healthScore)}`}>
                    {project.healthScore}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
          <h2 className="flex items-center gap-2 text-sm font-medium text-zinc-200">
            <AlertTriangle className="size-4 text-amber-400" />
            Butuh Perhatian Segera
          </h2>
          <ul className="mt-2 flex flex-col divide-y divide-white/[0.06]">
            {attention.length === 0 && (
              <li className="py-3 text-sm text-zinc-500">Semua proyek aman atau belum dipindai.</li>
            )}
            {attention.map((project) => (
              <li key={project.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm text-zinc-200">{project.name}</p>
                  <p className="truncate text-[11px] text-zinc-500">
                    {project.issues.length} temuan · {project.responseTime} ms
                  </p>
                </div>
                <button
                  onClick={() => onDebug(project)}
                  className="shrink-0 rounded-md border border-white/[0.09] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-zinc-100"
                >
                  Debug
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
