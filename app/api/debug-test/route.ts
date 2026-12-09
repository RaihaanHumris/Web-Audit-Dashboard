import { parseTarget } from "@/lib/target";

const TIMEOUT_MS = 12_000;
const UA = "Mozilla/5.0 (compatible; WebAuditor/0.1)";
const METHODS = ["GET", "POST"] as const;

type Method = (typeof METHODS)[number];

export async function POST(request: Request) {
  let target: URL;
  let method: Method;
  let path: string;
  try {
    const body = (await request.json()) as { url?: unknown; path?: unknown; method?: unknown };
    if (typeof body?.url !== "string" || !body.url.trim()) {
      throw new Error("Field 'url' wajib diisi");
    }
    const base = parseTarget(body.url.trim());

    path = typeof body.path === "string" && body.path.trim() ? body.path.trim() : "/";
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(path)) {
      throw new Error("Field 'path' harus relatif, contoh /login");
    }
    // new URL("//host/x", origin) bisa berpindah origin — tolak sebelum request.
    target = new URL(path, base.origin);
    if (target.origin !== base.origin) {
      throw new Error("Path keluar dari domain proyek");
    }

    const rawMethod = typeof body.method === "string" ? body.method.toUpperCase() : "GET";
    if (!METHODS.includes(rawMethod as Method)) {
      throw new Error("Method hanya GET atau POST");
    }
    method = rawMethod as Method;
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Request tidak valid" },
      { status: 400 },
    );
  }

  const startedAt = Date.now();
  try {
    const response = await fetch(target, {
      method,
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": UA, accept: "text/html,application/json,*/*" },
    });
    const responseTime = Date.now() - startedAt;
    const type = response.headers.get("content-type") ?? "";
    const textual = /text\/|json|xml|javascript/i.test(type);
    // ponytail: body dibaca penuh lalu dipotong; cukup untuk debug manual.
    // Streaming berbatas kalau nanti dipakai memantau body besar.
    const body = textual ? (await response.text().catch(() => "")).slice(0, 4000) : "";

    return Response.json({
      url: target.href,
      method,
      status: response.status,
      statusText: response.statusText,
      responseTime,
      headers: Object.fromEntries(response.headers.entries()),
      body,
      bodyTruncated: textual && body.length === 4000,
    });
  } catch (error) {
    return Response.json({
      url: target.href,
      method,
      status: 0,
      statusText: "Tidak dapat terhubung",
      responseTime: Date.now() - startedAt,
      headers: {},
      body: "",
      error: error instanceof Error ? error.message : "Request gagal",
    });
  }
}
