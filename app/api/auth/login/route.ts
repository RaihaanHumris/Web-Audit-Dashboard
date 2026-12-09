import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";

const safeEqual = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

// ponytail: tanpa rate limit/throttle login. Tambah (mis. 5 percobaan/menit per IP)
// saat aplikasi benar-benar dibuka ke publik.
export async function POST(request: Request) {
  let email = "";
  let password = "";
  try {
    const body = (await request.json()) as { email?: unknown; password?: unknown };
    email = typeof body?.email === "string" ? body.email.trim() : "";
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    return Response.json({ error: "Request tidak valid" }, { status: 400 });
  }

  const adminEmail = process.env.ADMIN_EMAIL ?? "";
  const adminPassword = process.env.ADMIN_PASSWORD ?? "";
  const authSecret = process.env.AUTH_SECRET?.trim();
  const missing = [
    !adminEmail.trim() && "ADMIN_EMAIL",
    !adminPassword && "ADMIN_PASSWORD",
    !authSecret && "AUTH_SECRET",
  ].filter(Boolean);
  if (missing.length > 0) {
    return Response.json(
      { error: `Environment variable ${missing.join(", ")} belum dikonfigurasi di Vercel.` },
      { status: 500 },
    );
  }

  if (!email || !password || !safeEqual(email, adminEmail) || !safeEqual(password, adminPassword)) {
    return Response.json({ error: "Email atau password salah" }, { status: 401 });
  }

  const token = await createSessionToken(email);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, sessionCookieOptions);

  return Response.json({ ok: true, email });
}
