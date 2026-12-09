import { NextResponse } from "next/server";
import { connect } from "node:tls";
import { parseTarget } from "@/lib/target";
import type { SslReport } from "@/lib/types";

export const runtime = "nodejs";

const UA = "Mozilla/5.0 (compatible; WebAuditor/0.1)";
const TLS_TIMEOUT_MS = 8000;

type TlsInfo = Pick<
  SslReport,
  "https" | "protocol" | "issuer" | "subject" | "validFrom" | "validTo" | "daysRemaining" | "authorized" | "error"
>;

const EMPTY_TLS: TlsInfo = {
  https: false,
  protocol: null,
  issuer: null,
  subject: null,
  validFrom: null,
  validTo: null,
  daysRemaining: null,
  authorized: null,
  error: null,
};

const flat = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value.join(", ") : (value ?? "");

// Selalu resolve (tidak pernah reject/throw) supaya route tidak pernah jatuh ke halaman error HTML.
function inspectTls(hostname: string, port: number): Promise<TlsInfo> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let socket: ReturnType<typeof connect> | undefined;

    const finish = (info: TlsInfo) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        socket?.destroy();
      } catch {
        // socket sudah tertutup — tidak apa-apa
      }
      resolve(info);
    };

    try {
      socket = connect(
        { host: hostname, port, servername: hostname, rejectUnauthorized: false, timeout: TLS_TIMEOUT_MS },
        () => {
          try {
            const cert = socket?.getPeerCertificate();
            const protocol = socket?.getProtocol() ?? null;
            const authorized = socket?.authorized ?? null;

            if (!cert || !cert.valid_to) {
              finish({ ...EMPTY_TLS, protocol, authorized, error: "Sertifikat tidak dapat dibaca" });
              return;
            }

            const validTo = new Date(cert.valid_to);
            finish({
              https: protocol !== null,
              protocol,
              issuer: [flat(cert.issuer?.O), flat(cert.issuer?.CN)].filter(Boolean).join(" · ") || null,
              subject: flat(cert.subject?.CN) || null,
              validFrom: cert.valid_from ? new Date(cert.valid_from).toISOString() : null,
              validTo: validTo.toISOString(),
              daysRemaining: Number.isNaN(validTo.getTime())
                ? null
                : Math.floor((validTo.getTime() - Date.now()) / 86_400_000),
              authorized,
              error: null,
            });
          } catch (error) {
            finish({ ...EMPTY_TLS, error: error instanceof Error ? error.message : "Gagal membaca sertifikat" });
          }
        },
      );

      socket.on("timeout", () => finish({ ...EMPTY_TLS, error: "Koneksi TLS timeout" }));
      socket.on("error", (error) =>
        finish({ ...EMPTY_TLS, error: error instanceof Error ? error.message : "Koneksi TLS gagal" }),
      );

      // Jaring pengaman: koneksi yang menggantung tanpa event tetap ditutup.
      timer = setTimeout(() => finish({ ...EMPTY_TLS, error: "Pemeriksaan TLS melebihi 8 detik" }), TLS_TIMEOUT_MS);
    } catch (error) {
      finish({ ...EMPTY_TLS, error: error instanceof Error ? error.message : "Parameter TLS tidak valid" });
    }
  });
}

async function ping(url: URL): Promise<number | null> {
  const startedAt = Date.now();
  try {
    await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
      headers: { "user-agent": UA },
      cache: "no-store",
    });
    return Date.now() - startedAt;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
    const raw = typeof body?.url === "string" ? body.url.trim() : "";
    if (!raw) {
      return NextResponse.json({ error: "Field 'url' wajib diisi" }, { status: 400 });
    }

    let target: URL;
    try {
      target = parseTarget(raw);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "URL tidak valid" },
        { status: 400 },
      );
    }

    // Hanya nama domain murni yang masuk ke tls.connect (tanpa skema/path/port).
    const hostname = new URL(target.href).hostname;
    if (!hostname) {
      return NextResponse.json({ error: "Hostname tidak dapat dibaca dari URL" }, { status: 400 });
    }

    const port = Number(target.port) || 443;
    const httpsEnabled = target.protocol === "https:";

    const [tls, latencies] = await Promise.all([
      httpsEnabled ? inspectTls(hostname, port) : Promise.resolve(EMPTY_TLS),
      // ponytail: 3 sampel sekuensial = riwayat singkat; simpan historis kalau butuh tren.
      (async () => {
        const samples: number[] = [];
        for (let i = 0; i < 3; i += 1) {
          const ms = await ping(target);
          if (ms !== null) samples.push(ms);
        }
        return samples;
      })(),
    ]);

    const report: SslReport = {
      host: hostname,
      https: httpsEnabled && tls.https,
      protocol: tls.protocol,
      issuer: tls.issuer,
      subject: tls.subject,
      validFrom: tls.validFrom,
      validTo: tls.validTo,
      daysRemaining: tls.daysRemaining,
      authorized: tls.authorized,
      latencies,
      error: httpsEnabled ? tls.error : "URL memakai HTTP, bukan HTTPS",
    };

    return NextResponse.json(report);
  } catch (error) {
    // Terakhir: apa pun yang gagal tetap JSON, bukan halaman HTML error Next.js.
    return NextResponse.json(
      { error: `Pemeriksaan SSL gagal: ${error instanceof Error ? error.message : "kesalahan tidak diketahui"}` },
      { status: 500 },
    );
  }
}
