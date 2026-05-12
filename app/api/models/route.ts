/**
 * Model catalog endpoint. Cached server-side for 24h (see lib/inference/models.ts).
 * The browser hits this once and feeds the result into the ModelPicker.
 */

import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/inference/models";

export const runtime = "nodejs";

export async function GET() {
  const models = await getCatalog();
  return NextResponse.json({ models });
}
