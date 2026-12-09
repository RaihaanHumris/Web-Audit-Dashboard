import { addLog, listLogs, removeLog } from "@/lib/store";
import type { LogKind } from "@/lib/types";

const KINDS: LogKind[] = ["deploy", "bug", "todo"];

export async function GET() {
  return Response.json(await listLogs());
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { projectId?: unknown; kind?: unknown; message?: unknown };
    if (typeof body.projectId !== "string" || !body.projectId) {
      throw new Error("Field 'projectId' wajib diisi");
    }
    if (typeof body.kind !== "string" || !KINDS.includes(body.kind as LogKind)) {
      throw new Error("Field 'kind' harus deploy, bug, atau todo");
    }
    if (typeof body.message !== "string" || !body.message.trim()) {
      throw new Error("Field 'message' wajib diisi");
    }
    if (body.message.trim().length > 500) {
      throw new Error("Pesan maksimal 500 karakter");
    }
    const entry = await addLog({
      projectId: body.projectId,
      kind: body.kind as LogKind,
      message: body.message.trim(),
    });
    return Response.json(entry, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Request tidak valid" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return Response.json({ error: "Query 'id' wajib diisi" }, { status: 400 });
  }
  const removed = await removeLog(id);
  if (!removed) {
    return Response.json({ error: "Log tidak ditemukan" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
