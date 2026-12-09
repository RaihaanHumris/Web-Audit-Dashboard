import { addProject, listProjects, removeProject } from "@/lib/store";
import { parseTarget } from "@/lib/target";

export async function GET() {
  return Response.json(await listProjects());
}

export async function POST(request: Request) {
  let name: string;
  let url: string;
  try {
    const body = (await request.json()) as { name?: unknown; url?: unknown };
    if (typeof body?.name !== "string" || !body.name.trim()) {
      throw new Error("Field 'name' wajib diisi");
    }
    if (typeof body.url !== "string" || !body.url.trim()) {
      throw new Error("Field 'url' wajib diisi");
    }
    name = body.name.trim().slice(0, 80);
    url = parseTarget(body.url.trim()).href;
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Request tidak valid" },
      { status: 400 },
    );
  }

  const existing = await listProjects();
  if (existing.some((p) => p.url === url)) {
    return Response.json({ error: "URL sudah terdaftar" }, { status: 409 });
  }

  return Response.json(await addProject(name, url), { status: 201 });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: "Query 'id' wajib diisi" }, { status: 400 });
  const removed = await removeProject(id);
  if (!removed) return Response.json({ error: "Proyek tidak ditemukan" }, { status: 404 });
  return Response.json({ ok: true });
}
