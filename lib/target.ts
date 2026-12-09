// ponytail: blokir host lokal/IP privat literal (SSRF dasar). Tambah resolusi DNS saat dipublikasikan.
function isPrivateHost(host: string): boolean {
  if (host === "localhost" || host.endsWith(".local")) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

// ponytail: izinkan host lokal hanya bila diminta eksplisit (uji dev di mesin sendiri).
// Jangan set variabel ini di server yang bisa diakses publik — membuka SSRF.
const allowPrivate = process.env.AUDIT_ALLOW_PRIVATE_HOSTS === "1";

export function parseTarget(raw: string): URL {
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Hanya URL http/https yang didukung");
  }
  if (!allowPrivate && isPrivateHost(url.hostname)) {
    throw new Error("Host lokal/privat tidak boleh dipindai");
  }
  return url;
}
