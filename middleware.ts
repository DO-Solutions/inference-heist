/**
 * Middleware (Edge runtime) wires three things:
 *
 *   1. Site-wide password gate. Every route except /unlock, /api/unlock, and
 *      static assets requires a `heist_unlock` cookie whose value matches
 *      SHA-256(SITE_PASSWORD + salt). When the cookie is missing or stale,
 *      page navigations redirect to /unlock?next=<path> and API calls 401.
 *
 *   2. IP rate-limit on /api/inference/* — 30 calls/min/IP — to cap accidental
 *      cost runaways. In-memory bucket; fine for single-instance App Platform.
 *
 *   3. Basic auth on /admin/* via ADMIN_USER / ADMIN_PASS. 503 in production
 *      when those envs are unset.
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE_NAME, computeToken } from "@/lib/auth/unlock";

const INFERENCE_LIMIT = 30;
const INFERENCE_WINDOW_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "anon";
}

function checkRate(ip: string): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const b = buckets.get(ip);
  if (!b || b.resetAt < now) {
    buckets.set(ip, { count: 1, resetAt: now + INFERENCE_WINDOW_MS });
    return { ok: true, retryAfterSec: 0 };
  }
  if (b.count >= INFERENCE_LIMIT) {
    return { ok: false, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
  }
  b.count += 1;
  return { ok: true, retryAfterSec: 0 };
}

function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/unlock" ||
    pathname === "/api/unlock" ||
    pathname === "/favicon.ico" ||
    pathname === "/apple-icon.png" ||
    pathname === "/icon.png" ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/brand/") ||
    pathname.startsWith("/levels/")
  );
}

async function isUnlocked(req: NextRequest): Promise<boolean> {
  const expected = process.env.SITE_PASSWORD;
  if (!expected) return true; // No password set → gate disabled (dev convenience).
  const cookie = req.cookies.get(COOKIE_NAME)?.value;
  if (!cookie) return false;
  const wanted = await computeToken(expected);
  return cookie === wanted;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // ── Site-wide password gate ─────────────────────────────────────────────
  if (!isPublicPath(pathname)) {
    const unlocked = await isUnlocked(req);
    if (!unlocked) {
      if (pathname.startsWith("/api/")) {
        return new NextResponse(
          JSON.stringify({ error: "locked" }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }
      const url = req.nextUrl.clone();
      url.pathname = "/unlock";
      url.searchParams.set("next", pathname + req.nextUrl.search);
      return NextResponse.redirect(url);
    }
  }

  // ── Inference rate-limit ────────────────────────────────────────────────
  if (pathname.startsWith("/api/inference/")) {
    const ip = clientIp(req);
    const r = checkRate(ip);
    if (!r.ok) {
      return new NextResponse(
        JSON.stringify({
          error: "rate limited",
          retry_after_seconds: r.retryAfterSec,
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(r.retryAfterSec),
          },
        }
      );
    }
  }

  // ── Admin basic auth ────────────────────────────────────────────────────
  if (pathname.startsWith("/admin")) {
    const user = process.env.ADMIN_USER;
    const pass = process.env.ADMIN_PASS;
    if (!user || !pass) {
      if (process.env.NODE_ENV === "production") {
        return new NextResponse("admin disabled", { status: 503 });
      }
      return NextResponse.next();
    }
    const header = req.headers.get("authorization");
    if (!header?.startsWith("Basic ")) {
      return new NextResponse("auth required", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="heist-admin"' },
      });
    }
    const decoded = Buffer.from(header.slice(6), "base64").toString();
    const [u, p] = decoded.split(":");
    if (u !== user || p !== pass) {
      return new NextResponse("forbidden", { status: 403 });
    }
  }

  return NextResponse.next();
}

export const config = {
  // Run middleware on every route except Next internals and the public
  // assets we explicitly allowlist in isPublicPath().
  matcher: ["/((?!_next/static|_next/image).*)"],
};
