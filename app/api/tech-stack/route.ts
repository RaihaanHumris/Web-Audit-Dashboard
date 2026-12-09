import { NextResponse } from "next/server";
import { detectExposedHeaders, detectTechStack, type TechStackReport } from "@/lib/techDetector";
import { parseTarget } from "@/lib/target";

const UA = "Mozilla/5.0 (compatible; WebAuditor/0.1)";

export async function POST(request: Request) {
  let target: URL;
  try {
    const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
    if (typeof body?.url !== "string" || !body.url.trim()) {
      return NextResponse.json({ error: "Field 'url' wajib diisi" }, { status: 400 });
    }
    target = parseTarget(body.url.trim());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "URL tidak valid" }, { status: 400 });
  }

  try {
    const response = await fetch(target, {
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { "user-agent": UA, accept: "text/html,*/*" },
      cache: "no-store",
    });
    const contentType = response.headers.get("content-type") ?? "";
    const html = contentType.includes("text/html") ? (await response.text()).slice(0, 1_000_000) : "";
    const result: TechStackReport = {
      url: response.url || target.href,
      status: response.status,
      technologies: detectTechStack(html, response.headers),
      exposedHeaders: detectExposedHeaders(response.headers),
      poweredByHidden: !response.headers.get("x-powered-by"),
    };
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: `Tech scan gagal: ${error instanceof Error ? error.message : "koneksi gagal"}` },
      { status: 502 },
    );
  }
}
