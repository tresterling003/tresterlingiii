import { route } from "@/lib/api";
import { sendToUser } from "@/lib/push";
import { AppError } from "@/lib/errors";

export const POST = route(async (req, userId) => {
  const n = await sendToUser(userId, { title: "ARC", body: "Notifications work. Now go earn the next one.", url: "/" }, new URL(req.url).origin);
  if (!n) throw new AppError("no_device", "No device is subscribed yet. Turn on notifications first.");
  return { ok: true, delivered: n };
});
