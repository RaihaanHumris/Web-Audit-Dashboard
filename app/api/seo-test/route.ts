import { analyzeSeo } from "@/lib/seo";
import { parseTarget } from "@/lib/target";

const TIMEOUT_MS = 12_000;
const UA = "Mozilla/5.0 (compatible; WebAuditor/0.1)";

// ponytail: cukup status, body tidak dibaca. Streaming berbatas kalau nanti perlu isi file.
async function statusOf(url: URL, ms = 6000): Promise<number | null> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(ms),
      headers: { "user-agent": UA, accept: "*/*" },
    });
    return res.status;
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

  const html = (await response.text().catch(() => "")).slice(0, 300_000);
  const origin = new URL(response.url || target.href);
  const [robotsTxt, sitemapXml] = await Promise.all([
    statusOf(new URL("/robots.txt", origin)),
    statusOf(new URL("/sitemap.xml", origin)),
  ]);

  const report = analyzeSeo(html, origin, { robotsTxt, sitemapXml });
  return Response.json({ ...report, status: response.status, responseTime });
}
