const INDONESIAN_SECOND_LEVEL_TLDS = new Set([
  "my.id",
  "co.id",
  "web.id",
  "ac.id",
  "sch.id",
]);

export function getRootDomain(urlOrHost: string): string {
  const input = urlOrHost.trim();
  if (!input) throw new Error("URL atau hostname wajib diisi");

  let hostname: string;
  try {
    hostname = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`).hostname;
  } catch {
    throw new Error("URL atau hostname tidak valid");
  }

  hostname = hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  const labels = hostname.split(".").filter(Boolean);
  if (labels.length < 2 || labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) {
    throw new Error("Hostname harus berupa domain publik yang valid");
  }

  const suffix2 = labels.slice(-2).join(".");
  const count = INDONESIAN_SECOND_LEVEL_TLDS.has(suffix2) ? 3 : 2;
  if (labels.length < count) throw new Error("Root domain tidak valid");
  return labels.slice(-count).join(".");
}

export function isPlatformSubdomain(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  return [".vercel.app", ".netlify.app", ".pages.dev"].some((suffix) => host.endsWith(suffix));
}
