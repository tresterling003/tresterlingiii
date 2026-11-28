import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { loadUser } from "@/lib/context";
import { planReminders } from "@/lib/reminders";
import { sendToUser } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Called once an hour by Vercel Cron (see vercel.json). Idempotent: every notification has a
 * unique slot per day, so a repeated call never sends the same reminder twice.
 * If CRON_SECRET is set, the request must carry it (Vercel Cron sends it automatically).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const dev = process.env.NODE_ENV !== "production" || process.env.ARC_TEST_MODE === "1";
  const at = dev && url.searchParams.get("at") ? new Date(url.searchParams.get("at")!) : new Date();
  const dry = dev && url.searchParams.get("dry") === "1";
  const users = await db.query<{ id: string }>("select id from users");
  const report: unknown[] = [];
  for (const { id } of users) {
    const user = await loadUser(id);
    if (!user) continue;
    const plan = await planReminders(user, at);
    for (const p of plan) {
      if (dry) { report.push({ ...p, sent: false }); continue; }
      const row = await db.one<{ id: number }>(
        "insert into notifications (user_id, slot, kind, title, body) values ($1,$2,$3,$4,$5) on conflict (user_id, slot) do nothing returning id",
        [id, p.slot, p.kind, p.title, p.body],
      );
      if (!row) continue;
      const n = await sendToUser(id, { title: p.title, body: p.body, url: p.url, tag: p.kind }, url.origin);
      await db.query("update notifications set delivered = $2 where id = $1", [row.id, n]);
      report.push({ ...p, delivered: n });
    }
  }
  return NextResponse.json({ ok: true, at: at.toISOString(), sent: report });
}
