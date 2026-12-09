"use client";

import { useState } from "react";
import { LoaderCircle, Lock, ShieldCheck, ShieldX } from "lucide-react";
import { readJson } from "@/lib/http";
import type { DomainReport, Project, SslReport } from "@/lib/types";

type Props = { projects: Project[] };
type CombinedReport = { project: Project; ssl: SslReport | null; domain: DomainReport | null; sslError: string | null };

function expiryTone(days: number | null): string {
  if (days === null) return "text-zinc-300";
  if (days < 15) return "animate-pulse text-red-400";
  if (days <= 60) return "text-amber-400";
  return "text-emerald-400";
}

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
  const [domainReport, setDomainReport] = useState<DomainReport | null>(null);
  const [allReports, setAllReports] = useState<CombinedReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkProject(project: Project): Promise<CombinedReport> {
    const request = (endpoint: string) => fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: project.url }),
    });
    const [sslResult, domainResult] = await Promise.allSettled([
      request("/api/ssl-check").then((res) => readJson<SslReport>(res)),
      request("/api/domain-check").then((res) => readJson<DomainReport>(res)),
    ]);
    return {
      project,
      ssl: sslResult.status === "fulfilled" ? sslResult.value : null,
      domain: domainResult.status === "fulfilled" ? domainResult.value : null,
      sslError: sslResult.status === "rejected"
        ? (sslResult.reason instanceof Error ? sslResult.reason.message : "Pemeriksaan SSL gagal")
        : null,
    };
  }

  async function check(event: React.FormEvent) {
    event.preventDefault();
    if (!url.trim() || loading || loadingAll) return;
    setLoading(true);
    setError(null);
    setReport(null);
    setDomainReport(null);
    setAllReports([]);
    const selected = projects.find((item) => item.url === url) ?? {
      id: url,
      name: url,
      url,
      lastChecked: null,
      status: 0,
      isOnline: false,
      responseTime: 0,
      healthScore: 0,
      issues: [],
    };
    try {
      const result = await checkProject(selected);
      setReport(result.ssl);
      setDomainReport(result.domain);
      if (!result.ssl && !result.domain) setError(result.sslError || "Pemeriksaan domain gagal");
      else if (result.sslError) setError(result.sslError);
    } finally {
      setLoading(false);
    }
  }

  async function checkAll() {
    if (projects.length === 0 || loading || loadingAll) return;
    setLoadingAll(true);
    setError(null);
    setReport(null);
    setDomainReport(null);
    setAllReports([]);
    try {
      const results: CombinedReport[] = [];
      for (const project of projects) {
        results.push(await checkProject(project));
        setAllReports([...results]);
      }
    } finally {
      setLoadingAll(false);
    }
  }

  const healthy = report?.https && (report.daysRemaining ?? 0) > 14;
  const maxLatency = Math.max(1, ...(report?.latencies ?? [0]));
  const average =
    report && report.latencies.length
      ? Math.round(report.latencies.reduce((sum, ms) => sum + ms, 0) / report.latencies.length)
      : null;
  const expiringDomains = [
    ...(domainReport ? [{ projectName: projects.find((p) => p.url === url)?.name ?? url, report: domainReport }] : []),
    ...allReports.flatMap((item) => item.domain ? [{ projectName: item.project.name, report: item.domain }] : []),
  ].filter((item) => !item.report.isSubdomainPlatform && item.report.daysRemaining !== null && item.report.daysRemaining < 30);

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-400">
        Pantau sertifikat SSL, masa berlaku domain, registrar, dan latensi respons.
      </p>

      {expiringDomains.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/[0.08] px-4 py-3 text-sm text-red-200">
          <p className="font-semibold">Peringatan: domain segera kedaluwarsa</p>
          <p className="mt-1 text-xs text-red-200/80">{expiringDomains.map((item) => `${item.projectName} (${item.report.daysRemaining} hari)`).join(" · ")}. Segera perpanjang domain.</p>
        </div>
      )}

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
          Cek SSL &amp; Domain
        </button>
        <button
          type="button"
          onClick={() => void checkAll()}
          disabled={loading || loadingAll || projects.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-white/[0.09] bg-white/[0.03] px-4 py-2 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.07] disabled:opacity-50"
        >
          {loadingAll ? <LoaderCircle className="size-4 animate-spin" /> : null}
          Cek Semua Proyek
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
              Pilih proyek lalu jalankan cek untuk melihat status SSL dan masa berlaku domain.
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
              <h2 className="text-sm font-medium text-zinc-200">Masa Berlaku Domain / WHOIS</h2>
              {!domainReport ? (
                <p className="mt-3 text-sm text-zinc-500">Data domain tidak tersedia.</p>
              ) : domainReport.isSubdomainPlatform ? (
                <div className="mt-3 rounded-md border border-sky-500/20 bg-sky-500/[0.06] p-3 text-sm text-sky-300">
                  {domainReport.domain} · Dikelola oleh platform hosting.
                </div>
              ) : (
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-start justify-between gap-3"><dt className="text-zinc-500">Root Domain</dt><dd className="text-right text-zinc-200">{domainReport.domain ?? "—"}</dd></div>
                  <div className="flex items-start justify-between gap-3"><dt className="text-zinc-500">Registrar</dt><dd className="text-right text-zinc-200">{domainReport.registrar ?? "Tidak tersedia"}</dd></div>
                  <div className="flex items-start justify-between gap-3"><dt className="text-zinc-500">Terdaftar</dt><dd className="text-right text-zinc-200">{domainReport.registeredAt ? new Date(domainReport.registeredAt).toLocaleDateString("id-ID") : "—"}</dd></div>
                  <div className="flex items-start justify-between gap-3"><dt className="text-zinc-500">Expired Domain</dt><dd className="text-right text-zinc-200">{domainReport.expiresAt ? new Date(domainReport.expiresAt).toLocaleDateString("id-ID") : "—"}</dd></div>
                  <div className="flex items-start justify-between gap-3"><dt className="text-zinc-500">Sisa Hari</dt><dd className={`text-right font-semibold ${expiryTone(domainReport.daysRemaining)}`}>{domainReport.daysRemaining === null ? domainReport.status : `${domainReport.daysRemaining} hari`}</dd></div>
                </dl>
              )}
              {domainReport?.error && <p className="mt-3 text-xs text-amber-300">{domainReport.error}</p>}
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

      {allReports.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-zinc-200">Hasil Cek Semua Proyek</h2>
          {allReports.map((item) => (
            <article key={item.project.id} className="rounded-lg border border-white/[0.08] bg-zinc-900/30 p-4">
              <h3 className="mb-3 truncate text-sm font-medium text-zinc-100">{item.project.name} <span className="font-normal text-zinc-500">· {item.project.url}</span></h3>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-md border border-white/[0.06] bg-black/20 p-3">
                  <p className="text-xs font-semibold text-zinc-300">Sertifikat SSL</p>
                  {item.ssl ? <p className="mt-2 text-xs leading-6 text-zinc-400">Issuer: {item.ssl.issuer ?? "—"}<br />Expired SSL: {item.ssl.validTo ? new Date(item.ssl.validTo).toLocaleDateString("id-ID") : "—"}<br />Sisa: <span className={expiryTone(item.ssl.daysRemaining)}>{item.ssl.daysRemaining === null ? "—" : `${item.ssl.daysRemaining} hari`}</span></p> : <p className="mt-2 text-xs text-red-300">{item.sslError ?? "Data SSL tidak tersedia"}</p>}
                </div>
                <div className="rounded-md border border-white/[0.06] bg-black/20 p-3">
                  <p className="text-xs font-semibold text-zinc-300">Masa Berlaku Domain</p>
                  {item.domain ? item.domain.isSubdomainPlatform ? <p className="mt-2 text-xs text-sky-300">{item.domain.domain} · Managed by Platform</p> : <p className="mt-2 text-xs leading-6 text-zinc-400">Root: {item.domain.domain ?? "—"}<br />Registrar: {item.domain.registrar ?? "—"}<br />Expired: {item.domain.expiresAt ? new Date(item.domain.expiresAt).toLocaleDateString("id-ID") : "—"}<br />Sisa: <span className={expiryTone(item.domain.daysRemaining)}>{item.domain.daysRemaining === null ? item.domain.status : `${item.domain.daysRemaining} hari`}</span></p> : <p className="mt-2 text-xs text-amber-300">Data domain tidak tersedia</p>}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
