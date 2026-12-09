"use client";

import { Bug, LayoutDashboard, ListChecks, Search, ShieldAlert, X, type LucideIcon } from "lucide-react";
import type { View } from "@/lib/types";

const MENU: { key: View; label: string; icon: LucideIcon }[] = [
  { key: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { key: "projects", label: "Daftar Proyek & Audit", icon: ListChecks },
  { key: "debugger", label: "Live Debugger & Tester", icon: Bug },
  { key: "seo", label: "SEO & Meta Analyzer", icon: Search },
  { key: "reports", label: "Laporan Celah Keamanan", icon: ShieldAlert },
];

type Props = {
  view: View;
  onChange: (view: View) => void;
  open: boolean;
  onClose: () => void;
  projectCount: number;
};

export default function Sidebar({ view, onChange, open, onClose, projectCount }: Props) {
  const nav = (
    <nav className="flex flex-col gap-0.5 p-2">
      {MENU.map(({ key, label, icon: Icon }) => {
        const active = view === key;
        return (
          <button
            key={key}
            onClick={() => {
              onChange(key);
              onClose();
            }}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition ${
              active
                ? "bg-white/[0.06] font-medium text-zinc-50"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
            }`}
          >
            <Icon className={`size-4 shrink-0 ${active ? "text-emerald-400" : "text-zinc-500"}`} />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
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
    <div className="mt-auto border-t border-white/[0.06] p-3">
      <div className="flex items-center justify-between px-1 text-[11px]">
        <span className="text-zinc-500">Proyek tersimpan</span>
        <span className="font-medium tabular-nums text-zinc-300">{projectCount}</span>
      </div>
      <p className="mt-2 flex items-center justify-between px-1 text-[11px] text-zinc-600">
        <span>Web Auditor v1.0</span>
        <span className="inline-flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          lokal
        </span>
      </p>
    </div>
  );

  return (
    <>
      <aside className="hidden w-60 shrink-0 flex-col border-r border-white/[0.06] bg-[#09090b] lg:flex">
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
