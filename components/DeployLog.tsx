"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import type { LogEntry, LogKind, Project } from "@/lib/types";

type Props = { projects: Project[] };

const KINDS: { value: LogKind; label: string; tone: string }[] = [
  { value: "deploy", label: "Deploy", tone: "border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-300" },
  { value: "bug", label: "Bug fix", tone: "border-amber-500/25 bg-amber-500/[0.08] text-amber-300" },
  { value: "todo", label: "To-do", tone: "border-indigo-500/25 bg-indigo-500/[0.08] text-indigo-300" },
];

const kindOf = (kind: LogKind) => KINDS.find((item) => item.value === kind) ?? KINDS[0];

export default function DeployLog({ projects }: Props) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [kind, setKind] = useState<LogKind>("deploy");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/logs", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Gagal memuat log");
        return Array.isArray(data) ? (data as LogEntry[]) : [];
      })
      .then((data) => {
        if (!cancelled) setLogs(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Gagal memuat log");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!projectId || !message.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/logs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId, kind, message: message.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal menyimpan log");
      setLogs((prev) => [data as LogEntry, ...prev]);
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan log");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      const res = await fetch(`/api/logs?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Gagal menghapus log");
      }
      setLogs((prev) => prev.filter((log) => log.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus log");
    }
  }

  const nameOf = (id: string) => projects.find((project) => project.id === id)?.name ?? "Proyek dihapus";
  const visible = filter === "all" ? logs : logs.filter((log) => log.projectId === filter);

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-400">
        Catat riwayat deploy, perbaikan bug, dan rencana kerja tiap website dalam satu tempat.
      </p>

      <form onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-zinc-900/40 p-3 lg:flex-row lg:items-center">
        <select
          value={projectId}
          onChange={(event) => setProjectId(event.target.value)}
          className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition focus:border-emerald-500/50 lg:max-w-[180px]"
        >
          <option value="">Pilih proyek</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as LogKind)}
          className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition focus:border-emerald-500/50 lg:max-w-[130px]"
        >
          {KINDS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={500}
          placeholder="Contoh: deploy v1.2 — perbaiki 404 di halaman kontak"
          className="flex-1 rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500/50"
        />
        <button
          type="submit"
          disabled={saving || !projectId || !message.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
          Simpan
        </button>
      </form>

      {error && (
        <p className="rounded-md border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-sm text-red-300">{error}</p>
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-md border px-2.5 py-1 text-[11px] transition ${
              filter === "all"
                ? "border-white/20 bg-white/[0.06] text-zinc-100"
                : "border-white/[0.07] text-zinc-400 hover:bg-white/[0.04]"
            }`}
          >
            Semua ({logs.length})
          </button>
          {projects.map((project) => {
            const count = logs.filter((log) => log.projectId === project.id).length;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => setFilter(project.id)}
                className={`rounded-md border px-2.5 py-1 text-[11px] transition ${
                  filter === project.id
                    ? "border-white/20 bg-white/[0.06] text-zinc-100"
                    : "border-white/[0.07] text-zinc-400 hover:bg-white/[0.04]"
                }`}
              >
                {project.name} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <section className="overflow-hidden rounded-lg border border-white/[0.07] bg-zinc-900/30">
        {loading ? (
          <p className="px-4 py-8 text-center text-sm text-zinc-500">Memuat log…</p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-zinc-500">
            Belum ada catatan. Tambahkan deploy atau bug fix pertama di atas.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {visible.map((log) => {
              const meta = kindOf(log.kind);
              return (
                <li key={log.id} className="flex items-start gap-3 px-4 py-3">
                  <span className={`mt-0.5 shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-medium ${meta.tone}`}>
                    {meta.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-200">{log.message}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {nameOf(log.projectId)} ·{" "}
                      {new Date(log.createdAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void remove(log.id)}
                    aria-label={`Hapus catatan ${meta.label}`}
                    className="shrink-0 rounded-md p-1.5 text-zinc-600 transition hover:bg-white/[0.06] hover:text-red-400"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
