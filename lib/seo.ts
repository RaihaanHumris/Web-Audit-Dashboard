import type { Severity } from "@/lib/types";

export type SeoProblem = {
  id: string;
  severity: Severity;
  title: string;
  solution: string;
};

export type SeoReport = {
  url: string;
  title: { text: string; length: number };
  description: { text: string; length: number };
  canonical: string | null;
  robotsMeta: string | null;
  viewport: string | null;
  og: { title: string | null; description: string | null; image: string | null; url: string | null };
  headings: { h1Count: number; h1: string[]; h2Count: number; h3Count: number };
  images: { total: number; missingAlt: number };
  robotsTxt: number | null;
  sitemapXml: number | null;
  score: number;
  problems: SeoProblem[];
  metaTags: string;
};

export const DEFAULT_VIEWPORT = "width=device-width, initial-scale=1";

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  "#39": "'",
  "#x27": "'",
  "#x2F": "/",
};

export function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&([a-z#0-9]+);/gi, (match, name: string) => ENTITIES[name.toLowerCase()] ?? match);
}

const textOf = (html: string) =>
  decodeEntities(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

// Atribut bisa tanpa tanda kutip (contoh: <meta name=viewport content=width=device-width>).
function attrOf(tag: string, name: string): string | null {
  // String biasa, bukan template literal: `\s` dan `\b` di template literal dianggap escape JS.
  const match = new RegExp(name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i").exec(tag);
  if (!match) return null;
  return decodeEntities(match[1] ?? match[2] ?? match[3] ?? "").trim();
}

const tagsOf = (html: string, tag: string) => html.match(new RegExp("<" + tag + "\\b[^>]*>", "gi")) ?? [];

function metaTag(html: string, key: "name" | "property", value: string) {
  for (const tag of tagsOf(html, "meta")) {
    if ((attrOf(tag, key) ?? "").toLowerCase() !== value) continue;
    const content = attrOf(tag, "content");
    if (content) return content;
  }
  return null;
}

const count = (html: string, tag: string) => (html.match(new RegExp("<" + tag + "\\b", "gi")) ?? []).length;

function headings(html: string, tag: string): string[] {
  const out: string[] = [];
  const re = new RegExp("<" + tag + "\\b[^>]*>([\\s\\S]*?)</" + tag + ">", "gi");
  for (const match of html.matchAll(re)) {
    const text = textOf(match[1]);
    if (text) out.push(text);
  }
  return out;
}

/** Ringkas atribut satu baris agar generator meta tag tidak menghasilkan tag rusak. */
const clean = (value: string, fallback: string) =>
  (value || fallback).replace(/"/g, "&quot;").replace(/\s+/g, " ").trim();

export function analyzeSeo(
  html: string,
  base: URL,
  assets: { robotsTxt?: number | null; sitemapXml?: number | null } = {},
): SeoReport {
  const robotsTxt = assets.robotsTxt ?? null;
  const sitemapXml = assets.sitemapXml ?? null;

  const title = textOf(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");
  const description = metaTag(html, "name", "description") ?? "";
  const canonicalTag = tagsOf(html, "link").find((tag) => (attrOf(tag, "rel") ?? "").toLowerCase() === "canonical");
  const canonical = canonicalTag ? attrOf(canonicalTag, "href") : null;
  const robotsMeta = metaTag(html, "name", "robots");
  const viewport = metaTag(html, "name", "viewport");
  const og = {
    title: metaTag(html, "property", "og:title"),
    description: metaTag(html, "property", "og:description"),
    image: metaTag(html, "property", "og:image"),
    url: metaTag(html, "property", "og:url"),
  };

  const h1 = headings(html, "h1");
  const imgTags = html.match(/<img\b[^>]*>/gi) ?? [];
  const missingAlt = imgTags.filter((tag) => !/\balt\s*=\s*["'][^"']*["']/i.test(tag)).length;

  const problems: SeoProblem[] = [];
  const add = (p: SeoProblem) => problems.push(p);

  if (!title) {
    add({
      id: "title-missing",
      severity: "high",
      title: "Meta title tidak ada",
      solution:
        "Tambahkan <title> unik 50-60 karakter per halaman yang memuat kata kunci utama dan nama brand.",
    });
  } else if (title.length > 60) {
    add({
      id: "title-long",
      severity: "low",
      title: `Meta title terlalu panjang (${title.length} karakter)`,
      solution: "Ringkas title maksimal 60 karakter agar tidak terpotong di hasil pencarian Google.",
    });
  } else if (title.length < 30) {
    add({
      id: "title-short",
      severity: "low",
      title: `Meta title terlalu pendek (${title.length} karakter)`,
      solution: "Perpanjang title jadi 50-60 karakter dengan menambahkan manfaat utama dan nama brand.",
    });
  }

  if (!description) {
    add({
      id: "description-missing",
      severity: "high",
      title: "Meta description tidak ada",
      solution:
        'Tambahkan <meta name="description" content="..."> sepanjang 120-160 karakter yang merangkum isi halaman.',
    });
  } else if (description.length > 160) {
    add({
      id: "description-long",
      severity: "medium",
      title: `Meta description terlalu panjang (${description.length} karakter)`,
      solution: "Pangkas meta description maksimal 160 karakter agar tidak terpotong di SERP.",
    });
  }

  if (!canonical) {
    add({
      id: "canonical-missing",
      severity: "medium",
      title: "Canonical URL tidak dideklarasikan",
      solution:
        'Tambahkan <link rel="canonical" href="URL-HALAMAN"> agar Google tidak menganggap halaman duplikat.',
    });
  }

  if (robotsMeta && /noindex/i.test(robotsMeta)) {
    add({
      id: "noindex",
      severity: "high",
      title: "Halaman di-set noindex",
      solution:
        'Hapus "noindex" dari <meta name="robots"> bila halaman ini memang ingin tampil di hasil pencarian.',
    });
  }

  if (!viewport || !/width\s*=\s*device-width/i.test(viewport)) {
    add({
      id: "viewport",
      severity: "medium",
      title: "Meta viewport tidak mobile-friendly",
      solution: `Tambahkan <meta name="viewport" content="${DEFAULT_VIEWPORT}"> agar halaman responsif di mobile.`,
    });
  }

  const ogMissing = [
    !og.title && "og:title",
    !og.description && "og:description",
    !og.image && "og:image",
    !og.url && "og:url",
  ].filter(Boolean) as string[];
  if (ogMissing.length) {
    add({
      id: "og-missing",
      severity: "low",
      title: `Open Graph tidak lengkap (${ogMissing.join(", ")} kosong)`,
      solution:
        "Lengkapi og:title, og:description, og:image (1200×630 px), dan og:url agar pratinjau bagikan sosial tampil rapi.",
    });
  }

  if (h1.length === 0) {
    add({
      id: "h1-missing",
      severity: "high",
      title: "Tidak ada heading H1",
      solution:
        "Tambahkan tepat satu <h1> yang menjelaskan topik utama halaman, lalu turunkan subjudul ke H2/H3.",
    });
  } else if (h1.length > 1) {
    add({
      id: "h1-multiple",
      severity: "medium",
      title: `${h1.length} heading H1 ditemukan`,
      solution: "Pakai satu H1 per halaman; ubah H1 tambahan menjadi H2 agar hierarki jelas bagi crawler.",
    });
  }

  if (missingAlt > 0) {
    add({
      id: "alt-missing",
      severity: "medium",
      title: `${missingAlt} gambar tanpa atribut alt`,
      solution:
        'Isi alt deskriptif pada setiap <img> (contoh alt="Dashboard audit keamanan"), atau alt="" bila murni dekoratif.',
    });
  }

  if (robotsTxt !== null && robotsTxt >= 400) {
    add({
      id: "robots-txt",
      severity: "low",
      title: `robots.txt mengembalikan ${robotsTxt}`,
      solution: "Sediakan /robots.txt berisi arahan crawler dan tautan ke sitemap.",
    });
  }

  if (sitemapXml !== null && sitemapXml >= 400) {
    add({
      id: "sitemap-xml",
      severity: "low",
      title: `sitemap.xml mengembalikan ${sitemapXml}`,
      solution: "Buat /sitemap.xml berisi daftar URL penting, daftarkan di Google Search Console.",
    });
  }

  const PENALTY: Record<Severity, number> = { high: 18, medium: 9, low: 4 };
  const score = Math.max(
    0,
    Math.min(100, 100 - problems.reduce((sum, p) => sum + PENALTY[p.severity], 0)),
  );

  const metaTags = [
    `<title>${clean(title, "Judul Halaman — Nama Brand")}</title>`,
    `<meta name="description" content="${clean(description, "Deskripsi 120-160 karakter yang merangkum halaman ini.")}" />`,
    `<link rel="canonical" href="${clean(canonical ?? "", base.href)}" />`,
    `<meta name="robots" content="index, follow" />`,
    `<meta name="viewport" content="${clean(viewport ?? "", DEFAULT_VIEWPORT)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${clean(og.title ?? title, "Judul Halaman — Nama Brand")}" />`,
    `<meta property="og:description" content="${clean(og.description ?? description, "Deskripsi 120-160 karakter yang merangkum halaman ini.")}" />`,
    `<meta property="og:image" content="${clean(og.image ?? "", `${base.origin}/og-image.png`)}" />`,
    `<meta property="og:url" content="${clean(og.url ?? "", base.href)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n");

  return {
    url: base.href,
    title: { text: title, length: title.length },
    description: { text: description, length: description.length },
    canonical,
    robotsMeta,
    viewport,
    og,
    headings: { h1Count: h1.length, h1: h1.slice(0, 5), h2Count: count(html, "h2"), h3Count: count(html, "h3") },
    images: { total: imgTags.length, missingAlt },
    robotsTxt,
    sitemapXml,
    score,
    problems,
    metaTags,
  };
}
