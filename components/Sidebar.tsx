"use client";

import {
  Activity,
  Bug,
  Gauge,
  LayoutDashboard,
  ListChecks,
  LoaderCircle,
  LogOut,
  ScrollText,
  Search,
  Settings2,
  ShieldAlert,
  Terminal,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Project, View } from "@/lib/types";
import { confirmDialog, Toast } from "@/lib/swal";

type Badge = "projects" | "issues";

const SECTIONS: { title: string; items: { key: View; label: string; icon: LucideIcon; badge?: Badge }[] }[] = [
  {
    title: "Monitoring",
    items: [
      { key: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
      { key: "projects", label: "Daftar Proyek & Audit", icon: ListChecks, badge: "projects" },
      { key: "ssl", label: "Uptime & SSL Monitor", icon: Activity },
    ],
  },
  {
    title: "Debugging & Optimasi",
    items: [
      { key: "debugger", label: "Live Debugger & Tester", icon: Bug },
      { key: "seo", label: "SEO & Meta Analyzer", icon: Search },
      { key: "speed", label: "Speed & Asset Inspector", icon: Gauge },
    ],
  },
  {
    title: "Keamanan & Log",
    items: [
      { key: "reports", label: "Laporan Celah Keamanan", icon: ShieldAlert, badge: "issues" },
      { key: "logs", label: "Deployment & Bug Log", icon: ScrollText },
      { key: "settings", label: "Pengaturan & Otomasi", icon: Settings2 },
    ],
  },
  {
    title: "Developer Tools",
    items: [{ key: "cli-docs", label: "Dokumentasi CLI", icon: Terminal }],
  },
];

type Props = {
  view: View;
  onChange: (view: View) => void;
  open: boolean;
  onClose: () => void;
  projectCount: number;
  issueCount: number;
  lastAudit: string | null;
  onRefresh: () => Promise<Project[]>;
  onScanAll: (targetList?: Project[]) => Promise<boolean>;
  scanningAll: boolean;
};

export default function Sidebar({
  view,
  onChange,
  open,
  onClose,
  projectCount,
  issueCount,
  lastAudit,
  onRefresh,
  onScanAll,
  scanningAll,
}: Props) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const badgeValue = (badge: Badge) => (badge === "projects" ? projectCount : issueCount);

  async function handleQuickScanAll() {
    if (scanningAll || syncing) return;
    setSyncing(true);
    let latest: Project[] | undefined;
    try {
      const syncResponse = await fetch("/api/vercel/sync", { method: "POST" });
      const syncResult = await syncResponse.json() as { error?: string };
      if (!syncResponse.ok) throw new Error(syncResult.error || "Sinkronisasi Vercel gagal");
      latest = await onRefresh().catch(() => undefined);
    } catch (err) {
      void Toast.fire({ icon: "error", title: err instanceof Error ? err.message : "Sinkronisasi Vercel gagal" });
      return;
    } finally {
      setSyncing(false);
    }
    const ok = await onScanAll(latest);
    void Toast.fire({ icon: ok ? "success" : "error", title: ok ? "Quick Scan All selesai" : "Quick Scan All gagal" });
  }

  async function logout() {
    const confirmed = await confirmDialog({
      title: "Keluar dari Web Auditor?",
      text: "Sesi administrator akan diakhiri.",
      confirmText: "Logout",
    });
    if (!confirmed) return;
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const nav = (
    <nav className="flex-1 overflow-y-auto p-2 flex flex-col gap-5">
      {SECTIONS.map((section) => (
        <div key={section.title}>
          <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            {section.title}
          </p>
          <div className="flex flex-col gap-0.5">
            {section.items.map(({ key, label, icon: Icon, badge }) => {
              const active = view === key;
              const count = badge ? badgeValue(badge) : 0;
              return (
                <button
                  key={key}
                  onClick={() => {
                    onChange(key);
                    onClose();
                  }}
                  aria-current={active ? "page" : undefined}
                  title={label}
                  className={`flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-left text-[13px] transition ${
                    active
                      ? "bg-white/[0.06] font-medium text-zinc-50"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                  }`}
                >
                  <Icon className={`size-4 shrink-0 ${active ? "text-emerald-400" : "text-zinc-500"}`} />
                  <span className="truncate">{label}</span>
                  {badge && count > 0 && (
                    <span
                      className={`ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                        badge === "issues"
                          ? "bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-500/25"
                          : "bg-white/[0.06] text-zinc-300 ring-1 ring-inset ring-white/[0.08]"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3.5">
      <span className="grid size-7 place-items-center rounded-md bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25">
        <LayoutDashboard className="size-3.5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold tracking-tight text-zinc-100">Web Auditor</p>
      </div>
    </div>
  );

  const footer = (
    <div className="mt-auto shrink-0 border-t border-white/[0.06] p-3 pb-6">
      <div className="flex items-center justify-between px-1 text-[11px]">
        <span className="text-zinc-500">Audit terakhir</span>
        <span className="tabular-nums text-zinc-400">{lastAudit ?? "belum ada"}</span>
      </div>
      <button
        type="button"
        onClick={() => void handleQuickScanAll()}
        disabled={scanningAll || syncing}
        className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/[0.08] px-2 py-1.5 text-[12px] font-medium text-emerald-300 transition hover:bg-emerald-500/[0.14] disabled:opacity-40"
      >
        {scanningAll || syncing ? <LoaderCircle className="size-3.5 animate-spin" /> : <Zap className="size-3.5" />}
        {syncing ? "Menyinkronkan…" : "Quick Scan All"}
      </button>
      <button
        type="button"
        onClick={() => void logout()}
        className="mt-2 inline-flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12px] text-zinc-400 transition hover:bg-white/[0.04] hover:text-zinc-100"
      >
        <LogOut className="size-3.5" />
        Logout
      </button>
      <p className="mt-1 flex items-center justify-between px-1 text-[11px] text-zinc-600">
        <span>Web Auditor v1.1</span>
        <span className="inline-flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          lokal
        </span>
      </p>
    </div>
  );

  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col justify-between overflow-y-auto border-r border-white/[0.06] bg-[#09090b] lg:flex">
        {brand}
        {nav}
        {footer}
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <aside className="absolute inset-y-0 left-0 flex w-60 flex-col border-r border-white/[0.06] bg-[#09090b] shadow-2xl">
            <div className="flex items-center justify-between pr-2">
              {brand}
              <button
                onClick={onClose}
                aria-label="Tutup menu"
                className="rounded-md border border-white/[0.08] p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-200"
              >
                <X className="size-3.5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}
    </>
  );
}
