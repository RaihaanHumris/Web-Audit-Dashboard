"use client";

import { useSyncExternalStore } from "react";
import { CalendarDays, Menu } from "lucide-react";
import type { View } from "@/lib/types";

const TITLES: Record<View, string> = {
  overview: "Dashboard Overview",
  projects: "Daftar Proyek & Audit",
  ssl: "Uptime & SSL Monitor",
  debugger: "Live Debugger & Tester",
  seo: "SEO & Meta Analyzer",
  speed: "Speed & Asset Inspector",
  reports: "Laporan Celah Keamanan",
  logs: "Deployment & Bug Log",
  settings: "Pengaturan & Otomasi",
  "cli-docs": "Dokumentasi CLI",
};

type Props = {
  view: View;
  onMenu: () => void;
};

export default function Topbar({ view, onMenu }: Props) {
  // Tanggal dihitung di klien saja: Cache Components menolak Date() saat prerender.
  const today = useSyncExternalStore(
    () => () => {},
    () =>
      new Date().toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    () => "",
  );

  return (
    <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#09090b]/80 px-4 py-2.5 backdrop-blur sm:px-8">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          onClick={onMenu}
          aria-label="Buka menu"
          className="rounded-md border border-white/[0.08] p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-200 lg:hidden"
        >
          <Menu className="size-3.5" />
        </button>
        <h1 className="truncate text-[13px] font-medium text-zinc-200">{TITLES[view]}</h1>
      </div>

      <div className="flex shrink-0 items-center gap-3 text-[11px] text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          Scanner ready
        </span>
        <span className="hidden items-center gap-1.5 text-zinc-600 sm:inline-flex">
          <CalendarDays className="size-3" />
          {today}
        </span>
      </div>
    </header>
  );
}
