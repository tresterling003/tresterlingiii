/**
 * Pure parsing helpers for the school lookup (server side).
 *
 * Everything returned here was read from a page: a Wikipedia infobox or a
 * school's official athletics staff page. Nothing is guessed. If a page does
 * not list an email, the coach has no email.
 */
import { HTMLElement, type Node, parse } from "node-html-parser";
import { statGroupFor } from "@/lib/stats";
import type { Division, PositionGroup } from "@/lib/types";
import type { CoachRole, FoundCoach } from "./types";

// ---------------------------------------------------------------------------
// Wikipedia
// ---------------------------------------------------------------------------

/** Pulls the first {{Infobox ...}} out of wikitext as lower_snake_case fields. */
export function extractInfobox(wikitext: string): Record<string, string> {
  const text = wikitext.replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/gi, "").replace(/<ref[\s\S]*?<\/ref>/gi, "");
  const start = text.search(/\{\{\s*Infobox/i);
  if (start < 0) return {};
  let depth = 0;
  let end = text.length;
  for (let i = start; i < text.length; i++) {
    if (text.startsWith("{{", i)) { depth++; i++; continue; }
    if (text.startsWith("}}", i)) { depth--; i++; if (depth === 0) { end = i - 1; break; } }
  }
  const body = text.slice(start + 2, end);
  const parts: string[] = [];
  let cur = "";
  let braces = 0;
  let squares = 0;
  for (let j = 0; j < body.length; j++) {
    const two = body.slice(j, j + 2);
    if (two === "{{" || two === "}}" || two === "[[" || two === "]]") {
      if (two === "{{") braces++;
      else if (two === "}}") braces--;
      else if (two === "[[") squares++;
      else squares--;
      cur += two;
      j++;
      continue;
    }
    if (body[j] === "|" && braces === 0 && squares === 0) { parts.push(cur); cur = ""; continue; }
    cur += body[j];
  }
  parts.push(cur);
  const out: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf("=");
    if (eq < 0) continue;
    const key = p.slice(0, eq).trim().toLowerCase().replace(/\s+/g, "_");
    const value = p.slice(eq + 1).trim();
    if (key && value) out[key] = value;
  }
  return out;
}

/** Wiki markup → plain text. */
export function cleanWiki(value: string): string {
  let s = value.replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/gi, "").replace(/<ref[\s\S]*?<\/ref>/gi, "");
  s = s.replace(/<br\s*\/?>/gi, ", ").replace(/\n\s*\*+\s*/g, ", ");
  for (let k = 0; k < 8 && s.includes("{{"); k++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, inner: string) => {
      const [rawName, ...args] = inner.split("|");
      const name = (rawName ?? "").trim().toLowerCase();
      const positional = args.filter((a) => !/^\s*[\w-]+\s*=/.test(a)).map((a) => a.trim());
      if (["url", "nowrap", "nobr", "small", "nobold", "big", "noitalic"].includes(name)) return positional[0] ?? "";
      if (name === "lang") return positional[1] ?? "";
      if (["plainlist", "plain list", "unbulleted list", "ubl", "hlist", "flatlist", "bulleted list"].includes(name)) return positional.join(", ");
      return "";
    });
  }
  s = s.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1");
  s = s.replace(/\[(https?:\/\/[^\s\]]+)(?:\s+([^\]]*))?\]/g, (_, url: string, label?: string) => label ?? url);
  s = s.replace(/'{2,}/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&ndash;|&mdash;/g, "-");
  return s.replace(/\s+/g, " ").replace(/(\s*,\s*)+/g, ", ").replace(/^[\s,]+|[\s,]+$/g, "").trim();
}

/** An http(s) URL from an infobox website field, or "". */
export function websiteFrom(raw: string | undefined): string {
  if (!raw) return "";
  const m =
    raw.match(/\{\{\s*URL\s*\|\s*([^|}\s]+)/i) ??
    raw.match(/\[(https?:\/\/[^\s\]|]+)/i) ??
    raw.match(/(https?:\/\/[^\s|}\]<]+)/i) ??
    raw.match(/\b((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|edu|net|org|us)(?:\/[^\s|}\]<]*)?)/i);
  if (!m?.[1]) return "";
  const url = /^https?:\/\//i.test(m[1]) ? m[1] : `https://${m[1]}`;
  return safeUrl(url) ? url : "";
}

/** Only public http(s) hostnames. Blocks IP literals and internal names. */
export function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase();
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return null;
    if (/^\d+(\.\d+){3}$/.test(host) || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") return null;
    return u;
  } catch {
    return null;
  }
}

