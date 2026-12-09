import { analyzeSeo } from "@/lib/seo";
import { scoreOf, updateProject, type Issue, type Project } from "@/lib/store";
import { parseTarget } from "@/lib/target";

const TIMEOUT_MS = 10_000;
const UA = "Mozilla/5.0 (compatible; WebAuditor/0.1)";

async function fetchQuiet(url: URL | string, ms = TIMEOUT_MS) {
  try {
    return await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(ms),
      headers: { "user-agent": UA, accept: "text/html,*/*" },
    });
  } catch {
    return null;
  }
}

async function checkEnvExposed(origin: string): Promise<Issue | null> {
  const res = await fetchQuiet(new URL("/.env", origin), 5000);
  if (!res || !res.ok) return null;
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("text/html")) return null;
  const body = (await res.text().catch(() => "")).slice(0, 4000);
  if (!/^[A-Z_][A-Z0-9_]*\s*=/m.test(body)) return null;
  return {
    type: "env-exposed",
    severity: "high",
    title: "File /.env dapat diakses publik",
    solution:
      "Pindahkan .env ke luar folder public, blokir akses dotfile di web server (nginx: location ~ /\\. { deny all; }), lalu rotasi semua kredensial yang bocor.",
  };
}

const MAX_LINKS = 10;

function internalLinks(html: string, base: URL): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)) {
    if (found.size >= MAX_LINKS) break;
    const href = match[1].trim();
    if (!href || /^(mailto:|tel:|javascript:|data:|#)/i.test(href)) continue;
    try {
      const abs = new URL(href, base);
      if (abs.origin !== base.origin) continue;
      abs.hash = "";
      found.add(abs.href);
    } catch {
      // href tidak valid — lewati
    }
  }
  return [...found];
}

async function checkBrokenLinks(html: string, base: URL): Promise<Issue[]> {
  const links = internalLinks(html, base);
  const results = await Promise.all(
    links.map(async (link) => {
      const res = await fetchQuiet(link, 6000);
      if (!res || (res.status !== 404 && res.status !== 500)) return null;
      return { path: new URL(link).pathname, status: res.status };
    }),
  );

  return results
    .filter((item): item is { path: string; status: number } => item !== null)
    .map(({ path, status }) => ({
      type: "broken-link",
      severity: "medium" as const,
      title: `Tautan rusak: ${path} mengembalikan ${status}`,
      solution:
        status === 404
          ? `Perbaiki atau hapus tautan ${path}. Kalau halaman dipindah, pasang redirect 301 ke URL barunya.`
          : `Route ${path} error 500. Cek log server untuk stack trace, pastikan dependensi dan konfigurasi environment lengkap.`,
    }));
}

export async function POST(request: Request) {
  let target: URL;
  let id: string;
  try {
    const body = (await request.json()) as { id?: unknown; url?: unknown };
    if (typeof body?.id !== "string" || !body.id) throw new Error("Field 'id' wajib diisi");
    if (typeof body?.url !== "string" || !body.url.trim()) {
      throw new Error("Field 'url' wajib diisi");
    }
    id = body.id;
    target = parseTarget(body.url.trim());
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Request tidak valid" },
      { status: 400 },
    );
  }

  const startedAt = Date.now();
  const response = await fetchQuiet(target);
  const responseTime = Date.now() - startedAt;
  const isOnline = response !== null;
  const issues: Issue[] = [];

  if (!isOnline) {
    issues.push({
      type: "offline",
      severity: "high",
      title: "Situs tidak dapat diakses",
      solution:
        "Pastikan domain aktif, DNS mengarah ke server yang benar, dan sertifikat TLS masih valid serta belum kedaluwarsa.",
    });
  }

  if (target.protocol !== "https:") {
    issues.push({
      type: "https",
      severity: "high",
      title: "Tidak menggunakan HTTPS",
      solution:
        "Pasang sertifikat TLS (Let's Encrypt gratis), alihkan semua trafik HTTP ke HTTPS dengan redirect 301, lalu aktifkan HSTS.",
    });
  }

  if (response) {
    const poweredBy = response.headers.get("x-powered-by");
    if (poweredBy) {
      issues.push({
        type: "header",
        severity: "low",
        title: `Header X-Powered-By terekspos (${poweredBy})`,
        solution:
          "Sembunyikan fingerprint framework. Untuk Next.js, tambahkan `poweredByHeader: false` di next.config.ts; untuk Express gunakan `app.disable('x-powered-by')`. Setelah deploy, pastikan respons tidak lagi mengirim header X-Powered-By.",
      });
    }

    if (target.protocol === "https:" && !response.headers.get("strict-transport-security")) {
      issues.push({
        type: "header",
        severity: "medium",
        title: "Header Strict-Transport-Security tidak ada",
        solution:
          "Tambahkan 'Strict-Transport-Security: max-age=31536000; includeSubDomains' pada response HTTPS agar browser selalu memakai koneksi aman.",
      });
    }
    if (!response.headers.get("x-frame-options")) {
      issues.push({
        type: "header",
        severity: "medium",
        title: "Header X-Frame-Options tidak ada",
        solution:
          "Tambahkan 'X-Frame-Options: DENY' (atau SAMEORIGIN bila iframe internal dibutuhkan) untuk mencegah clickjacking.",
      });
    }
    if (!response.headers.get("content-security-policy")) {
      issues.push({
        type: "header",
        severity: "medium",
        title: "Header Content-Security-Policy tidak ada",
        solution:
          "Tambahkan CSP yang membatasi sumber script, style, dan frame, misalnya \"default-src 'self'; object-src 'none'; frame-ancestors 'self'\". Uji lewat mode report-only sebelum menegakkan.",
      });
    }
    if (!response.headers.get("x-content-type-options")) {
      issues.push({
        type: "header",
        severity: "low",
        title: "Header X-Content-Type-Options tidak ada",
        solution:
          "Tambahkan 'X-Content-Type-Options: nosniff' agar browser tidak menebak MIME type dan menjalankan berkas non-script.",
      });
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/html")) {
      const html = (await response.text().catch(() => "")).slice(0, 200_000);

      // Mesin SEO dipakai ulang supaya temuan audit dan SEO Analyzer tidak berbeda.
      const seo = analyzeSeo(html, target);
      issues.push(
        ...seo.problems.map((problem) => ({
          type: "seo",
          severity: problem.severity,
          title: problem.title,
          solution: problem.solution,
        })),
      );

      issues.push(...(await checkBrokenLinks(html, target)));
    }

    const envIssue = await checkEnvExposed(target.origin);
    if (envIssue) issues.push(envIssue);
  }

  const result = {
    lastChecked: new Date().toISOString(),
    status: response?.status ?? 0,
    isOnline,
    responseTime,
    // situs mati tak bisa dinilai — skor 0, bukan 80 hanya karena satu temuan.
    healthScore: isOnline ? scoreOf(issues) : 0,
    issues,
  };

  const saved = await updateProject(id, result);
  const payload: Project = saved ?? { id, name: "", url: target.href, ...result };
  return Response.json(payload);
}
