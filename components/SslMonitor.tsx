"use client";

import { useState } from "react";
import { LoaderCircle, Lock, ShieldCheck, ShieldX } from "lucide-react";
import type { Project, SslReport } from "@/lib/types";

type Props = { projects: Project[] };

function Metric({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="px-5 py-4">
      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${tone ?? "text-zinc-50"}`}>{value}</p>
      {hint && <p className="mt-1 truncate text-[11px] text-zinc-500">{hint}</p>}
    </div>
  );
}

export default function SslMonitor({ projects }: Props) {
  const [url, setUrl] = useState(projects[0]?.url ?? "");
  const [report, setReport] = useState<SslReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check(event: React.FormEvent) {
    event.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      const res = await fetch("/api/ssl-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Pemeriksaan SSL gagal");
      setReport(data as SslReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pemeriksaan SSL gagal");
    } finally {
      setLoading(false);
    }
  }

  const healthy = report?.https && (report.daysRemaining ?? 0) > 14;
  const maxLatency = Math.max(1, ...(report?.latencies ?? [0]));
  const average =
    report && report.latencies.length
      ? Math.round(report.latencies.reduce((sum, ms) => sum + ms, 0) / report.latencies.length)
      : null;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-400">
        Pantau protokol HTTPS, masa berlaku sertifikat TLS, dan latensi respons secara berkala.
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
          {loading ? <LoaderCircle className="size-4 animate-spin" /> : <Lock className="size-4" />}
          Cek SSL
        </button>
      </form>

      {error && (
        <p className="rounded-md border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-sm text-red-300">{error}</p>
      )}

      {!report && !loading && !error && (
        <div className="grid place-items-center rounded-lg border border-dashed border-white/[0.08] bg-zinc-900/20 px-6 py-16 text-center">
          <div className="flex flex-col items-center gap-2">
            <span className="grid size-12 place-items-center rounded-full border border-white/[0.08] bg-white/[0.03]">
              <Lock className="size-5 text-zinc-500" />
            </span>
            <p className="mt-1 text-sm text-zinc-400">Belum ada pemeriksaan</p>
            <p className="max-w-sm text-xs text-zinc-600">
              Pilih proyek lalu jalankan cek untuk melihat issuer, masa berlaku, dan latensi.
            </p>
          </div>
        </div>
      )}

      {report && (
        <>
          <section
            aria-label="Metrik SSL"
            className="grid grid-cols-2 divide-y divide-white/[0.08] overflow-hidden rounded-lg border border-white/[0.08] bg-zinc-900/40 sm:grid-cols-4 sm:divide-x sm:divide-y-0"
          >
            <Metric
              label="HTTPS"
              value={report.https ? "Aktif" : "Tidak aktif"}
              hint={report.host}
              tone={report.https ? "text-emerald-400" : "text-red-400"}
            />
            <Metric label="Protokol" value={report.protocol ?? "—"} hint="TLS yang dinegosiasikan" />
            <Metric
              label="Sisa Masa Berlaku"
              value={report.daysRemaining === null ? "—" : `${report.daysRemaining} hari`}
              hint={report.validTo ? new Date(report.validTo).toLocaleDateString("id-ID") : undefined}
              tone={
                report.daysRemaining === null
                  ? "text-zinc-50"
                  : report.daysRemaining > 30
                    ? "text-emerald-400"
                    : report.daysRemaining > 7
                      ? "text-amber-400"
                      : "text-red-400"
              }
            />
            <Metric label="Latensi Rata-rata" value={average === null ? "—" : `${average} ms`} hint="3 sampel" />
          </section>

          {report.error && (
            <p className="rounded-md border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-sm text-amber-300">
              {report.error}
            </p>
          )}

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <section className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
              <h2 className="text-sm font-medium text-zinc-200">Detail Sertifikat</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-zinc-500">Issuer</dt>
                  <dd className="text-right text-zinc-200">{report.issuer ?? "—"}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-zinc-500">Common Name</dt>
                  <dd className="text-right text-zinc-200">{report.subject ?? "—"}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-zinc-500">Valid dari</dt>
                  <dd className="text-right text-zinc-200">
                    {report.validFrom ? new Date(report.validFrom).toLocaleDateString("id-ID") : "—"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-zinc-500">Terverifikasi CA</dt>
                  <dd className="inline-flex items-center gap-1.5 text-right text-zinc-200">
                    {report.authorized ? (
                      <ShieldCheck className="size-3.5 text-emerald-400" />
                    ) : (
                      <ShieldX className="size-3.5 text-amber-400" />
                    )}
                    {report.authorized ? "Ya" : "Tidak"}
                  </dd>
                </div>
              </dl>
              <p className={`mt-3 text-[11px] ${healthy ? "text-emerald-400" : "text-amber-400"}`}>
                {healthy
                  ? "Sertifikat sehat dan masih jauh dari kedaluwarsa."
                  : "Perbarui atau pasang ulang sertifikat sebelum masa berlaku habis."}
              </p>
            </section>

            <section className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
              <h2 className="text-sm font-medium text-zinc-200">Riwayat Response Time</h2>
              <p className="text-[11px] text-zinc-600">3 permintaan terakhir saat pemeriksaan.</p>
              <ul className="mt-4 flex flex-col gap-3">
                {report.latencies.length === 0 && <li className="text-sm text-zinc-500">Sampel tidak tersedia.</li>}
                {report.latencies.map((ms, index) => (
                  <li key={index} className="flex items-center gap-3">
                    <span className="w-12 shrink-0 text-[11px] text-zinc-500">#{index + 1}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <span
                        className="block h-full rounded-full bg-emerald-500/70"
                        style={{ width: `${Math.max(4, Math.round((ms / maxLatency) * 100))}%` }}
                      />
                    </span>
                    <span className="w-16 shrink-0 text-right text-[11px] tabular-nums text-zinc-300">{ms} ms</span>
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
