"use client";

import { useState } from "react";
import { CloudDownload, LoaderCircle, Save, Send } from "lucide-react";
import { readJson } from "@/lib/http";
import type { AppSettings } from "@/lib/types";

type Props = {
  settings: AppSettings;
  onSaved: (settings: AppSettings) => void;
  onSynced?: () => Promise<unknown>;
};

const INTERVALS = [0, 15, 30, 60, 120, 360];

type TestResult = { ok: boolean; status: number; detail: string };

export default function SettingsAutomation({ settings, onSaved, onSynced }: Props) {
  const [intervalMinutes, setIntervalMinutes] = useState(settings.intervalMinutes);
  const [threshold, setThreshold] = useState(String(settings.responseThresholdMs));
  const [webhookUrl, setWebhookUrl] = useState(settings.webhookUrl);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncingVercel, setSyncingVercel] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  async function syncVercel() {
    if (syncingVercel) return;
    setSyncingVercel(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/vercel/sync", { method: "POST" });
      const data = await readJson<{ syncedCount: number }>(res);
      await onSynced?.();
      setNotice(`${data.syncedCount} proyek baru ditambahkan dari Vercel.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sinkronisasi Vercel gagal");
    } finally {
      setSyncingVercel(false);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ intervalMinutes, responseThresholdMs: Number(threshold), webhookUrl }),
      });
      const data = await readJson<AppSettings>(res);
      onSaved(data);
      setThreshold(String(data.responseThresholdMs));
      setWebhookUrl(data.webhookUrl);
      setNotice("Pengaturan tersimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan pengaturan");
    } finally {
      setSaving(false);
    }
  }

  async function testWebhook() {
    if (!webhookUrl.trim() || testing) return;
    setTesting(true);
    setError(null);
    setNotice(null);
    setTestResult(null);
    try {
      const res = await fetch("/api/webhook-test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: webhookUrl.trim() }),
      });
      setTestResult(await readJson<TestResult>(res));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tes webhook gagal");
    } finally {
      setTesting(false);
    }
  }

  const thresholdNote =
    Number(threshold) >= 100 && Number(threshold) <= 30_000
      ? `Response di atas ${Number(threshold)} ms akan ditandai kuning di Overview dan memicu webhook saat scan.`
      : "Isi angka 100–30000 ms.";

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      <p className="text-sm text-zinc-400">
        Atur ritme audit otomatis, ambang peringatan, dan kanal notifikasi tim.
      </p>

      {(error || notice) && (
        <p
          className={`rounded-md border px-3 py-2 text-sm ${
            error
              ? "border-red-500/25 bg-red-500/[0.06] text-red-300"
              : "border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-300"
          }`}
        >
          {error ?? notice}
        </p>
      )}

      <section className="divide-y divide-white/[0.08] rounded-lg border border-white/[0.08] bg-zinc-900/40">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-medium text-zinc-200">Vercel Auto-Sync</h2>
            <p className="mt-1 text-[11px] text-zinc-500">Tambahkan proyek Vercel yang belum terdaftar ke auditor.</p>
          </div>
          <button type="button" onClick={() => void syncVercel()} disabled={syncingVercel} className="inline-flex items-center justify-center gap-2 rounded-md border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-sm text-zinc-200 transition hover:bg-white/[0.07] disabled:opacity-50">
            {syncingVercel ? <LoaderCircle className="size-4 animate-spin" /> : <CloudDownload className="size-4" />}
            Sinkronisasi Sekarang
          </button>
        </div>
        <div className="grid gap-2 px-5 py-4 sm:grid-cols-[220px_1fr] sm:items-center">
          <label htmlFor="interval" className="text-sm text-zinc-300">
            Interval auto-scan
          </label>
          <div className="flex items-center gap-3">
            <select
              id="interval"
              value={intervalMinutes}
              onChange={(event) => setIntervalMinutes(Number(event.target.value))}
              className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition focus:border-emerald-500/50"
            >
              {INTERVALS.map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? "Mati" : `Setiap ${value} menit`}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-zinc-500">
              {intervalMinutes === 0
                ? "Scan hanya berjalan saat tombol ditekan."
                : `Dashboard menjalankan Scan Semua tiap ${intervalMinutes} menit selama tab terbuka.`}
            </p>
          </div>
        </div>

        <div className="grid gap-2 px-5 py-4 sm:grid-cols-[220px_1fr] sm:items-center">
          <label htmlFor="threshold" className="text-sm text-zinc-300">
            Ambang response time
          </label>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <input
                id="threshold"
                type="number"
                min={100}
                max={30000}
                step={50}
                value={threshold}
                onChange={(event) => setThreshold(event.target.value)}
                className="w-28 rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm tabular-nums text-zinc-200 outline-none transition focus:border-emerald-500/50"
              />
              <span className="text-sm text-zinc-500">ms</span>
            </div>
            <p className="text-[11px] text-zinc-500">{thresholdNote}</p>
          </div>
        </div>

        <div className="grid gap-2 px-5 py-4 sm:grid-cols-[220px_1fr] sm:items-start">
          <label htmlFor="webhook" className="pt-2 text-sm text-zinc-300">
            Webhook notifikasi
          </label>
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="webhook"
                value={webhookUrl}
                onChange={(event) => setWebhookUrl(event.target.value)}
                placeholder="https://discord.com/api/webhooks/… atau https://api.telegram.org/bot…/sendMessage?chat_id=…"
                className="flex-1 rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500/50"
              />
              <button
                type="button"
                onClick={() => void testWebhook()}
                disabled={testing || !webhookUrl.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-sm text-zinc-200 transition hover:bg-white/[0.07] disabled:opacity-50"
              >
                {testing ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}
                Test Kirim
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Discord membaca field <code className="text-zinc-400">content</code>, Telegram membaca{" "}
              <code className="text-zinc-400">text</code> — keduanya dikirim bersamaan.
            </p>
            {testResult && (
              <p
                className={`rounded-md border px-3 py-2 text-[12px] ${
                  testResult.ok
                    ? "border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-300"
                    : "border-amber-500/25 bg-amber-500/[0.06] text-amber-300"
                }`}
              >
                {testResult.ok ? "Terkirim" : "Gagal"} · HTTP {testResult.status}
                {testResult.detail ? ` · ${testResult.detail.slice(0, 160)}` : ""}
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
          Simpan Pengaturan
        </button>
        <p className="text-[11px] text-zinc-500">Tersimpan di data/settings.json</p>
      </div>
    </form>
  );
}
