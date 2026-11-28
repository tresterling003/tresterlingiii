import { cached, getShow } from "../feed";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^\d{1,12}$/.test(id)) return cached({ error: "Bad id" }, 400);
  try {
    return cached(await getShow(id));
  } catch (e) {
    return cached({ error: (e as Error).message }, 502);
  }
}

export const dynamic = "force-dynamic";
