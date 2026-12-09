import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

// Next.js 16 mengganti konvensi `middleware.ts` menjadi `proxy.ts` (middleware deprecated).
const PUBLIC_PATHS = new Set(["/login"]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    const cliApiKey = process.env.CLI_API_KEY;
    const authorization = request.headers.get("authorization");
    if (cliApiKey && authorization === `Bearer ${cliApiKey}`) {
      return NextResponse.next();
    }
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (session) return NextResponse.next();

  // API tidak bisa di-redirect: klien butuh status yang jelas.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