const FBS_CONFERENCES = /\b(SEC|Southeastern Conference|Big Ten|Big 12|Atlantic Coast|ACC|Pac-12|American Athletic|American Conference|The American|Mountain West|Mid-American|MAC|Sun Belt|Conference USA|C-USA|FBS independent)\b/i;
const D2_CONFERENCES = /\b(Lone Star Conference|LSC|Gulf South|GSC|Great American Conference|GAC|Rocky Mountain Athletic|RMAC|Mid-America Intercollegiate|MIAA|Northern Sun|NSIC|Great Lakes Intercollegiate|GLIAC|Great Lakes Valley|GLVC|Pennsylvania State Athletic|PSAC|South Atlantic Conference|Mountain East|MEC|Great Midwest|G-MAC|Central Intercollegiate|CIAA|Southern Intercollegiate|SIAC|Northeast-10|NE10|Lone Star)\b/i;
const D3_CONFERENCES = /\b(American Southwest Conference|ASC|Southern Collegiate Athletic|SCAC|Southern Athletic Association|SAA|Ohio Athletic|OAC|Wisconsin Intercollegiate|WIAC|Centennial Conference|Commonwealth Coast|Empire 8|Liberty League|Middle Atlantic|MAC Commonwealth|MAC Freedom|Midwest Conference|Minnesota Intercollegiate|MIAC|New England Women's and Men's|NEWMAC|New Jersey Athletic|NJAC|North Coast Athletic|NCAC|Northern Athletics|NACC|Northwest Conference|Old Dominion Athletic|ODAC|Presidents' Athletic|PAC|Southern California Intercollegiate|SCIAC|Upper Midwest|UMAC|USA South|Heartland Collegiate|HCAC|Illinois and Wisconsin|CCIW|Iowa Intercollegiate|American Rivers|Michigan Intercollegiate)\b/;
const NAIA_CONFERENCES = /\b(Sooner Athletic|Kansas Collegiate|KCAC|Mid-South Conference|Frontier Conference|Great Plains Athletic|GPAC|Heart of America|Mid-States Football|MSFA|Appalachian Athletic|Sun Conference)\b/i;
const JUCO_CONFERENCES = /\b(Southwest Junior College|SWJCFC|Jayhawk|Mississippi Association of Community|MACCC|Northern Plains Athletic|Western States Football|Iowa Community College|Kansas Jayhawk)\b/i;
const FCS_CONFERENCES = /\b(Southland|United Athletic|UAC|Big Sky|Coastal Athletic|CAA|Missouri Valley Football|MVFC|Southern Conference|SoCon|Ohio Valley|Big South|Patriot League|Ivy League|Northeast Conference|Pioneer Football|SWAC|Southwestern Athletic|MEAC|Mid-Eastern Athletic|FCS independent)\b/i;

/** Division from a conference name. Longer, more specific names are checked first. */
export function divisionFromConference(conference: string): Division | null {
  if (!conference) return null;
  if (JUCO_CONFERENCES.test(conference)) return "JUCO";
  if (NAIA_CONFERENCES.test(conference)) return "NAIA";
  if (D3_CONFERENCES.test(conference)) return "D3";
  if (D2_CONFERENCES.test(conference)) return "D2";
  if (FCS_CONFERENCES.test(conference)) return "FCS";
  if (FBS_CONFERENCES.test(conference)) return "FBS";
  return null;
}

/** Division from infobox fields. The current conference wins; null when the page does not say. */
export function divisionFrom(box: Record<string, string>): Division | null {
  const byConference = divisionFromConference(cleanWiki(box.conference ?? box.league ?? ""));
  if (byConference) return byConference;
  const fields = Object.entries(box)
    .filter(([k]) => /^(ncaa_)?(sub)?division$|association|^league$|^level$|affiliation|^athletics$/.test(k) && !/past|former|previous/.test(k))
    // Raw text too: link targets and template names often carry the subdivision ("…Bowl Subdivision").
    .map(([, v]) => `${cleanWiki(v)} ${v.replace(/<ref[\s\S]*?<\/ref>/gi, "")}`.replace(/\([^)]*\)/g, ""))
    .join(" | ");
  if (/\bFBS\b|Bowl Subdivision|Division I-A\b/i.test(fields)) return "FBS";
  if (/\bFCS\b|Championship Subdivision|Division I-AA\b/i.test(fields)) return "FCS";
  if (/Division III\b|\bD-?III\b/i.test(fields)) return "D3";
  if (/Division II\b|\bD-?II\b/i.test(fields)) return "D2";
  if (/\bNAIA\b/i.test(fields)) return "NAIA";
  if (/NJCAA|junior college|\bJUCO\b|community college|CCCAA/i.test(fields)) return "JUCO";
  return null;
}

const STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};

/** "Lubbock, Texas, U.S." → { city: "Lubbock", state: "TX" } */
export function locationFrom(raw: string | undefined): { city: string; state: string } {
  const parts = cleanWiki(raw ?? "").replace(/\([^)]*\)/g, "").split(",").map((p) => p.trim()).filter((p) => p && !/^(U\.?S\.?A?\.?|United States)$/i.test(p));
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]!.toLowerCase().replace(/\./g, "");
    const abbr = STATES[p] ?? (Object.values(STATES).includes(p.toUpperCase()) ? p.toUpperCase() : undefined);
    if (abbr) return { city: parts.slice(0, i).join(", ") || "", state: abbr };
  }
  return { city: parts[0] ?? "", state: "" };
}

const CAP_WORD = "[A-Z][\\w&'’.–-]*";
const CAP_WORDS = `${CAP_WORD}(?: ${CAP_WORD})*`;
const UNIVERSITY = new RegExp(
  "(?:represent(?:s|ed|ing)|team (?:of|for|at)|program (?:of|for|at))\\s+(?:the\\s+)?(" +
    `(?:University|College) of (?:the )?${CAP_WORDS}(?: at ${CAP_WORDS})?` +
    `|${CAP_WORDS} (?:University|College|Institute(?: of Technology)?)(?:[–-]${CAP_WORDS})?(?: of ${CAP_WORDS})?(?: at ${CAP_WORDS})?` +
    ")",
);

/** "The Texas Tech Red Raiders football program represents Texas Tech University …" → "Texas Tech University" */
export function universityFromIntro(intro: string): string {
  const raw = intro.match(UNIVERSITY)?.[1] ?? "";
  // Stop at the end of the sentence ("University of Houston. The Cougars…"), but keep "St. Louis".
  return raw.split(/(?<!\bSt)\.\s/)[0]!.replace(/[.,]+$/, "").trim();
}

/** "Texas Tech Red Raiders football" → "Texas Tech Red Raiders" */
export function teamFromTitle(title: string): string {
  return title.replace(/\s+football(\s+program)?$/i, "").trim();
}

