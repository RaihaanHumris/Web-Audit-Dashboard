"use client";

import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import { Toast } from "@/lib/swal";

type CommandInfo = {
  category: string;
  command: string;
  example?: string;
  description: string;
};

const QUICK_START = [
  { label: "1. Hubungkan package CLI secara global (jalankan dari folder proyek)", command: "npm link" },
  { label: "2. Simpan alamat server dan API key", command: "cek config --url https://dev.raihaanhumris.my.id --key <CLI_API_KEY>" },
];

const COMMANDS: CommandInfo[] = [
  { category: "Proyek & Temuan", command: "list project", description: "Menampilkan tabel seluruh proyek dengan status, latency, skor kesehatan, dan total issues. Alias plural tersedia sebagai `list projects`." },
  { category: "Proyek & Temuan", command: "list bug [nama]", description: "Menampilkan temuan, tingkat keparahan, dan solusi. Tanpa nama, hasil mencakup semua proyek." },
  { category: "Proyek & Temuan", command: "cek project", description: "Menampilkan tabel ringkasan seluruh proyek." },
  { category: "Proyek & Temuan", command: "cek project <nama>", description: "Mencari berdasarkan nama atau URL, lalu menampilkan status, skor, latency, serta semua temuan dan solusinya." },
  { category: "Audit", command: "scan project <nama>", description: "Menjalankan audit real-time pada proyek yang cocok dengan nama atau URL; hasil skor dan solusi tampil di terminal." },
  { category: "Audit", command: "scan project semua", description: "Menjalankan audit seluruh proyek secara berurutan dan menampilkan skor serta temuannya." },
  { category: "Audit", command: "cek tech <nama-proyek>", example: "cek tech kino-cam", description: "Mendeteksi framework, hosting/CDN, analytics, payment gateway, dan SDK pihak ketiga yang aktif berjalan pada website, sekaligus mengecek kebocoran header X-Powered-By." },
  { category: "Integrasi & Konfigurasi", command: "sync project", description: "Memanggil sinkronisasi Vercel pada server online dan melaporkan jumlah proyek baru. Alias: `sync vercel`." },
  { category: "Integrasi & Konfigurasi", command: "cek config --url <url> --key <key>", description: "Menyimpan URL server dan CLI_API_KEY di `~/.web-auditor-cli.json`. Key yang sama harus disetel sebagai CLI_API_KEY di environment Vercel." },
];

function TerminalCommand({ command, label, onCopy, copied }: { command: string; label?: string; onCopy: (command: string) => void; copied: boolean }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-black/30 px-3 py-2">
      <code className="min-w-0 break-all font-mono text-xs text-emerald-300">{command}</code>
      <button
        type="button"
        onClick={() => onCopy(command)}
        aria-label={`Salin ${label ?? command}`}
        className="inline-flex shrink-0 items-center gap-1 rounded border border-white/[0.08] px-2 py-1 text-[10px] text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-200"
      >
        {copied ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
        {copied ? "Tersalin" : "Copy"}
      </button>
    </div>
  );
}

export default function CliDocs() {
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null);

  async function copyCommand(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedCommand(command);
      window.setTimeout(() => setCopiedCommand((current) => current === command ? null : current), 1800);
      void Toast.fire({ icon: "success", title: "Perintah berhasil disalin" });
    } catch {
      void Toast.fire({ icon: "error", title: "Gagal menyalin perintah" });
    }
  }

  const categories = [...new Set(COMMANDS.map((item) => item.category))];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header>
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400"><Terminal className="size-4" /></span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Dokumentasi CLI</h1>
            <p className="text-xs text-zinc-500">Kelola dan audit proyek Web Auditor langsung dari CMD atau PowerShell.</p>
          </div>
        </div>
      </header>

      <section className="rounded-lg border border-white/[0.08] bg-zinc-900/40 p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-zinc-100">1. Quick Start</h2>
          <p className="mt-1 text-xs text-zinc-500">Pasang command global dari folder proyek, lalu hubungkan ke server online.</p>
        </div>
        <div className="flex flex-col gap-3">
          {QUICK_START.map(({ label, command }) => (
            <div key={command} className="grid gap-2 sm:grid-cols-[minmax(230px,0.8fr)_1.2fr] sm:items-center">
              <p className="text-xs text-zinc-400">{label}</p>
              <TerminalCommand command={command} label={label} onCopy={copyCommand} copied={copiedCommand === command} />
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-zinc-600">Pastikan <code className="font-mono text-zinc-400">CLI_API_KEY</code> dengan nilai yang sama telah ditambahkan ke environment Variables deployment Vercel.</p>
      </section>

      <section className="rounded-lg border border-white/[0.08] bg-zinc-900/40 p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-zinc-100">2. Command Reference</h2>
          <p className="mt-1 text-xs text-zinc-500">Perintah mengikuti subcommand yang terdaftar di package CLI saat ini.</p>
        </div>
        <div className="hidden grid-cols-[minmax(260px,0.9fr)_1.1fr] gap-4 border-b border-white/[0.08] px-3 pb-2 text-[10px] font-medium uppercase tracking-wide text-zinc-500 md:grid">
          <span>Perintah + Contoh Penggunaan</span><span>Fungsi &amp; Output</span>
        </div>
        {categories.map((category) => (
          <div key={category}>
            <h3 className="border-b border-white/[0.06] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">{category}</h3>
            {COMMANDS.filter((item) => item.category === category).map((item) => (
              <div key={item.command} className="grid gap-2 border-b border-white/[0.05] px-3 py-3 last:border-b-0 md:grid-cols-[minmax(260px,0.9fr)_1.1fr] md:items-center md:gap-4">
                <div className="flex min-w-0 flex-col gap-1.5">
                  {item.example && <p className="text-[10px] text-zinc-500">Sintaks: <code className="font-mono text-zinc-300">{item.command}</code></p>}
                  <TerminalCommand command={item.example ?? item.command} onCopy={copyCommand} copied={copiedCommand === (item.example ?? item.command)} />
                </div>
                <p className="text-xs leading-relaxed text-zinc-400">{item.description}</p>
              </div>
            ))}
          </div>
        ))}
      </section>

      <section className="rounded-lg border border-white/[0.08] bg-zinc-900/40 p-4 sm:p-5">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-zinc-100">3. Contoh Output Terminal</h2>
          <p className="mt-1 text-xs text-zinc-500">Simulasi hasil dari perintah <code className="font-mono text-zinc-300">list project</code>.</p>
        </div>
        <div className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#080809] p-4 font-mono text-[10px] leading-5 text-zinc-300 sm:text-[11px]">
          <p className="mb-2 text-zinc-500">C:\\web-auditor&gt; list project</p>
          <pre className="min-w-[720px]">{`+-----+--------------------------+------------------------------------+------------+------------+--------------+--------------+
 No  | Nama                     | URL                                | Status     | Latency    | Health Score | Total Issues |
+-----+--------------------------+------------------------------------+------------+------------+--------------+--------------+
 1   | Raihaan Portfolio        | raihaanhumris.my.id                | ONLINE     | 218 ms     | 96/100       | 2            |
 2   | Client Store             | store.example.com                  | ONLINE     | 482 ms     | 78/100       | 5            |
+-----+--------------------------+------------------------------------+------------+------------+--------------+--------------+`}</pre>
        </div>
      </section>
    </div>
  );
}
