export type TechCategory =
  | "Framework & CMS"
  | "Hosting & CDN"
  | "Analytics & Marketing"
  | "Payment & Third-Party SDK"
  | "UI & Styling";

export type TechDetection = {
  name: string;
  category: TechCategory;
  confidence: "High" | "Medium";
  detail?: string;
};

export type ExposedHeader = { name: string; value: string; version?: string };
export type TechStackReport = {
  url: string;
  status: number;
  technologies: TechDetection[];
  exposedHeaders: ExposedHeader[];
  poweredByHidden: boolean;
};

const VERSION_PATTERN = /\b\d+(?:\.\d+){1,3}(?:[-+][\w.-]+)?\b/;

export function detectExposedHeaders(headers: Headers): ExposedHeader[] {
  const exposed: ExposedHeader[] = [];
  const poweredBy = headers.get("x-powered-by");
  if (poweredBy) {
    exposed.push({ name: "X-Powered-By", value: poweredBy, version: poweredBy.match(VERSION_PATTERN)?.[0] });
  }
  const server = headers.get("server");
  const serverVersion = server?.match(VERSION_PATTERN)?.[0];
  if (server && serverVersion) {
    exposed.push({ name: "Server", value: server, version: serverVersion });
  }
  return exposed;
}

export function detectTechStack(html: string, headers: Headers): TechDetection[] {
  const source = html.toLowerCase();
  const scriptSources = [...html.matchAll(/<(?:script|link|style)\b[^>]*(?:src|href)=["']([^"']+)["'][^>]*>/gi)]
    .map((match) => match[1].toLowerCase());
  const classAttributes = [...html.matchAll(/\bclass(?:name)?=["']([^"']+)["']/gi)].map((match) => match[1]);
  const classes = classAttributes.join(" ");
  const header = (name: string) => headers.get(name) ?? "";
  const detections: TechDetection[] = [];
  const add = (name: string, category: TechCategory, confidence: TechDetection["confidence"], detail?: string) => {
    if (!detections.some((item) => item.name === name)) detections.push({ name, category, confidence, ...(detail ? { detail } : {}) });
  };
  const hasScript = (pattern: RegExp) => scriptSources.some((src) => pattern.test(src));

  if (source.includes("/_next/") || source.includes("__next_data__")) {
    add("Next.js", "Framework & CMS", "High", "Ditemukan asset atau data runtime Next.js.");
    add("React", "Framework & CMS", "High", "Next.js berjalan di atas React.");
  } else if (source.includes("reactroot") || source.includes("data-reactroot") || source.includes("react-dom")) {
    add("React", "Framework & CMS", "High", "Ditemukan marker hydration React.");
  } else if (/\breact(?:\.production\.min)?\.js/.test(source)) {
    add("React", "Framework & CMS", "Medium", "Nama library React ditemukan pada HTML.");
  }

  if (source.includes("/_nuxt/") || source.includes("__nuxt__")) {
    add("Nuxt", "Framework & CMS", "High", "Ditemukan asset atau runtime Nuxt.");
    add("Vue", "Framework & CMS", "High", "Nuxt menggunakan Vue.");
  } else if (source.includes("data-v-") || source.includes("__vue__") || hasScript(/vue(?:\.runtime)?(?:\.global)?(?:\.prod)?\.js/)) {
    add("Vue", "Framework & CMS", "Medium", "Ditemukan marker komponen atau runtime Vue.");
  }

  if (source.includes("/_app/immutable/") || source.includes("__sveltekit")) {
    add("SvelteKit", "Framework & CMS", "High", "Ditemukan asset/runtime SvelteKit.");
  } else if (source.includes("svelte-")) {
    add("Svelte", "Framework & CMS", "Medium", "Ditemukan marker komponen Svelte.");
  }

  const poweredBy = header("x-powered-by").toLowerCase();
  const cookies = (header("set-cookie") + " " + source).toLowerCase();
  if (poweredBy.includes("laravel") || cookies.includes("laravel_session") || cookies.includes("xsrf-token") && source.includes("csrf-token")) {
    add("Laravel", "Framework & CMS", "High", "Ditemukan header atau cookie Laravel.");
  }
  if (source.includes("/wp-content/") || source.includes("/wp-includes/")) {
    add("WordPress", "Framework & CMS", "High", "Ditemukan path asset WordPress.");
  }
  if (source.includes("/@vite/client") || hasScript(/\/vite(?:\/|\.|-)/)) {
    add("Vite", "Framework & CMS", "High", "Ditemukan client/runtime Vite.");
  }

  if (header("x-vercel-id")) add("Vercel", "Hosting & CDN", "High", "Header x-vercel-id tersedia.");
  if (header("cf-ray")) add("Cloudflare", "Hosting & CDN", "High", "Header cf-ray tersedia.");
  if (header("x-nf-request-id")) add("Netlify", "Hosting & CDN", "High", "Header x-nf-request-id tersedia.");
  const server = header("server");
  if (/\bnginx\b/i.test(server)) add("Nginx", "Hosting & CDN", "High", `Server: ${server}`);
  if (/\bapache\b/i.test(server)) add("Apache", "Hosting & CDN", "High", `Server: ${server}`);

  if (/googletagmanager\.com|google-analytics\.com/i.test(source) || /\bgtag\s*\(/i.test(html)) {
    add("Google Analytics / GTM", "Analytics & Marketing", "High", "Ditemukan script Google Analytics atau Tag Manager.");
  }
  if (/connect\.facebook\.net|fbq\s*\(/i.test(source)) add("Meta / Facebook Pixel", "Analytics & Marketing", "High", "Ditemukan Facebook Pixel.");
  if (/clarity\.ms|\bclarity\s*\(/i.test(source)) add("Microsoft Clarity", "Analytics & Marketing", "High", "Ditemukan script Microsoft Clarity.");

  if (/midtrans\.com/i.test(source)) add("Midtrans", "Payment & Third-Party SDK", "High", "Ditemukan URL SDK Midtrans.");
  if (/xendit\.co/i.test(source)) add("Xendit", "Payment & Third-Party SDK", "High", "Ditemukan URL SDK Xendit.");
  if (/js\.stripe\.com|stripe\.com\/v3/i.test(source)) add("Stripe", "Payment & Third-Party SDK", "High", "Ditemukan Stripe.js.");
  if (/\.supabase\.co|supabase\.co/i.test(source)) add("Supabase", "Payment & Third-Party SDK", "Medium", "URL project Supabase ditemukan pada HTML.");
  if (/firebaseio\.com|firebaseapp\.com|firebase\.google\.com|gstatic\.com\/firebasejs/i.test(source)) {
    add("Firebase", "Payment & Third-Party SDK", "High", "Ditemukan host atau SDK Firebase.");
  }

  if (/tailwindcss|tailwind\.css/i.test(source) || /(?:^|\s)(?:(?:sm|md|lg|xl|2xl|hover|focus):)*(?:flex|grid|items-center|justify-between|text-[a-z]+-\d{2,3}|bg-[a-z]+-\d{2,3})(?=\s|$)/.test(classes)) {
    add("Tailwind CSS", "UI & Styling", "Medium", "Ditemukan stylesheet Tailwind atau utility class.");
  }
  if (/bootstrap(?:\.min)?\.css|\bcontainer-fluid\b|\b(?:col|row)-(?:sm-|md-|lg-)?\d+\b/i.test(source)) {
    add("Bootstrap", "UI & Styling", "Medium", "Ditemukan stylesheet atau class Bootstrap.");
  }
  if (/font[- ]awesome|fontawesome|fa-solid|fa-brands/i.test(source)) add("Font Awesome", "UI & Styling", "Medium", "Ditemukan stylesheet atau class Font Awesome.");
  if (/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(source)) add("Google Fonts", "UI & Styling", "High", "Ditemukan resource Google Fonts.");

  return detections;
}
