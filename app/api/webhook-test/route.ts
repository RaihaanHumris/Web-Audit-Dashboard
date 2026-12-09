import { parseTarget } from "@/lib/target";

const TIMEOUT_MS = 8000;

export async function POST(request: Request) {
  let target: URL;
  let message: string;
  try {
    const body = (await request.json()) as { url?: unknown; message?: unknown };
    if (typeof body?.url !== "string" || !body.url.trim()) {
      throw new Error("Field 'url' wajib diisi");
    }
    target = parseTarget(body.url.trim());
    message =
      typeof body.message === "string" && body.message.trim()
        ? body.message.trim().slice(0, 500)
        : "Web Auditor: tes notifikasi berhasil dikirim.";
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Request tidak valid" },
      { status: 400 },
    );
  }

  const startedAt = Date.now();
  try {
    // Discord membaca "content", Telegram membaca "text" — kirim keduanya.
    const res = await fetch(target, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ content: message, text: message }),
    });
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    return Response.json({
      ok: res.ok,
      status: res.status,
      responseTime: Date.now() - startedAt,
      detail,
    });
  } catch (error) {
    return Response.json({
      ok: false,
      status: 0,
      responseTime: Date.now() - startedAt,
      detail: error instanceof Error ? error.message : "Webhook gagal dikirim",
    });
  }
}
