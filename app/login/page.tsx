"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { readJson } from "@/lib/http";
import { LoaderCircle, LockKeyhole, LogIn } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      await readJson<{ ok: boolean }>(res);
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi."
          : err instanceof Error
            ? err.message
            : "Login gagal. Silakan coba lagi.",
      );
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#09090b] px-4 text-zinc-100">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="grid size-8 place-items-center rounded-md bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25">
            <LockKeyhole className="size-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight">Web Auditor</span>
        </div>

        <form
          onSubmit={submit}
          className="rounded-lg border border-white/[0.08] bg-zinc-900/40 p-6 shadow-sm shadow-black/40"
        >
          <h1 className="text-base font-semibold tracking-tight text-zinc-100">Masuk ke dashboard</h1>
          <p className="mt-1 text-[13px] text-zinc-500">Akses terbatas untuk administrator.</p>

          <div className="mt-5 flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
                placeholder="admin@contoh.com"
                className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500/50"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                placeholder="••••••••"
                className="rounded-md border border-white/[0.08] bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 outline-none transition placeholder:text-zinc-600 focus:border-emerald-500/50"
              />
            </label>
          </div>

          {error && (
            <p className="mt-3 rounded-md border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-[13px] text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? <LoaderCircle className="size-4 animate-spin" /> : <LogIn className="size-4" />}
            Masuk
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] text-zinc-600">
          Sesi berlaku 7 hari · cookie httpOnly
        </p>
      </div>
    </main>
  );
}
