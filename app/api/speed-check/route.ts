import { parseTarget } from "@/lib/target";
import type { SpeedReport } from "@/lib/types";

const UA = "Mozilla/5.0 (compatible; WebAuditor/0.1)";
const TIMEOUT_MS = 15_000;
const HEAVY_BYTES = 150_000;
const MAX_IMAGE_PROBES = 5;

function absolute(src: string, base: URL): string | null {
  try {
    const url = new URL(src, base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

async function imageBytes(src: string): Promise<{ src: string; bytes: number } | null> {
  try {
    const res = await fetch(src, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
      headers: { "user-agent": UA },
    });
    const length = Number(res.headers.get("content-length") ?? 0);
    return Number.isFinite(length) && length > 0 ? { src, bytes: length } : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  let target: URL;
  try {
    const body = (await request.json()) as { url?: unknown };
    if (typeof body?.url !== "string" || !body.url.trim()) {
      throw new Error("Field 'url' wajib diisi");
    }
    target = parseTarget(body.url.trim());
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Request tidak valid" },
      { status: 400 },
    );
  }

  const startedAt = Date.now();
  let response: Response;
  try {
    response = await fetch(target, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": UA, accept: "text/html,*/*" },
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Tidak dapat terhubung ke target" },
      { status: 502 },
    );
  }
  const responseTime = Date.now() - startedAt;

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) {
    return Response.json(
      { error: `Target bukan halaman HTML (content-type: ${contentType || "tidak diketahui"})` },
      { status: 400 },
    );
  }

  const html = (await response.text().catch(() => "")).slice(0, 400_000);
  const base = new URL(response.url || target.href);

  const scripts = (html.match(/<script\b[^>]*\bsrc\s*=/gi) ?? []).length;
  const inlineScripts = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? [];
  const inlineScriptBytes = inlineScripts
    .filter((tag) => !/\bsrc\s*=/i.test(tag))
    .reduce((sum, tag) => sum + Buffer.byteLength(tag, "utf8"), 0);
  const stylesheets = (html.match(/<link\b[^>]*rel\s*=\s*["']?stylesheet/gi) ?? []).length;
  const images = (html.match(/<img\b/gi) ?? []).length;

  const srcs = [...html.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)]
    .map((match) => absolute(match[1], base))
    .filter((src): src is string => src !== null)
    .slice(0, MAX_IMAGE_PROBES);

  const probes = await Promise.all(srcs.map(imageBytes));
  const heavyImages = probes
    .filter((item): item is { src: string; bytes: number } => item !== null && item.bytes >= HEAVY_BYTES)
    .sort((a, b) => b.bytes - a.bytes);

  const htmlBytes = Buffer.byteLength(html, "utf8");
  const suggestions: string[] = [];

  if (htmlBytes > 100_000) {
    suggestions.push(
      `HTML ${(htmlBytes / 1024).toFixed(0)} KB — pindahkan markup berulang ke komponen, hapus data JSON inline yang tidak terpakai, dan aktifkan kompresi brotli.`,
    );
  }
  if (scripts > 10) {
    suggestions.push(
      `${scripts} file script eksternal — gabungkan bundel, pakai code-splitting per route, dan muat skrip non-kritis dengan defer atau dynamic import.`,
    );
  }
  if (stylesheets > 5) {
    suggestions.push(
      `${stylesheets} stylesheet — satukan ke satu bundel CSS dan inline CSS kritis di <head> untuk mempercepat first paint.`,
    );
  }
  if (inlineScriptBytes > 30_000) {
    suggestions.push(
      `Script inline ${(inlineScriptBytes / 1024).toFixed(0)} KB — pindahkan ke file .js agar bisa di-cache browser dan diproses paralel.`,
    );
  }
  if (heavyImages.length > 0) {
    suggestions.push(
      `${heavyImages.length} gambar > ${HEAVY_BYTES / 1000} KB — konversi ke WebP/AVIF, set width/height eksplisit, dan pakai loading="lazy" untuk gambar bawah lipatan.`,
    );
  }
  if (images > 20) {
    suggestions.push(
      `${images} elemen <img> — pertimbangkan lazy loading dan srcset agar perangkat mobile tidak mengunduh gambar desktop.`,
    );
  }
  if (responseTime > 1500) {
    suggestions.push(
      `Response ${responseTime} ms — pasang cache CDN untuk halaman statis dan periksa query database yang lambat di server.`,
    );
  }
  if (suggestions.length === 0) {
    suggestions.push("Ukuran halaman dan jumlah aset masih wajar. Pertahankan audit berkala setelah menambah fitur.");
  }

  const report: SpeedReport = {
    url: base.href,
    status: response.status,
    responseTime,
    htmlBytes,
    scripts,
    stylesheets,
    images,
    inlineScriptBytes,
    heavyImages,
    suggestions,
  };

  return Response.json(report);
}