/** Keep likely college football program article titles. */
export function isProgramTitle(title: string): boolean {
  return /\bfootball\b/i.test(title)
    && !/^\d{4}/.test(title)
    && !/\(/.test(title)
    && !/\b(season|seasons|team|bowl|game|rivalry|list of|statistical|leaders|records|conference|league|high school|association|award|coaches|players|venues|history of|NFL|CFL|XFL|USFL|arena|scandal|controversy|incident|riot|crash|strike)\b/i.test(title.replace(/\s+football(\s+program)?$/i, ""));
}

// ---------------------------------------------------------------------------
// Official athletics staff pages
// ---------------------------------------------------------------------------

const EMAIL = /^[^\s@<>()"',;:]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/;
// Staff titles. Position words only in the plural/unit form coaches use ("Defensive Line", "Cornerbacks"),
// so player cards ("Defensive Lineman", "Wide Receiver") on roster pages are not read as staff.
const COACH_TITLE = /coach|coordinator|director|recruit|analyst|quality control|assistant|personnel|operations|strength|special teams|graduate|chief of staff|general manager|\b(?:line|backs|receivers|ends|linebackers|safeties|corners|cornerbacks|secondary|quarterbacks|specialists)\b/i;
/** Player bio details: a card with these is a player, not staff. */
const PLAYER_CARD = /\b(height|weight|hometown|academic year|last school)\b|\d+'\s*\d+(?:"|'')|\d+\s*lbs\b/i;
const NOT_A_NAME = /\b(coach(es|ing)?|staff|email|phone|name|title|position|directory|roster|football|view|bio|more|full|biography|contact|schedule|news|line|lines|coordinator|assistant|associate|special|teams?|offensive|defensive|offense|defense|director|backs|receivers|ends|safeties|quarterbacks|linebackers|cornerbacks|secondary|recruiting|operations|analyst|strength|conditioning|graduate|head|manager|video|equipment|personnel|player|development|sports|athletics|university|college|department|administration|support|trainer|nutrition|scouting|game|passing|run|kickers|specialists)\b/i;

/** Decodes Cloudflare's "email protection" encoding (the address is on the page, just obfuscated). */
export function decodeCfEmail(hex: string): string {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length < 4) return "";
  const key = parseInt(hex.slice(0, 2), 16);
  let out = "";
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return out;
}

function textOf(el: HTMLElement | null | undefined): string {
  if (!el) return "";
  return el.text.replace(/&nbsp;| /g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim();
}

/** Text with a space between every text node, so adjacent cells don't run together. */
function spacedText(el: HTMLElement): string {
  const parts: string[] = [];
  const walk = (n: Node) => {
    if (n instanceof HTMLElement) n.childNodes.forEach(walk);
    else parts.push(n.rawText);
  };
  walk(el);
  return parts.join(" ").replace(/\s+/g, " ");
}

function emailIn(el: HTMLElement): string {
  for (const a of el.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href") ?? "";
    if (/^mailto:/i.test(href)) {
      const addr = decodeURIComponent(href.replace(/^mailto:/i, "").split("?")[0] ?? "").trim();
      if (EMAIL.test(addr)) return addr.toLowerCase();
    }
    const cf = href.match(/email-protection#([0-9a-f]+)/i);
    if (cf) {
      const addr = decodeCfEmail(cf[1]!);
      if (EMAIL.test(addr)) return addr.toLowerCase();
    }
  }
  for (const n of el.querySelectorAll("[data-cfemail]")) {
    const addr = decodeCfEmail(n.getAttribute("data-cfemail") ?? "");
    if (EMAIL.test(addr)) return addr.toLowerCase();
  }
  const m = spacedText(el).match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/);
  return m && EMAIL.test(m[0]) ? m[0].toLowerCase() : "";
}

function phoneIn(el: HTMLElement): string {
  const tel = el.querySelector('a[href^="tel:"]')?.getAttribute("href")?.replace(/^tel:/i, "");
  const m = (tel && PHONE.test(tel) ? tel : spacedText(el)).match(PHONE);
  return m ? m[0].trim() : "";
}

function xIn(el: HTMLElement): string {
  for (const a of el.querySelectorAll("a[href]")) {
    const m = (a.getAttribute("href") ?? "").match(/^https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/(?:#!\/)?@?([A-Za-z0-9_]{1,15})\/?(?:\?.*)?$/i);
    if (m && !/^(share|intent|home|search|hashtag|i)$/i.test(m[1]!)) return m[1]!;
  }
  return "";
}

function profileIn(el: HTMLElement, base: URL): string {
  for (const a of el.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href") ?? "";
    if (!href || /^(mailto|tel|javascript):|^#/i.test(href) || /email-protection/.test(href)) continue;
    try {
      const u = new URL(href, base);
      if (u.hostname === base.hostname && /coach|staff|roster/i.test(u.pathname)) return u.toString();
    } catch { /* ignore */ }
  }
  return "";
}

/** Tidy a person's name. Returns "" when it does not look like a name. */
export function cleanName(raw: string): string {
  let s = raw.replace(/\s+/g, " ").replace(/^(coach|dr\.?)\s+/i, "").replace(/\s*\(.*?\)\s*/g, " ").trim();
  const comma = s.match(/^([A-Za-z'’.-]+(?: (?:Jr\.?|Sr\.?|II|III|IV))?), ([A-Za-z'’. -]+)$/);
  if (comma && !/^(Jr|Sr|II|III|IV)\.?$/i.test(comma[2]!.trim())) s = `${comma[2]!.trim()} ${comma[1]!.trim()}`;
  const words = s.split(" ");
  if (words.length < 2 || words.length > 5 || s.length > 48) return "";
  if (!/^[A-Za-zÀ-ÿ'’.\- ]+$/.test(s) || NOT_A_NAME.test(s)) return "";
  if (!words.every((w) => /^[A-ZÀ-Ý'’]/.test(w) || /^(de|la|van|von|da|del|le|di|mc|jr\.?|sr\.?)$/i.test(w))) return "";
  return s;
}

function cleanTitle(raw: string): string {
  const s = raw.replace(/\s+/g, " ").replace(/\s*[/|,–-]\s*football$/i, "").replace(/^[\s,|•·-]+|[\s,|•·-]+$/g, "").trim();
  return s.length >= 3 && s.length <= 100 && /[a-z]/i.test(s) && !s.includes("@") && !PLAYER_CARD.test(s) ? s : "";
}

interface RawCoach { name: string; title: string; email: string; phone: string; profileUrl: string; x: string }

function fromTables(root: HTMLElement, base: URL, footballOnly: boolean): RawCoach[] {
  const out: RawCoach[] = [];
  for (const table of root.querySelectorAll("table")) {
    const headerCells = table.querySelectorAll("thead th, thead td");
    const headers = headerCells.map((h) => textOf(h).toLowerCase());
    const col = (re: RegExp) => headers.findIndex((h) => re.test(h));
    let nameIdx = col(/name/);
    let titleIdx = col(/title|position/);
    const phoneIdx = col(/phone/);
    if (nameIdx < 0) nameIdx = 0;
    if (titleIdx < 0) titleIdx = nameIdx === 0 ? 1 : 0;
    let inFootball = !footballOnly;
    for (const tr of table.querySelectorAll("tr")) {
      if (tr.parentNode && (tr.parentNode as HTMLElement).rawTagName?.toLowerCase() === "thead") continue;
      const cells = tr.childNodes.filter((n): n is HTMLElement => n instanceof HTMLElement && /^(td|th)$/i.test(n.rawTagName ?? ""));
      if (!cells.length) continue;
      const rowText = textOf(tr);
      if (cells.length === 1 || cells.some((c) => Number(c.getAttribute("colspan") ?? 1) >= 2)) {
        if (footballOnly) inFootball = /football/i.test(rowText);
        continue;
      }
      if (!inFootball) continue;
      let name = cleanName(textOf(cells[nameIdx]));
      let title = cleanTitle(textOf(cells[titleIdx]));
      let nameCell = cells[nameIdx];
      if (!name || !title || !COACH_TITLE.test(title)) {
        // No usable header: take the first cell that reads as a name and the next that reads as a coaching title.
        const ni = cells.findIndex((c) => !!cleanName(textOf(c)));
        const ti = ni < 0 ? -1 : cells.findIndex((c, i) => i > ni && COACH_TITLE.test(cleanTitle(textOf(c))));
        if (ni < 0 || ti < 0) continue;
        name = cleanName(textOf(cells[ni]));
        title = cleanTitle(textOf(cells[ti]));
        nameCell = cells[ni];
      }
      out.push({
        name, title,
        email: emailIn(tr),
        phone: phoneIdx >= 0 && cells[phoneIdx] ? (textOf(cells[phoneIdx]).match(PHONE)?.[0] ?? "") : phoneIn(tr),
        profileUrl: profileIn(nameCell ?? tr, base),
        x: xIn(tr),
      });
    }
  }
  return out;
}

const CARD_SELECTORS = [
  ".s-person-card", ".sidearm-roster-coach", ".sidearm-coaches-coach", ".sidearm-staff-member",
  '[class*="person-card"]', '[class*="coach-card"]', '[class*="staff-card"]', '[class*="coaches-card"]',
  '[class*="roster-staff"]', '[class*="staff-member"]', '[class*="coach-item"]', '[class*="staff-item"]',
  '[class*="coaches"] .card', // PrestoSports
];

function fromCards(root: HTMLElement, base: URL): RawCoach[] {
  const seen = new Set<HTMLElement>();
  const cards: HTMLElement[] = [];
  for (const sel of CARD_SELECTORS) {
    for (const el of root.querySelectorAll(sel)) {
      if (seen.has(el)) continue;
      seen.add(el);
      cards.push(el);
    }
  }
  // Keep the outermost match only.
  const outer = cards.filter((el) => {
    let p = el.parentNode as HTMLElement | null;
    while (p) { if (seen.has(p)) return false; p = p.parentNode as HTMLElement | null; }
    return true;
  });
  const out: RawCoach[] = [];
  for (const card of outer) {
    // The first element that reads as a name, then the first other element that reads as a staff title.
    // (Class names vary: "card-title" holds the name on PrestoSports, "position-relative" is layout.)
    const nameEl = card.querySelectorAll('[class*="personal-single-line"], [class*="name"]:not([class*="username"]), .card-title, h2, h3, h4, h5, strong, a')
      .find((el) => !!cleanName(textOf(el)));
    const name = cleanName(textOf(nameEl));
    if (PLAYER_CARD.test(textOf(card))) continue;
    const titleEl = card.querySelectorAll('[class*="position"]:not([class*="position-relative"]):not([class*="position-absolute"]), [class*="title"], [class*="role"], [class*="job"], .card-text')
      .find((el) => el !== nameEl && !el.querySelector('[class*="personal-single-line"]') && COACH_TITLE.test(cleanTitle(textOf(el))) && !(name && textOf(el).includes(name)));
    const title = cleanTitle(textOf(titleEl));
    if (!name || !title || !COACH_TITLE.test(title)) continue;
    out.push({ name, title, email: emailIn(card), phone: phoneIn(card), profileUrl: profileIn(card, base), x: xIn(card) });
  }
  return out;
}

function fromJsonLd(root: HTMLElement): RawCoach[] {
  const out: RawCoach[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    const o = node as Record<string, unknown>;
    const type = Array.isArray(o["@type"]) ? (o["@type"] as unknown[]).join(" ") : String(o["@type"] ?? "");
    if (/Person/.test(type) && typeof o.name === "string") {
      const name = cleanName(o.name);
      const title = cleanTitle(String(o.jobTitle ?? ""));
      const email = String(o.email ?? "").replace(/^mailto:/i, "").toLowerCase();
      if (name && title && COACH_TITLE.test(title)) out.push({ name, title, email: EMAIL.test(email) ? email : "", phone: String(o.telephone ?? "").match(PHONE)?.[0] ?? "", profileUrl: typeof o.url === "string" ? o.url : "", x: "" });
    }
    for (const v of Object.values(o)) if (v && typeof v === "object") visit(v);
  };
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    try { visit(JSON.parse(s.text)); } catch { /* ignore bad JSON */ }
  }
  return out;
}

/**
 * Reads coaches from an official staff page. `footballOnly` is for whole-
 * department staff directories: only rows under a Football heading count.
 */
export function extractCoaches(html: string, pageUrl: string, opts: { footballOnly?: boolean } = {}): FoundCoach[] {
  const base = new URL(pageUrl);
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: false, noscript: false, pre: true } });
  const raw = [...fromTables(root, base, !!opts.footballOnly), ...(opts.footballOnly ? [] : fromCards(root, base)), ...fromJsonLd(root)];
  const byName = new Map<string, RawCoach>();
  for (const r of raw) {
    const key = r.name.toLowerCase().replace(/[^a-z]/g, "");
    const prev = byName.get(key);
    if (!prev) { byName.set(key, { ...r }); continue; }
    prev.email ||= r.email;
    prev.phone ||= r.phone;
    prev.profileUrl ||= r.profileUrl;
    prev.x ||= r.x;
    if (r.title.length > prev.title.length && r.title.length < 120) prev.title = r.title;
  }
  return [...byName.values()].slice(0, 80).map((r) => ({
    name: r.name,
    title: r.title,
    ...(r.email ? { email: r.email } : {}),
    ...(r.phone ? { phone: r.phone } : {}),
    ...(r.profileUrl ? { profileUrl: r.profileUrl } : {}),
    ...(r.x ? { x: r.x } : {}),
    roles: [],
  }));
}

// ---------------------------------------------------------------------------
// Who should this athlete email?
// ---------------------------------------------------------------------------

const OL_WORDS = /offensive line|\bo-?line\b|\bol\b|offensive tackles|offensive guards|centers/i;
const DL_WORDS = /defensive line|\bd-?line\b|\bdl\b|defensive front/i;
const LB_WORDS = /linebacker|\blbs?\b/i;
const DB_WORDS = /secondary|defensive backs|\bdbs?\b/i;
const SPEC_WORDS = /special teams/i;

/** Title patterns for each position, most specific first. */
const POSITION_MATCH: Record<string, RegExp[]> = {
  QB: [/quarterback|\bqbs?\b/i],
  RB: [/running back|\brbs?\b/i, /backfield|offensive backs/i],
  FB: [/fullback/i, /running back|\brbs?\b/i],
  WR: [/wide receiver|receivers|\bwrs?\b/i],
  TE: [/tight end|\btes?\b/i],
  OT: [OL_WORDS], OG: [OL_WORDS], C: [OL_WORDS],
  DT: [/defensive tackles|interior (?:defensive )?line/i, DL_WORDS],
  DE: [/defensive ends|\bedge\b|rush ends?/i, DL_WORDS],
  ILB: [/inside linebacker/i, LB_WORDS],
  OLB: [/outside linebacker|\bedge\b/i, LB_WORDS],
  CB: [/cornerback|corners|\bcbs?\b/i, /nickel/i, DB_WORDS],
  S: [/safet(?:y|ies)/i, DB_WORDS],
  K: [/kickers|specialists/i, SPEC_WORDS], P: [/punters|specialists/i, SPEC_WORDS], LS: [/long snap|specialists/i, SPEC_WORDS],
};
const OFFENSE: PositionGroup[] = ["QB", "RB", "WR", "TE", "OL"];
const DEFENSE: PositionGroup[] = ["DL", "LB", "CB", "S"];
const SUPPORT = /graduate assistant|\bg\.?a\.?\b|analyst|quality control|intern|student assistant|volunteer|offensive assistant|defensive assistant|special teams assistant/i;
const OFF_FIELD = /strength|conditioning|nutrition|equipment|video|operations|administration|player development|personnel|scouting|recruiting|director/i;
const RECRUITING = /recruiting|player personnel|high school (?:relations|personnel|scouting)|personnel director|director of personnel/i;

/** "Head Coach" as its own part of the title, not "Assistant Head Coach" or "Special Assistant to the Head Coach". */
function isHeadCoach(title: string): boolean {
  return title.split(/\s*(?:\/|,|&|\||;|\band\b)\s*|\s+[-–—]\s+/i).some((part) => /^(?:interim |acting )?head (?:football )?coach$/i.test(part.replace(/\s*\(.*?\)\s*/g, "").trim()));
}

/** How well a title matches the athlete's position: 0 = not at all, higher = more specific. */
function positionScore(title: string, position: string): number {
  const patterns = POSITION_MATCH[position] ?? [];
  const i = patterns.findIndex((re) => re.test(title));
  return i < 0 ? 0 : patterns.length - i;
}

/** Adds roles and orders coaches: head coach, position coach, recruiting, coordinator, everyone else. */
export function rankCoaches(coaches: FoundCoach[], position: string): { coaches: FoundCoach[]; bestIndex: number | null } {
  const group = position ? statGroupFor(position) : "ATH";
  const side = OFFENSE.includes(group) ? /offensive coordinator/i : DEFENSE.includes(group) ? /defensive coordinator/i : group === "SPEC" ? /special teams coordinator/i : null;
  const score = new Map<FoundCoach, number>();
  const withRoles = coaches.map((c) => {
    const roles: CoachRole[] = [];
    if (isHeadCoach(c.title)) roles.push("head");
    const fit = OFF_FIELD.test(c.title) && !/coach/i.test(c.title) ? 0 : positionScore(c.title, position);
    if (fit > 0) roles.push("position");
    if (side && side.test(c.title)) roles.push("coordinator");
    if (RECRUITING.test(c.title)) roles.push("recruiting");
    const out = { ...c, roles };
    score.set(out, fit);
    return out;
  });
  // Full-time position coaches beat graduate assistants and analysts.
  if (withRoles.some((c) => c.roles.includes("position") && !SUPPORT.test(c.title))) {
    for (const c of withRoles) if (SUPPORT.test(c.title)) { c.roles = c.roles.filter((r) => r !== "position"); score.set(c, 0); }
  }
  // Among position coaches, the most specific title wins ("Cornerbacks" over "Secondary"); assistants come after.
  const best = Math.max(0, ...withRoles.map((c) => score.get(c) ?? 0));
  // "Assistant Secondary Coach" is a helper; "Assistant Coach: Safeties" is the NCAA title for a full-time coach.
  const isAssistant = (t: string) => /\bassistant\b(?!\s*coach\b)/i.test(t.replace(/(?:assistant|associate) head coach/gi, ""));
  const rank = (c: FoundCoach) => (score.get(c) === best && best > 0 ? (isAssistant(c.title) ? 1 : 0) : 2);
  const weight = (c: FoundCoach) =>
    c.roles.includes("head") ? 0 : c.roles.includes("position") ? 1 + rank(c) / 10 : c.roles.includes("recruiting") ? 2 : c.roles.includes("coordinator") ? 3 : SUPPORT.test(c.title) ? 5 : 4;
  const ordered = withRoles.map((c, i) => ({ c, i })).sort((a, b) => weight(a.c) - weight(b.c) || a.i - b.i).map((x) => x.c);
  // Best first email: position coach, then an on-field recruiting coordinator,
  // then any recruiting staffer, then the side's coordinator, then the head coach.
  const preferences: ((c: FoundCoach) => boolean)[] = [
    (c) => c.roles.includes("position"),
    (c) => c.roles.includes("recruiting") && /coach|coordinator/i.test(c.title),
    (c) => c.roles.includes("recruiting"),
    (c) => c.roles.includes("coordinator"),
    (c) => c.roles.includes("head"),
  ];
  for (const test of preferences) {
    const i = ordered.findIndex(test);
    if (i >= 0) return { coaches: ordered, bestIndex: i };
  }
  return { coaches: ordered, bestIndex: null };
}

/** Fill in emails/phones from a department staff directory, matched by name. Never adds new people. */
export function mergeContactInfo(coaches: FoundCoach[], directory: FoundCoach[]): FoundCoach[] {
  const key = (n: string) => n.toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b/g, "").replace(/[^a-z]/g, "");
  const byName = new Map(directory.map((d) => [key(d.name), d]));
  return coaches.map((c) => {
    const d = byName.get(key(c.name));
    if (!d) return c;
    return { ...c, ...(c.email || !d.email ? {} : { email: d.email }), ...(c.phone || !d.phone ? {} : { phone: d.phone }), ...(c.x || !d.x ? {} : { x: d.x }) };
  });
}

/** "{{Infobox NCAA football school" → "ncaa football school" */
export function infoboxType(wikitext: string): string {
  return (wikitext.match(/\{\{\s*Infobox\s+([^|\n}]+)/i)?.[1] ?? "").trim().toLowerCase();
}

const NOT_ATHLETICS_HOST = /news|times|tribune|herald|gazette|journal|telegram|chronicle|courier|dispatch|observer|sentinel|examiner|statesman|sportsday|radio|wfaa|kens5|kxan|ksat|wikipedia|wikidata|wikimedia|espn|cbssports|sports-reference|foxsports|nbcsports|yahoo|bleacherreport|247sports|rivals|on3\.com|ncaa\.(?:com|org)|naia\.org|njcaa\.org|maxpreps|archive\.org|newspapers|google|youtube|twitter|x\.com|facebook|instagram|tiktok|apnews|nytimes|usatoday|si\.com|theathletic|reddit|imdb|bing\.com|geohack|doi\.org|jstor|worldcat|oclc|loc\.gov|nfl\.com|herosports|d3football|footballfoundation|collegefootballdata|sportsreference|cfbstats|mgoblog|sbnation|nationalchamps|fieldhousescores|wikiwand|britannica|census|nces\.ed\.gov/i;

/**
 * The school's athletics site from a page's external links: the athletics-
 * looking host that the page links to most, preferring /sports/football.
 */
export function athleticsSiteFromLinks(links: string[], schoolSite = ""): string {
  const schoolHost = safeUrl(schoolSite)?.hostname.replace(/^www\./, "") ?? "";
  const hosts = new Map<string, { count: number; football: string }>();
  for (const raw of links) {
    const u = safeUrl(raw.startsWith("//") ? `https:${raw}` : raw);
    if (!u || NOT_ATHLETICS_HOST.test(u.hostname)) continue;
    const host = u.hostname.replace(/^www\./, "");
    const ownDomain = !!schoolHost && (host === schoolHost || host.endsWith(`.${schoolHost}`));
    const looksAthletic = /athletic|sports|^go[a-z]+\.(com|org)$/i.test(host) || (ownDomain && /^\/(athletics|sports)(\/|$)/i.test(u.pathname));
    if (!looksAthletic) continue;
    const h = hosts.get(u.hostname) ?? { count: 0, football: "" };
    h.count++;
    if (!h.football && /\/sports\/(football|fball)/i.test(u.pathname)) h.football = `${u.origin}/sports/${/fball/i.test(u.pathname) ? "fball" : "football"}`;
    hosts.set(u.hostname, h);
  }
  const best = [...hosts.entries()].sort((a, b) => (b[1].football ? 1 : 0) - (a[1].football ? 1 : 0) || b[1].count - a[1].count)[0];
  if (!best) return "";
  return best[1].football || `https://${best[0]}`;
}

/** A wikilink target from an infobox field: "[[Mary Hardin–Baylor Crusaders|Crusaders]]" → "Mary Hardin–Baylor Crusaders" */
export function linkTarget(raw: string | undefined): string {
  return raw?.match(/\[\[([^|\]#]+)/)?.[1]?.trim() ?? "";
}

const STOP = new Set(["university", "college", "of", "the", "at", "and", "state", "football", "community", "junior", "a", "in", "tx", "texas"]);
const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[–—-]/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/**
 * How well a Wikipedia title matches what the athlete typed (0 to 1). Stops
 * "trinity valley" from matching an unrelated school that came up in search.
 */
export function titleMatch(query: string, title: string): number {
  const q = norm(query).split(" ").filter(Boolean);
  const t = new Set(norm(title).split(" "));
  const key = q.filter((w) => !STOP.has(w));
  const words = key.length ? key : q;
  if (!words.length) return 0;
  const hits = words.filter((w) => t.has(w) || [...t].some((x) => x.length > 3 && w.length > 3 && (x.startsWith(w) || w.startsWith(x)))).length;
  return hits / words.length;
}

/** "[[Big 12 Conference|Big 12]] {{small|champs 2014}}" → "Big 12" */
export function conferenceName(raw: string | undefined): string {
  if (!raw) return "";
  const link = raw.match(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/)?.[1];
  return (link ?? cleanWiki(raw).split(/,|\(/)[0] ?? "").trim();
}

/** "SFA" ↔ "Stephen F. Austin Lumberjacks football", "UNT" ↔ "North Texas Mean Green football", "SHSU" ↔ "Sam Houston State University". */
export function abbreviationMatch(abbr: string, title: string): boolean {
  const a = abbr.toLowerCase().replace(/[^a-z]/g, "");
  const words = norm(title).split(" ").filter((w) => w && w !== "football");
  if (words.includes(a)) return true;
  const initials = words.map((w) => w[0]).join("");
  return [a, a.replace(/^u/, ""), a.replace(/u$/, ""), a.replace(/^u|u$/g, "")].some((v) => v.length >= 2 && initials.startsWith(v));
}
