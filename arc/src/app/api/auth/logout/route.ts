import { endSession } from "@/lib/auth";
import { fail, ok, sameOrigin } from "@/lib/api";

export async function POST(req: Request) {
  try {
    sameOrigin(req);
    await endSession();
    return ok();
  } catch (e) {
    return fail(e);
  }
}
