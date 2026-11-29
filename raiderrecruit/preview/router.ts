/**
 * Hash router for the single-file shareable preview.
 *
 * Paths map to plain #names (letters, digits, hyphens) so deep links survive
 * hosts that only pass a simple hash: "/athlete/profile" ⇄ "#athlete-profile".
 * Query strings and in-page anchors are kept in memory.
 */
import { useSyncExternalStore } from "react";

export interface Loc { path: string; search: string }

const STATIC = [
  "/", "/onboarding",
  "/athlete", "/athlete/roadmap", "/athlete/profile", "/athlete/colleges", "/athlete/tracker", "/athlete/email",
  "/athlete/highlights", "/athlete/social", "/athlete/camps", "/athlete/calendar", "/athlete/eligibility",
  "/athlete/resources", "/athlete/notifications", "/athlete/settings", "/athlete/me", "/athlete/stats",
  "/coordinator", "/coordinator/athletes", "/coordinator/pipeline", "/coordinator/assignments", "/coordinator/announcements",
  "/coordinator/notifications", "/coordinator/colleges", "/coordinator/email", "/coordinator/highlights", "/coordinator/camps",
  "/coordinator/resources", "/coordinator/reports", "/coordinator/settings",
];

export function pathToName(path: string): string {
  if (path === "/") return "";
  const m = path.match(/^\/coordinator\/athletes\/([^/]+)$/);
  if (m) return `coordinator-athlete-${m[1]!.replace(/_/g, "--")}`;
  return path.slice(1).replace(/\//g, "-");
}

export function nameToPath(name: string): string {
  const n = name.replace(/^#/, "");
  if (!n) return "/";
  if (n.startsWith("coordinator-athlete-")) return `/coordinator/athletes/${n.slice("coordinator-athlete-".length).replace(/--/g, "_")}`;
  return STATIC.find((p) => pathToName(p) === n) ?? `/__missing/${n}`;
}

let loc: Loc = { path: typeof window === "undefined" ? "/" : nameToPath(window.location.hash), search: "" };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function parse(href: string): { path: string; search: string; fragment: string } {
  const [beforeHash, fragment = ""] = href.split("#");
  const [p = "/", search = ""] = beforeHash!.split("?");
  return { path: p || loc.path, search, fragment };
}

export function toHash(href: string): string {
  const { path } = parse(href);
  return `#${pathToName(path)}`;
}

export function navigate(href: string, opts: { replace?: boolean; scroll?: boolean } = {}) {
  const { path, search, fragment } = parse(href);
  const changed = path !== loc.path;
  loc = { path, search };
  const name = pathToName(path);
  try {
    if (opts.replace) history.replaceState(null, "", name ? `#${name}` : location.pathname);
    else if (`#${name}` !== location.hash) history.pushState(null, "", name ? `#${name}` : location.pathname);
  } catch {
    // Some sandboxes block history changes; in-memory routing still works.
  }
  emit();
  if (fragment) setTimeout(() => document.getElementById(fragment)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  else if (changed && opts.scroll !== false) window.scrollTo(0, 0);
}

if (typeof window !== "undefined") {
  const sync = () => {
    const p = nameToPath(window.location.hash);
    if (p !== loc.path) {
      loc = { path: p, search: "" };
      emit();
    }
  };
  window.addEventListener("hashchange", sync);
  window.addEventListener("popstate", sync);
}

export function useLocation(): Loc {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => loc,
    () => loc,
  );
}
