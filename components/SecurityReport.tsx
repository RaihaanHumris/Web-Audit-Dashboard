"use client";

import { useMemo, useState } from "react";
import { Bug, ShieldCheck } from "lucide-react";
import { hostOf, issueCategory, scoreTone, type Issue, type Severity } from "@/lib/types";
import type { Project } from "@/lib/types";

const SEVERITY: Record<Severity, { label: string; className: string }> = {
  high: { label: "Kritis", className: "bg-red-500/15 text-red-400 ring-red-500/30" },
  medium: { label: "Sedang", className: "bg-amber-500/15 text-amber-400 ring-amber-500/30" },
  low: { label: "Ringan", className: "bg-sky-500/15 text-sky-400 ring-sky-500/30" },
};

const CATEGORIES = ["Semua", "Security", "Performance", "SEO", "Broken Links"] as const;
type Category = (typeof CATEGORIES)[number];

type Props = {
  projects: Project[];
};

export default function SecurityReport({ projects }: Props) {
  const [category, setCategory] = useState<Category>("Semua");

  const entries = useMemo(() => {
    const rows: { project: Project; issue: Issue }[] = [];
    for (const project of projects) {
      for (const issue of project.issues) {
        if (category !== "Semua" && issueCategory(issue) !== category) continue;
        rows.push({ project, issue });
      }
    }
    const rank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
    return rows.sort((a, b) => rank[a.issue.severity] - rank[b.issue.severity]);
  }, [projects, category]);

  const counts = useMemo(() => {
    const all = projects.flatMap((p) => p.issues);
    return {
      high: all.filter((i) => i.severity === "high").length,
      medium: all.filter((i) => i.severity === "medium").length,
      low: all.filter((i) => i.severity === "low").length,
      total: all.length,
    };
  }, [projects]);

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-sm text-zinc-400">
          Rekap seluruh temuan audit lintas proyek beserta solusi perbaikannya.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total Temuan", value: counts.total, className: "text-zinc-100" },
          { label: "Kritis", value: counts.high, className: "text-red-400" },
          { label: "Sedang", value: counts.medium, className: "text-amber-400" },
          { label: "Ringan", value: counts.low, className: "text-sky-400" },
        ].map(({ label, value, className }) => (
          <div key={label} className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</p>
            <p className={`mt-2 text-2xl font-semibold tabular-nums ${className}`}>{value}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-1.5 rounded-md border border-white/[0.07] bg-zinc-900/30 p-1.5">
        {CATEGORIES.map((item) => (
          <button
            key={item}
            onClick={() => setCategory(item)}
            className={`rounded-lg px-3 py-1.5 text-sm transition ${
              category === item ? "bg-white/[0.08] text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {entries.length === 0 ? (
        <p className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/[0.08] p-12 text-sm text-zinc-500">
          <ShieldCheck className="size-4 text-emerald-400" />
          Tidak ada temuan pada kategori ini.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {entries.map(({ project, issue }, index) => (
            <li
              key={`${project.id}-${issue.type}-${index}`}
              className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                    <Bug className="size-4 shrink-0 text-amber-400" />
                    {issue.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                    {project.name} · {hostOf(project.url)} · {issueCategory(issue)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${SEVERITY[issue.severity].className}`}>
                    {SEVERITY[issue.severity].label}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${scoreTone(project.healthScore)}`}>
                    Skor {project.healthScore}
                  </span>
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{issue.solution}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
