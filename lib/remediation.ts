export type NormalizedStack = "nextjs" | "vite-spa" | "laravel" | "wordpress" | "generic";

export function normalizeStack(stack?: string | null): NormalizedStack {
  const value = (stack ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (/next(?:\s?js)?/.test(value)) return "nextjs";
  if (/vite|spa|react|vue/.test(value)) return "vite-spa";
  if (/laravel/.test(value)) return "laravel";
  if (/wordpress|wp/.test(value)) return "wordpress";
  return "generic";
}

export function buildSolution({ code, stack, evidence }: { code: string; stack?: string | null; evidence?: string | null }): string {
  const normalized = normalizeStack(stack);
  const security = code.startsWith("missing:") && /x-frame|strict-transport|content-security|content-type/.test(code.toLowerCase());
  const title = code.toLowerCase();
  if (security) {
    const header = title.includes("strict-transport") ? "Strict-Transport-Security" : title.includes("content-security") ? "Content-Security-Policy" : title.includes("content-type") ? "X-Content-Type-Options" : title.includes("x-frame") ? "X-Frame-Options" : "security header";
    const value = header === "Strict-Transport-Security" ? "max-age=31536000; includeSubDomains" : header === "Content-Security-Policy" ? "default-src 'self'; object-src 'none'; frame-ancestors 'self'" : header === "X-Content-Type-Options" ? "nosniff" : "SAMEORIGIN";
    if (normalized === "nextjs") return `Tambahkan header di next.config.ts:\n\nexport default {\n  async headers() {\n    return [{ source: "/:path*", headers: [{ key: "${header}", value: "${value}" }] }];\n  },\n};`;
    if (normalized === "vite-spa") return `Tambahkan header di vercel.json lalu deploy ulang:\n\n{\n  "headers": [{ "source": "/(.*)", "headers": [{ "key": "${header}", "value": "${value}" }] }]\n}`;
    if (normalized === "laravel") return `Buat middleware Laravel yang menambahkan $response->headers->set('${header}', '${value}'), lalu daftarkan pada grup middleware web.`;
    return `Atur header ${header}: ${value} pada konfigurasi web server/CDN untuk semua respons HTTPS; untuk WordPress, gunakan konfigurasi Apache/Nginx atau plugin security headers.`;
  }
  if (title.includes("seo:") || title.includes("menu:")) {
    if (normalized === "vite-spa") return `SPA dapat mengirim HTML awal yang hampir kosong sebelum JavaScript berjalan. Isi title dan meta description pada index.html sebagai fallback, dan gunakan prerender/SSR untuk metadata per halaman serta menu yang harus dapat dibaca crawler. ${evidence ?? ""}`.trim();
  }
  if (title.includes("powered-by") || title.includes("x-powered-by")) {
    if (normalized === "nextjs") return "Tambahkan poweredByHeader: false di next.config.ts, lalu deploy ulang.";
    if (normalized === "vite-spa") return "Hapus X-Powered-By dari konfigurasi hosting/CDN (contoh headers atau transform response di Vercel); header ini tidak dikendalikan oleh index.html.";
    if (normalized === "laravel") return "Hapus X-Powered-By pada konfigurasi PHP-FPM/web server (expose_php=Off) dan konfigurasi server, lalu deploy ulang.";
    return "Hapus X-Powered-By pada konfigurasi web server/proxy (Apache, Nginx, atau CDN) dan verifikasi respons publik.";
  }
  return "Tinjau bukti pemindaian dan terapkan perbaikan pada konfigurasi yang melayani URL tersebut. Setelah deploy, jalankan audit ulang untuk memastikan temuan hilang.";
}
