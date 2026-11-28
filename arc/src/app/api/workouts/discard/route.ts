import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";

const schema = z.object({ logId: z.string().uuid() });

export const POST = route(async (req, userId) => {
  const { logId } = await body(req, schema);
  await db.query("delete from workout_logs where id = $1 and user_id = $2 and status = 'in_progress'", [logId, userId]);
  return { ok: true };
});
