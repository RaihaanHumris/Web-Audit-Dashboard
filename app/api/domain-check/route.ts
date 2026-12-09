import { NextResponse } from "next/server";
import { getRootDomain, isPlatformSubdomain } from "@/lib/domainUtils";

type RdapEvent = { eventAction?: string; eventDate?: string };
type RdapEntity = {
  roles?: string[];
  handle?: string;
  vcardArray?: [string, Array<[string, Record<string, unknown>, string, unknown]>];
  entities?: RdapEntity[];
};
type RdapPayload = { events?: RdapEvent[]; entities?: RdapEntity[] };

function registrarName(entities: RdapEntity[] = []): string | null {
  for (const entity of entities) {
    if (entity.roles?.includes("registrar")) {
      const properties = entity.vcardArray?.[1] ?? [];
      const name = properties.find(([key]) => key === "fn")?.[3];
      const org = properties.find(([key]) => key === "org")?.[3];
      const value = Array.isArray(name) ? name.join(" ") : name;
      const orgValue = Array.isArray(org) ? org.join(" ") : org;
      if (typeof value === "string" && value.trim()) return value.trim();
      if (typeof orgValue === "string" && orgValue.trim()) return orgValue.trim();
      if (entity.handle) return entity.handle;
    }
    const nested = registrarName(entity.entities);
    if (nested) return nested;
  }
  return null;
}

function daysUntil(dateValue: string | null): number | null {
  if (!dateValue) return null;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / 86_400_000);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
    if (typeof body?.url !== "string" || !body.url.trim()) {
      return NextResponse.json({ error: "Field 'url' wajib diisi" }, { status: 400 });
    }

    let hostname: string;
    let rootDomain: string;
    try {
      hostname = new URL(/^https?:\/\//i.test(body.url) ? body.url : `https://${body.url}`).hostname
        .toLowerCase()
        .replace(/^www\./, "");
      rootDomain = getRootDomain(hostname);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Domain tidak valid" },
        { status: 400 },
      );
    }

    if (isPlatformSubdomain(hostname)) {
      return NextResponse.json({
        isSubdomainPlatform: true,
        domain: hostname,
        status: "Managed by Platform",
        daysRemaining: null,
        expiresAt: null,
        registeredAt: null,
        registrar: null,
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const endpoints = rootDomain.endsWith(".id")
        ? [`https://rdap.pandi.id/rdap/domain/${encodeURIComponent(rootDomain)}`, `https://rdap.org/domain/${encodeURIComponent(rootDomain)}`]
        : [`https://rdap.org/domain/${encodeURIComponent(rootDomain)}`];

      let payload: RdapPayload | null = null;
      let notFound = false;
      for (const endpoint of endpoints) {
        try {
          const response = await fetch(endpoint, {
            redirect: "follow",
            signal: controller.signal,
            headers: { Accept: "application/rdap+json, application/json" },
            cache: "no-store",
          });
          if (response.status === 404) {
            notFound = true;
            continue;
          }
          if (!response.ok) continue;
          payload = (await response.json()) as RdapPayload;
          break;
        } catch {
          if (controller.signal.aborted) throw new Error("Query RDAP melebihi batas waktu 8 detik");
        }
      }

      if (!payload) {
        return NextResponse.json({
          isSubdomainPlatform: false,
          domain: rootDomain,
          status: notFound ? "Not Found" : "Unavailable",
          daysRemaining: null,
          expiresAt: null,
          registeredAt: null,
          registrar: null,
          error: notFound ? undefined : "Data RDAP tidak dapat diakses saat ini",
        });
      }

      const events = Array.isArray(payload.events) ? payload.events : [];
      const expiration = events.find((event) => event.eventAction?.toLowerCase() === "expiration")?.eventDate ?? null;
      const registration = events.find((event) => event.eventAction?.toLowerCase() === "registration")?.eventDate ?? null;
      return NextResponse.json({
        isSubdomainPlatform: false,
        domain: rootDomain,
        status: "Registered",
        daysRemaining: daysUntil(expiration),
        expiresAt: expiration,
        registeredAt: registration,
        registrar: registrarName(payload.entities),
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return NextResponse.json({
      isSubdomainPlatform: false,
      domain: null,
      status: "Unavailable",
      daysRemaining: null,
      expiresAt: null,
      registeredAt: null,
      registrar: null,
      error: error instanceof Error ? error.message : "Pemeriksaan domain gagal",
    });
  }
}
