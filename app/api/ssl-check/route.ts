import { connect } from "node:tls";
import { parseTarget } from "@/lib/target";
import type { SslReport } from "@/lib/types";

const UA = "Mozilla/5.0 (compatible; WebAuditor/0.1)";
const TLS_TIMEOUT_MS = 8000;

type TlsInfo = Pick<
  SslReport,
  "https" | "protocol" | "issuer" | "subject" | "validFrom" | "validTo" | "daysRemaining" | "authorized" | "error"
>;

const flat = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value.join(", ") : (value ?? "");

function inspectTls(host: string): Promise<TlsInfo> {
  return new Promise((resolve) => {
    const empty: TlsInfo = {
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

    const socket = connect(
      { host, port: 443, servername: host, rejectUnauthorized: false, timeout: TLS_TIMEOUT_MS },
      () => {
        const cert = socket.getPeerCertificate();
        const protocol = socket.getProtocol();
        const authorized = socket.authorized;
        socket.end();

        if (!cert || !cert.valid_to) {
          resolve({ ...empty, protocol, authorized, error: "Sertifikat tidak dapat dibaca" });
          return;
        }
        const validTo = new Date(cert.valid_to);
        resolve({
          https: protocol !== null,
          protocol,
          issuer: [flat(cert.issuer?.O), flat(cert.issuer?.CN)].filter(Boolean).join(" · ") || null,
          subject: flat(cert.subject?.CN) || null,
          validFrom: cert.valid_from ? new Date(cert.valid_from).toISOString() : null,
          validTo: validTo.toISOString(),
          daysRemaining: Math.floor((validTo.getTime() - Date.now()) / 86_400_000),
          authorized,
          error: null,
        });
      },
    );

    socket.on("timeout", () => {
      socket.destroy();
      resolve({ ...empty, error: "Koneksi TLS timeout" });
    });
    socket.on("error", (error) => resolve({ ...empty, error: error.message }));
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
  let target: URL;
  try {
    const body = (await request.json()) as { url?: unknown };
    if (typeof body?.url !== "string" || !body.url.trim()) {
      throw new Error("Field 'url' wajib diisi");
    }
    target = parseTarget(body.url.trim());
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Request tidak valid" },
      { status: 400 },
    );
  }

  const host = target.hostname;
  const httpsEnabled = target.protocol === "https:";

  const [tls, latencies] = await Promise.all([
    httpsEnabled
      ? inspectTls(host)
      : Promise.resolve<TlsInfo | null>(null),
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
    host,
    https: httpsEnabled && (tls?.https ?? false),
    protocol: tls?.protocol ?? null,
    issuer: tls?.issuer ?? null,
    subject: tls?.subject ?? null,
    validFrom: tls?.validFrom ?? null,
    validTo: tls?.validTo ?? null,
    daysRemaining: tls?.daysRemaining ?? null,
    authorized: tls?.authorized ?? null,
    latencies,
    error: httpsEnabled ? (tls?.error ?? null) : "URL memakai HTTP, bukan HTTPS",
  };

  return Response.json(report);
}
