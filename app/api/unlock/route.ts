/**
 * Password gate (POST). Validates the supplied passphrase against
 * SITE_PASSWORD and sets a hashed cookie that middleware re-verifies on
 * every request. The raw passphrase never lives in the browser cookie jar.
 */

import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { COOKIE_NAME, computeToken } from "@/lib/auth/unlock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { password?: string; next?: string }
    | null;
  if (!body || typeof body.password !== "string") {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }
  const expected = process.env.SITE_PASSWORD;
  if (!expected) {
    return NextResponse.json({ error: "site not configured" }, { status: 503 });
  }

  const a = Buffer.from(body.password);
  const b = Buffer.from(expected);
  const ok = a.length === b.length && timingSafeEqual(a, b);
  if (!ok) {
    return NextResponse.json({ error: "wrong passphrase" }, { status: 401 });
  }

  const token = await computeToken(expected);
  const safeNext =
    typeof body.next === "string" &&
    body.next.startsWith("/") &&
    !body.next.startsWith("//")
      ? body.next
      : "/";

  const res = NextResponse.json({ ok: true, next: safeNext });
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
  return res;
}
