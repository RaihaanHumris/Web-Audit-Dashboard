import { updateIssueStatus } from "@/lib/store";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  let body: { status?: unknown; ignoreReason?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "JSON tidak valid" }, { status: 400 }); }
  if (body.status !== "open" && body.status !== "ignored") return Response.json({ error: "Status harus open atau ignored" }, { status: 400 });
  const reason = typeof body.ignoreReason === "string" ? body.ignoreReason.trim().slice(0, 300) : "";
  if (body.status === "ignored" && !reason) return Response.json({ error: "Alasan pengabaian wajib diisi" }, { status: 400 });
  const result = await updateIssueStatus(id, body.status, body.status === "ignored" ? reason : null);
  if (!result) return Response.json({ error: "Temuan tidak ditemukan" }, { status: 404 });
  return Response.json({ ok: true, projectId: result.project.id, healthScore: result.project.healthScore, issue: result.issue });
}
