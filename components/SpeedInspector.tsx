"use client";

import { useState } from "react";
import { Gauge, LoaderCircle, Zap } from "lucide-react";
import type { Project, SpeedReport } from "@/lib/types";

type Props = { projects: Project[] };

const kb = (bytes: number) => `${(bytes / 1024).toFixed(bytes > 102_400 ? 0 : 1)} KB`;

function Metric({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <div className="px-5 py-4">
      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${tone ?? "text-zinc-50"}`}>{value}</p>
      <p className="mt-1 text-[11px] text-zinc-500">{hint}</p>
    </div>
  );
}

export default function SpeedInspector({ projects }: Props) {
  const [url, setUrl] = useState(projects[0]?.url ?? "");
  const [report, setReport] = useState<SpeedReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check(event: React.FormEvent) {
    event.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      const res = await fetch("/api/speed-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Pemeriksaan kecepatan gagal");
      setReport(data as SpeedReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pemeriksaan kecepatan gagal");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-400">
        Ukur berat halaman, jumlah aset, dan gambar besar yang memperlambat muat situs.
      </p>

      <form
        onSubmit={check}
        className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-zinc-900/40 p-3 sm:flex-row sm:items-center"
      >
        <select
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition focus:border-emerald-500/50 sm:max-w-[220px]"
        >
          <option value="">URL manual</option>
          {projects.map((project) => (
            <option key={project.id} value={project.url}>
              {project.name}
            </option>
          ))}
        </select>
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://contoh.com"
          className="flex-1 rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500/50"
        />
        <button
          type="submit"
          disabled={loading || !url.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {loading ? <LoaderCircle className="size-4 animate-spin" /> : <Gauge className="size-4" />}
          Cek Kecepatan
        </button>
      </form>

      {error && (
        <p className="rounded-md border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-sm text-red-300">{error}</p>
      )}

      {!report && !loading && !error && (
        <div className="grid place-items-center rounded-lg border border-dashed border-white/[0.08] bg-zinc-900/20 px-6 py-16 text-center">
          <div className="flex flex-col items-center gap-2">
            <span className="grid size-12 place-items-center rounded-full border border-white/[0.08] bg-white/[0.03]">
              <Zap className="size-5 text-zinc-500" />
            </span>
            <p className="mt-1 text-sm text-zinc-400">Belum ada pemeriksaan</p>
            <p className="max-w-sm text-xs text-zinc-600">
              Jalankan cek untuk melihat ukuran HTML, jumlah script/CSS, dan gambar berat.
            </p>
          </div>
        </div>
      )}

      {report && (
        <>
          <section
            aria-label="Metrik kecepatan"
            className="grid grid-cols-2 divide-y divide-white/[0.08] overflow-hidden rounded-lg border border-white/[0.08] bg-zinc-900/40 sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:grid-cols-5"
          >
            <Metric label="Ukuran HTML" value={kb(report.htmlBytes)} hint={`HTTP ${report.status}`} />
            <Metric label="Response" value={`${report.responseTime} ms`} hint="TTFB + transfer" />
            <Metric label="Script" value={`${report.scripts}`} hint={`inline ${kb(report.inlineScriptBytes)}`} />
            <Metric label="Stylesheet" value={`${report.stylesheets}`} hint="file CSS eksternal" />
            <Metric
              label="Gambar Berat"
              value={`${report.heavyImages.length}`}
              hint={`dari ${report.images} gambar`}
              tone={report.heavyImages.length > 0 ? "text-amber-400" : "text-zinc-50"}
            />
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <section className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
              <h2 className="text-sm font-medium text-zinc-200">Saran Optimasi</h2>
              <ul className="mt-2 divide-y divide-white/[0.06]">
                {report.suggestions.map((suggestion) => (
                  <li key={suggestion} className="py-2.5 text-[13px] leading-relaxed text-zinc-300">
                    {suggestion}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
              <h2 className="text-sm font-medium text-zinc-200">Gambar Berat (&gt; 150 KB)</h2>
              <ul className="mt-2 divide-y divide-white/[0.06]">
                {report.heavyImages.length === 0 && (
                  <li className="py-2.5 text-sm text-zinc-500">Tidak ada gambar besar terdeteksi.</li>
                )}
                {report.heavyImages.map((image) => (
                  <li key={image.src} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate text-[13px] text-zinc-300">{image.src}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-amber-400">{kb(image.bytes)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
