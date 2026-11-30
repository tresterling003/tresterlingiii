import { NextResponse } from "next/server";
/** Replaced by /api/auth/signup (accounts for everyone). */
export async function POST() {
  return NextResponse.json({ error: "gone", message: "Use the sign-up page." }, { status: 410 });
}
