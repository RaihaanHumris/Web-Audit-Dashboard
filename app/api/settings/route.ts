import { getSettings, saveSettings } from "@/lib/store";

export async function GET() {
  return Response.json(await getSettings());
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<Record<"intervalMinutes" | "responseThresholdMs" | "webhookUrl", unknown>>;
    const patch: { intervalMinutes?: number; responseThresholdMs?: number; webhookUrl?: string } = {};

    if (body.intervalMinutes !== undefined) {
      const value = Number(body.intervalMinutes);
      if (!Number.isInteger(value) || value < 0 || value > 1440) {
        throw new Error("Interval harus 0-1440 menit (0 = mati)");
      }
      patch.intervalMinutes = value;
    }
    if (body.responseThresholdMs !== undefined) {
      const value = Number(body.responseThresholdMs);
      if (!Number.isFinite(value) || value < 100 || value > 30_000) {
        throw new Error("Ambang response harus 100-30000 ms");
      }
      patch.responseThresholdMs = Math.round(value);
    }
    if (body.webhookUrl !== undefined) {
      const raw = String(body.webhookUrl).trim();
      if (raw && !/^https?:\/\//i.test(raw)) {
        throw new Error("Webhook harus URL http/https");
      }
      patch.webhookUrl = raw.slice(0, 500);
    }

    return Response.json(await saveSettings(patch));
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Request tidak valid" },
      { status: 400 },
    );
  }
}
