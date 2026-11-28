import { db } from "@/lib/db";
import { route } from "@/lib/api";
import { hashToken, newToken } from "@/lib/auth";

/** Creates a new Apple Health import token (shown once). Replaces any previous one. */
export const POST = route(async (_req, userId) => {
  const token = "arc_" + newToken();
  await db.query("delete from api_tokens where user_id = $1 and label = 'health'", [userId]);
  await db.query("insert into api_tokens (token_hash, user_id, label) values ($1,$2,'health')", [hashToken(token), userId]);
  return { token };
});
