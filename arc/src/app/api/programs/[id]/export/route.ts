export const dynamic = "force-dynamic";
import { db } from "@/lib/db";
import { route } from "@/lib/api";
import { AppError } from "@/lib/errors";

export const GET = route(async (_req, userId, ctx: { params: { id: string } }) => {
  if (!/^[0-9a-f-]{36}$/.test(ctx.params.id)) throw new AppError("not_found", "Not found.", 404);
  const p = await db.one<{ name: string; definition: unknown }>("select name, definition from programs where id = $1 and user_id = $2", [ctx.params.id, userId]);
  if (!p) throw new AppError("not_found", "Not found.", 404);
  return new Response(JSON.stringify(p.definition, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${p.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json"` },
  });
});
