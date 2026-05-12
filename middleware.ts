/**
 * IP rate limiting on /api/inference/* (spec §16 chosen default: rate-limit
 * per IP, no email gate). In-memory bucket — sufficient for a single-instance
 * App Platform deploy. For multi-instance, swap for a Redis/Spaces backend.
 *
 * Caps: 30 inference calls per IP per minute. Returns 429 with Retry-After
 * when exceeded.
 *
 * The admin route is protected via Basic Auth (see ADMIN_USER / ADMIN_PASS).
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const INFERENCE_LIMIT = 30; // calls per window
const INFERENCE_WINDOW_MS = 60_000;

const buckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "anon";
}

function shouldLimitInference(pathname: string): boolean {
  return pathname.startsWith("/api/inference/");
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

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // ── Inference rate-limit ────────────────────────────────────────────────
  if (shouldLimitInference(pathname)) {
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
      // No credentials configured — deny in production, allow in dev with a banner.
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
  matcher: ["/api/inference/:path*", "/admin/:path*"],
};
