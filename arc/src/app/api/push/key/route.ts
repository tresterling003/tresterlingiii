export const dynamic = "force-dynamic";
import { route } from "@/lib/api";
import { vapid } from "@/lib/push";
export const GET = route(async () => ({ publicKey: (await vapid()).publicKey }));
