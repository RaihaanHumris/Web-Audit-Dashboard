"use client";

/* eslint-disable @next/next/no-img-element */

import { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  LoaderCircle,
  Search,
  Share2,
  XCircle,
} from "lucide-react";
import { readJson } from "@/lib/http";
import type { Project } from "@/lib/types";
import type { SeoReport, SeoProblem } from "@/lib/seo";
import { Toast } from "@/lib/swal";

type Result = SeoReport & { status: number; responseTime: number };

const scoreTone = (score: number) =>
  score >= 80 ? "text-emerald-400" : score >= 50 ? "text-amber-400" : "text-red-400";

const SEVERITY_DOT: Record<SeoProblem["severity"], string> = {
  high: "bg-red-400",
  medium: "bg-amber-400",
  low: "bg-sky-400",
};

function Metric({ label, value, hint, tone }: { label: string; value: string | number; hint: string; tone?: string }) {
  return (
    <div className="px-5 py-4">
      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${tone ?? "text-zinc-50"}`}>
        {value}
      </p>
      <p className="mt-1 text-[11px] text-zinc-500">{hint}</p>
    </div>
  );
}

function CheckRow({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <span className="flex min-w-0 items-start gap-2">
        {ok ? (
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
        ) : (
          <XCircle className="mt-0.5 size-3.5 shrink-0 text-zinc-600" />
        )}
        <span className="min-w-0">
          <span className="block text-sm text-zinc-200">{label}</span>
          <span className="block truncate text-[11px] text-zinc-500">{detail}</span>
        </span>
      </span>
      <span className={`shrink-0 text-[11px] ${ok ? "text-emerald-400" : "text-zinc-500"}`}>
        {ok ? "OK" : "Perlu"}
      </span>
    </li>
  );
}

type Props = {
  projects: Project[];
};

export default function SeoAnalyzer({ projects }: Props) {
  const [selected, setSelected] = useState<string>("manual");
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLElement>(null);

  async function analyze(event: React.FormEvent) {
    event.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/seo-test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      setResult(await readJson<Result>(res));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analisis SEO gagal");
    } finally {
      setLoading(false);
    }
  }

  async function copyTags() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.metaTags);
    } catch {
      // Clipboard API butuh secure context + izin; fallback textarea untuk browser lain.
      const el = document.createElement("textarea");
      el.value = result.metaTags;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand("copy");
      el.remove();
      if (!ok) {
        // Pilih teksnya supaya pengguna tinggal Ctrl+C.
        const range = document.createRange();
        if (codeRef.current) {
          range.selectNodeContents(codeRef.current);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        }
        setError("Clipboard diblokir browser — teks sudah terpilih, tekan Ctrl+C.");
        return;
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    void Toast.fire({ icon: "success", title: "Kode berhasil disalin" });
  }

  const target = (() => {
    try {
      return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    } catch {
      return null;
    }
  })();

  const ogReady = !!result?.og.title && !!result?.og.description && !!result?.og.image;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-400">
        Periksa meta tag, struktur heading, dan kesiapan index halaman sebelum rilis.
      </p>

      <form
        onSubmit={analyze}
        className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-zinc-900/40 p-3 sm:flex-row sm:items-center"
      >
        <select
          value={selected}
          onChange={(event) => {
            const value = event.target.value;
            setSelected(value);
            const project = projects.find((p) => p.id === value);
            if (project) setUrl(project.url);
          }}
          className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition focus:border-emerald-500/50 sm:max-w-[200px]"
        >
          <option value="manual">URL manual</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
        <input
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setSelected("manual");
          }}
          placeholder="https://contoh.com"
          className="flex-1 rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500/50"
        />
        <button
          type="submit"
          disabled={loading || !url.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {loading ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
          Analisis SEO
        </button>
      </form>

      {error && (
        <p className="rounded-md border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      {!result && !loading && (
        <div className="grid place-items-center rounded-lg border border-dashed border-white/[0.08] bg-zinc-900/20 px-6 py-16 text-center">
          <div className="flex flex-col items-center gap-2">
            <span className="grid size-12 place-items-center rounded-full border border-white/[0.08] bg-white/[0.03]">
              <Search className="size-5 text-zinc-500" />
            </span>
            <p className="mt-1 text-sm text-zinc-400">Belum ada analisis</p>
            <p className="max-w-sm text-xs text-zinc-600">
              Pilih proyek atau tempel URL, lalu jalankan analisis untuk melihat skor SEO, pratinjau
              SERP, dan rekomendasi meta tag.
            </p>
          </div>
        </div>
      )}

      {result && (
        <>
          <section
            aria-label="Metrik SEO"
            className="grid grid-cols-2 divide-y divide-white/[0.08] overflow-hidden rounded-lg border border-white/[0.08] bg-zinc-900/40 sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:grid-cols-5"
          >
            <Metric
              label="SEO Score"
              value={result.score}
              hint={`HTTP ${result.status} · ${result.responseTime} ms`}
              tone={scoreTone(result.score)}
            />
            <Metric
              label="Title Length"
              value={result.title.length}
              hint={result.title.length >= 30 && result.title.length <= 60 ? "ideal 30–60" : "target 30–60"}
            />
            <Metric
              label="Meta Desc"
              value={result.description.length}
              hint={result.description.length >= 70 && result.description.length <= 160 ? "ideal 70–160" : "target 70–160"}
            />
            <Metric label="H1 Count" value={result.headings.h1Count} hint={`${result.headings.h2Count} H2 · ${result.headings.h3Count} H3`} />
            <Metric
              label="Missing Alt"
              value={result.images.missingAlt}
              hint={`dari ${result.images.total} gambar`}
              tone={result.images.missingAlt > 0 ? "text-amber-400" : "text-zinc-50"}
            />
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <section className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
              <h2 className="text-sm font-medium text-zinc-200">Google SERP Preview</h2>
              <p className="text-[11px] text-zinc-600">Simulasi hasil pencarian desktop.</p>
              <div className="mt-3 rounded-md bg-white p-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-7 place-items-center rounded-full border border-[#e8eaed] bg-[#f8f9fa] text-[11px] font-semibold text-[#5f6368]">
                    {(target?.host ?? result.url).charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] leading-4 text-[#202124]">{target?.host ?? result.url}</p>
                    <p className="truncate text-[12px] leading-4 text-[#4d5156]">{result.url}</p>
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-xl leading-7 text-[#1a0dab]">
                  {result.title.text ? result.title.text.slice(0, 60) : "Halaman tanpa meta title"}
                </p>
                <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-[#4d5156]">
                  {result.description.text
                    ? result.description.text.slice(0, 160)
                    : "Belum ada meta description — Google akan mengarang cuplikan dari isi halaman."}
                </p>
              </div>
            </section>

            <section className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
              <h2 className="flex items-center gap-2 text-sm font-medium text-zinc-200">
                <Share2 className="size-3.5 text-zinc-500" />
                Social Share Preview
              </h2>
              <p className="text-[11px] text-zinc-600">Tampilan saat tautan dibagikan.</p>
              <div className="mt-3 overflow-hidden rounded-md border border-white/[0.08]">
                <div className="aspect-[1.91/1] bg-zinc-950">
                  {result.og.image ? (
                    <img src={result.og.image} alt="Pratinjau og:image" className="size-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-xs text-zinc-600">
                      og:image tidak ditemukan
                    </div>
                  )}
                </div>
                <div className="border-t border-white/[0.07] bg-zinc-900/60 px-3 py-2.5">
                  <p className="truncate text-[10px] uppercase tracking-wide text-zinc-500">
                    {target?.host ?? result.url}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-medium text-zinc-100">
                    {result.og.title ?? result.title.text ?? "Judul halaman"}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500">
                    {result.og.description ?? result.description.text ?? "Deskripsi halaman."}
                  </p>
                </div>
              </div>
            </section>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <section className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
              <h2 className="text-sm font-medium text-zinc-200">Checklist Teknis</h2>
              <ul className="mt-1 divide-y divide-white/[0.06]">
                <CheckRow
                  ok={result.robotsTxt === 200}
                  label="robots.txt"
                  detail={result.robotsTxt === null ? "tidak dapat diperiksa" : `HTTP ${result.robotsTxt}`}
                />
                <CheckRow
                  ok={result.sitemapXml === 200}
                  label="sitemap.xml"
                  detail={result.sitemapXml === null ? "tidak dapat diperiksa" : `HTTP ${result.sitemapXml}`}
                />
                <CheckRow
                  ok={!!result.canonical}
                  label="Canonical URL"
                  detail={result.canonical ?? "belum dideklarasikan"}
                />
                <CheckRow
                  ok={ogReady}
                  label="Open Graph"
                  detail={ogReady ? "og:title, og:description, og:image lengkap" : "ada tag Open Graph yang kosong"}
                />
              </ul>

              <h3 className="mt-4 text-xs font-medium uppercase tracking-wide text-zinc-400">
                Rekomendasi ({result.problems.length})
              </h3>
              <ul className="mt-1 divide-y divide-white/[0.06]">
                {result.problems.length === 0 && (
                  <li className="py-2.5 text-sm text-emerald-400">Semua pemeriksaan SEO utama lolos.</li>
                )}
                {result.problems.map((problem) => (
                  <li key={problem.id} className="flex gap-2 py-2.5">
                    <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${SEVERITY_DOT[problem.severity]}`} />
                    <div className="min-w-0">
                      <p className="text-sm text-zinc-200">{problem.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">{problem.solution}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-lg border border-white/[0.07] bg-zinc-900/30 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-zinc-200">Generated Meta Tags</h2>
                <button
                  onClick={copyTags}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.06]"
                >
                  {copied ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                  {copied ? "Tersalin" : "Copy"}
                </button>
              </div>
              <p className="text-[11px] text-zinc-600">
                Tempel di <code className="text-zinc-400">&lt;head&gt;</code>; nilai yang sudah benar dipertahankan.
              </p>
              <pre className="mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-white/[0.06] bg-black/40 p-3 text-[11px] leading-relaxed text-zinc-300">
                <code ref={codeRef}>{result.metaTags}</code>
              </pre>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
