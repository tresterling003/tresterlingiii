import type { NextRequest } from "next/server";
import { destroySession } from "@/lib/live/auth";
import { liveConfigured } from "@/lib/live/db";
import { clearSessionCookie, reply } from "@/lib/live/server";

export async function POST(req: NextRequest) {
  if (liveConfigured()) await destroySession(req);
  return clearSessionCookie(reply({ ok: true }));
}
