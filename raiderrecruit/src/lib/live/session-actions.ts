"use client";

import { signOut } from "@/lib/data/actions";
import { getMode } from "@/lib/demo/store";
import { liveLogout } from "./client";

/** Log out in either mode. */
export async function logOutEverywhere() {
  if (getMode() === "live") await liveLogout();
  else signOut();
}
