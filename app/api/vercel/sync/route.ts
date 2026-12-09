import { NextResponse } from "next/server";
import { syncVercelProject } from "@/lib/store";
import { parseTarget } from "@/lib/target";
import type { Project, VercelSyncResult } from "@/lib/types";

const IGNORED_PROJECTS = ["web-auditor", "web-audit-dashboard"];

type VercelProject = {
  id: string;
  name: string;
  framework?: string | null;
  targets?: {
    production?: {
      alias?: string[];
    };
  };
};

type VercelDomain = {
  name: string;
  verified?: boolean;
  redirect?: string | null;
};

async function fetchProjectDomains(projectId: string, token: string): Promise<VercelDomain[]> {
  try {
    const res = await fetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/domains`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { domains?: VercelDomain[] };
    return Array.isArray(data.domains) ? data.domains : [];
  } catch {
    return [];
  }
}

function pickProductionDomain(project: VercelProject, domains: VercelDomain[]): string | null {
  const customActive =
    domains.find((d) => !d.name.endsWith(".vercel.app") && d.verified === true && !d.redirect) ??
    domains.find((d) => !d.name.endsWith(".vercel.app") && d.verified === true);
  if (customActive?.name) return customActive.name;

  const aliases = project.targets?.production?.alias ?? [];

  const vercelDomain =
    domains.find((d) => d.name.endsWith(".vercel.app") && d.verified !== false)?.name ??
    aliases.find((a) => a.endsWith(".vercel.app")) ??
    null;

  return vercelDomain ?? null;
}

export async function GET() {
  const configured = Boolean(process.env.VERCEL_TOKEN?.trim());
  return NextResponse.json({ configured });
}

export async function POST() {
  const token = process.env.VERCEL_TOKEN?.trim();
  if (!token) {
    return NextResponse.json({ error: "VERCEL_TOKEN belum diatur di .env.local" }, { status: 400 });
  }

  try {
    const res = await fetch("https://api.vercel.com/v9/projects?limit=100", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      const message = errBody?.error?.message || `Vercel API membalas status ${res.status}`;
      return NextResponse.json({ error: message }, { status: res.status >= 400 ? res.status : 502 });
    }

    const payload = (await res.json()) as { projects?: VercelProject[] };
    const vercelProjects = Array.isArray(payload.projects) ? payload.projects : [];

    let syncedCount = 0;
    let skippedCount = 0;
    const newProjects: Project[] = [];

    for (const project of vercelProjects) {
      const projectName = (project.name ?? "").trim();
      if (!projectName || IGNORED_PROJECTS.some((name) => projectName.toLowerCase().includes(name))) {
        continue;
      }

      const domains = await fetchProjectDomains(project.id, token);
      const primaryDomain = pickProductionDomain(project, domains);
      if (!primaryDomain) {
        skippedCount += 1;
        continue;
      }

      let normalizedUrl: string;
      try {
        const withScheme = /^https?:\/\//i.test(primaryDomain) ? primaryDomain : `https://${primaryDomain}`;
        normalizedUrl = parseTarget(withScheme).href;
      } catch {
        skippedCount += 1;
        continue;
      }

      const stack = project.framework || "Next.js";
      const result = await syncVercelProject({ name: projectName, url: normalizedUrl, stack });
      if (result.created) {
        syncedCount += 1;
        newProjects.push(result.project);
      } else {
        skippedCount += 1;
      }
    }

    const response: VercelSyncResult = {
      syncedCount,
      skippedCount,
      totalVercelProjects: vercelProjects.length,
      newProjects,
    };

    return NextResponse.json(response);
  } catch (error) {
    return NextResponse.json(
      {
        error: `Sinkronisasi Vercel gagal: ${error instanceof Error ? error.message : "kesalahan tidak diketahui"}`,
      },
      { status: 500 },
    );
  }
}
