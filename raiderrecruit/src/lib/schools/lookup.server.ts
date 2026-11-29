/**
 * School lookup (server only). Finds a college football program on
 * Wikipedia, follows it to the school's official athletics site and reads the
 * current coaching staff from that site's staff page.
 *
 * Only public pages are read. No athlete data is sent anywhere: the request
 * carries just the school name the athlete typed.
 */
import {
  abbreviationMatch, athleticsSiteFromLinks, cleanWiki, conferenceName, divisionFrom, extractCoaches, extractInfobox, infoboxType, isProgramTitle, linkTarget,
  locationFrom, mergeContactInfo, rankCoaches, safeUrl, teamFromTitle, titleMatch, universityFromIntro, websiteFrom,
} from "./parse";
import type { FoundCoach, SchoolCandidate, SchoolLookupResponse } from "./types";

// Wikimedia asks automated clients to identify themselves with a way to reach the operator.
const UA = "RecruitingStaffLookup/1.0 (+https://raiderrecruit.vercel.app; reads public college staff directories)";
const WIKI = "https://en.wikipedia.org/w/api.php";

export interface FetchResult { ok: boolean; status: number; url: string; text: string }
export type Fetcher = (url: string, accept?: string) => Promise<FetchResult>;

export const httpGet: Fetcher = async (url, accept = "text/html,application/xhtml+xml") => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept, "accept-language": "en-US,en;q=0.8" }, redirect: "follow", signal: ctrl.signal, cache: "no-store" });
    const text = res.ok ? (await res.text()).slice(0, 4_000_000) : "";
    return { ok: res.ok, status: res.status, url: res.url || url, text };
  } catch {
    return { ok: false, status: 0, url, text: "" };
  } finally {
    clearTimeout(timer);
  }
};

async function wiki(get: Fetcher, params: Record<string, string>, debug?: LookupDebug): Promise<unknown> {
  const qs = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 500 * attempt));
    const res = await get(`${WIKI}?${qs}`, "application/json");
    if (!res.ok) { debug?.steps?.push(`wikipedia ${params.list ?? params.prop ?? "?"}: HTTP ${res.status}`); continue; }
    try {
      const json = JSON.parse(res.text) as { error?: unknown };
      if (!json.error) return json;
    } catch { /* retry */ }
  }
  return null;
}

/** Wikipedia search, with the REST search endpoint as a backup when the action API is busy. */
async function wikiSearch(get: Fetcher, q: string, limit: number, debug?: LookupDebug): Promise<{ query?: { search?: { title: string }[] } } | null> {
  const data = (await wiki(get, { action: "query", list: "search", srsearch: q, srlimit: String(limit), srnamespace: "0" }, debug)) as { query?: { search?: { title: string }[] } } | null;
  if (data) return data;
  const res = await get(`https://en.wikipedia.org/w/rest.php/v1/search/page?${new URLSearchParams({ q, limit: String(limit) })}`, "application/json");
  if (!res.ok) { debug?.steps?.push(`wikipedia rest search: HTTP ${res.status}`); return null; }
  try {
    const json = JSON.parse(res.text) as { pages?: { title: string }[] };
    return { query: { search: (json.pages ?? []).map((p) => ({ title: p.title })) } };
  } catch {
    return null;
  }
}

/** Does a Wikipedia title match what was typed? Short all-letter queries are treated as abbreviations. */
function matchesQuery(query: string, title: string): boolean {
  const compact = query.replace(/[\s.]+/g, "");
  if (/^[a-z]{2,5}$/i.test(compact) && !/\s/.test(query.trim())) return abbreviationMatch(compact, title) || titleMatch(query, title) >= 0.5;
  return titleMatch(query, title) >= 0.5;
}

/** Program articles that match what the athlete typed. */
export async function searchPrograms(get: Fetcher, query: string, debug?: LookupDebug): Promise<SchoolCandidate[]> {
  const data = await wikiSearch(get, `${query} football`, 12, debug);
  debug?.steps?.push(`search "${query} football": ${data ? (data.query?.search ?? []).map((r) => r.title).join(" ; ") : "FAILED"}`);
  const titles = (data?.query?.search ?? []).map((r) => r.title).filter(isProgramTitle);
  // Keep programs whose name matches what was typed. A short abbreviation ("UNT", "SFA")
  // can't be checked by words, so trust Wikipedia's top program result for those.
  const relevant = titles.filter((t) => matchesQuery(query, t));
  return [...new Set(relevant)].slice(0, 6).map((title) => ({ title, label: teamFromTitle(title) }));
}

interface PageInfo { title: string; wikitext: string; intro: string; wikidata: string; links: string[]; box: Record<string, string>; type: string }

async function page(get: Fetcher, title: string): Promise<PageInfo | null> {
  const data = (await wiki(get, {
    action: "query", prop: "revisions|extracts|pageprops|extlinks", rvprop: "content", rvslots: "main", rvsection: "0",
    exintro: "1", explaintext: "1", exsentences: "3", ppprop: "wikibase_item", ellimit: "300", redirects: "1", titles: title,
  })) as { query?: { pages?: { title: string; missing?: boolean; extract?: string; pageprops?: { wikibase_item?: string }; extlinks?: { url: string }[]; revisions?: { slots?: { main?: { content?: string } } }[] }[] } } | null;
  const p = data?.query?.pages?.[0];
  if (!p || p.missing) return null;
  const wikitext = p.revisions?.[0]?.slots?.main?.content ?? "";
  return {
    title: p.title, wikitext, intro: p.extract ?? "", wikidata: p.pageprops?.wikibase_item ?? "",
    links: (p.extlinks ?? []).map((l) => l.url), box: extractInfobox(wikitext), type: infoboxType(wikitext),
  };
}

const ATHLETICS_TYPE = /college athletics|ncaa football school|college sports team|sports team|athletic/;
// Colleges only: "Infobox school" is for K-12 schools.
const SCHOOL_TYPE = /university|college|institute/;

/**
 * When there is no football article (common for D2, D3, NAIA and JUCO), find
 * the school's athletics or university article instead.
 */
async function findSchoolPage(get: Fetcher, query: string, debug?: LookupDebug): Promise<PageInfo | null> {
  const data = await wikiSearch(get, query, 8, debug);
  debug?.steps?.push(`search "${query}": ${data ? (data.query?.search ?? []).map((r) => r.title).join(" ; ") : "FAILED"}`);
  const titles = (data?.query?.search ?? []).map((r) => r.title)
    .filter((t) => !/^\d{4}|list of|disambiguation|season|high school|ISD\b/i.test(t) && matchesQuery(query, t)).slice(0, 3);
  let fallback: PageInfo | null = null;
  for (const t of titles) {
    const info = await page(get, t);
    debug?.steps?.push(`page "${t}": ${info ? `infobox "${info.type}"` : "FAILED"}`);
    if (!info) continue;
    if (ATHLETICS_TYPE.test(info.type)) return info;
    if (!fallback && SCHOOL_TYPE.test(info.type)) fallback = info;
  }
  return fallback;
}

/** A university article's link to its athletics article, e.g. its sports nickname. */
function athleticsArticle(box: Record<string, string>): string {
  for (const key of ["sports_nickname", "nickname", "athletics_nickname", "athletics", "sports_teams"]) {
    const links = [...(box[key] ?? "").matchAll(/\[\[([^|\]#]+)/g)].map((m) => m[1]!.trim());
    const hit = links.find((l) => !/NCAA|NAIA|NJCAA|CCCAA|USCAA|Conference|Division|Association|League|Athletic Conference/i.test(l));
    if (hit) return hit;
  }
  return linkTarget(undefined);
}

async function officialSite(get: Fetcher, qid: string): Promise<string> {
  if (!/^Q\d+$/.test(qid)) return "";
  const res = await get(`https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${qid}&property=P856&format=json`, "application/json");
  if (!res.ok) return "";
  try {
    const json = JSON.parse(res.text) as { claims?: { P856?: { mainsnak?: { datavalue?: { value?: string } } }[] } };
    const url = json.claims?.P856?.[0]?.mainsnak?.datavalue?.value ?? "";
    return safeUrl(url) ? url : "";
  } catch {
    return "";
  }
}

/** Staff pages to try, in order, for the common athletics site platforms. */
export function staffPageCandidates(site: string): { url: string; footballOnly: boolean }[] {
  const u = safeUrl(site);
  if (!u) return [];
  const origin = u.origin;
  const out = [
    { url: `${origin}/sports/football/coaches`, footballOnly: false },
    { url: `${origin}/sports/football/roster/coaches`, footballOnly: false },
    { url: `${origin}/sports/football/roster`, footballOnly: false },
    { url: `${origin}/sports/fball/coaches/index`, footballOnly: false },
    { url: `${origin}/sports/fball/coaches`, footballOnly: false },
    { url: `${origin}/staff-directory`, footballOnly: true },
    { url: `${origin}/staff.aspx`, footballOnly: true },
  ];
  // A site path that already points at football (e.g. /sports/football) gets tried as given too.
  if (/football|fball/i.test(u.pathname)) out.splice(2, 0, { url: `${origin}${u.pathname.replace(/\/$/, "")}/coaches`, footballOnly: false });
  return out.filter((c, i, all) => all.findIndex((x) => x.url === c.url) === i);
}

export interface LookupInput { query: string; title?: string; position: string; today: string }
export interface LookupDebug { tried: { url: string; status: number; coaches: number }[]; steps?: string[]; snippets?: Record<string, string> }

export async function lookupSchool(input: LookupInput, get: Fetcher = httpGet, debug?: LookupDebug): Promise<SchoolLookupResponse> {
  const candidates = input.title ? [] : await searchPrograms(get, input.query, debug);
  const title = input.title ?? candidates[0]?.title;
  let info = title ? await page(get, title) : null;
  debug?.steps?.push(`program page "${title ?? "-"}": ${info ? `infobox "${info.type}"` : "none"}`);
  if (!info && !input.title) info = await findSchoolPage(get, input.query, debug);
  if (!info) return { ok: false, error: `Couldn't find a college called "${input.query}". Check the spelling or add it yourself.`, candidates };

  // Gather the program article, the athletics department article and the university article where they exist.
  const pages: PageInfo[] = [info];
  const isProgram = /football/.test(info.type) || /football/i.test(info.title);
  if (!isProgram && !ATHLETICS_TYPE.test(info.type)) {
    const target = athleticsArticle(info.box);
    const dept = target ? await page(get, target) : null;
    if (dept) pages.push(dept);
  }
  const box = info.box;
  const sources: { label: string; url: string }[] = [{ label: "Wikipedia", url: `https://en.wikipedia.org/wiki/${encodeURIComponent(info.title.replace(/ /g, "_"))}` }];

  // Official athletics website: infobox, then Wikidata, then the department article, then the pages' own links.
  const athleticsPages = () => pages.filter((p) => !SCHOOL_TYPE.test(p.type) || ATHLETICS_TYPE.test(p.type) || /football/.test(p.type));
  let website = "";
  for (const p of athleticsPages()) website ||= websiteFrom(p.box.website ?? p.box.url ?? p.box.athletics_website);
  for (const p of athleticsPages()) website ||= await officialSite(get, p.wikidata);
  if (!website && isProgram) {
    const dept = await page(get, teamFromTitle(info.title));
    if (dept) {
      pages.push(dept);
      website = websiteFrom(dept.box.website ?? dept.box.url) || (await officialSite(get, dept.wikidata));
    }
  }
  if (!website) {
    const schoolSite = pages.map((p) => (SCHOOL_TYPE.test(p.type) ? websiteFrom(p.box.website) : "")).find(Boolean) ?? "";
    website = athleticsSiteFromLinks(pages.flatMap((p) => p.links), schoolSite);
  }

  const field = (key: string) => pages.map((p) => p.box[key]).find(Boolean);
  const loc = locationFrom(field("location") ?? field("city"));
  const { city, state } = loc.state ? loc : locationFrom([field("city"), field("state")].filter(Boolean).join(", "));
  const university = pages.find((p) => SCHOOL_TYPE.test(p.type) && !ATHLETICS_TYPE.test(p.type) && !/football/.test(p.type));
  const school = {
    name: universityFromIntro(info.intro) || university?.title || pages.map((p) => universityFromIntro(p.intro)).find(Boolean) || teamFromTitle(info.title),
    program: info.title,
    division: pages.map((p) => divisionFrom(p.box)).find(Boolean) ?? null,
    conference: conferenceName(field("conference")),
    city,
    state,
    website,
  };
  const wikiHeadCoach = (cleanWiki(box.head_coach ?? box.headcoach ?? "").split(",")[0]?.replace(/\s*\(.*$/, "").trim() ?? "").replace(/^(vacant|tba|tbd|none|interim)$/i, "");

  // Read the official staff page. Try the likely URLs together and keep the best one.
  const notes: string[] = [];
  let coaches: FoundCoach[] = [];
  let staffUrl = "";
  const staffPages = staffPageCandidates(website);
  for (let i = 0; i < staffPages.length && !coaches.length; i += 3) {
    const batch = staffPages.slice(i, i + 3);
    const results = await Promise.all(batch.map(async (c) => {
      const res = await get(c.url);
      const found = res.ok && res.text ? extractCoaches(res.text, res.url, { footballOnly: c.footballOnly }) : [];
      debug?.tried.push({ url: c.url, status: res.status, coaches: found.length });
      if (debug?.snippets && res.ok && !found.length) {
        const full = res.text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/gi, "");
        const html = full.slice(Math.max(0, full.search(/<body/i)));
        const at = html.search(/head coach/i);
        if (at >= 0) debug.snippets[c.url] = html.slice(Math.max(0, at - 2500), at + 1500).replace(/\s+/g, " ");
      }
      return { url: res.url, found };
    }));
    const most = Math.max(...results.map((r) => r.found.length));
    const best = results.find((r) => r.found.length >= Math.max(2, most * 0.67));
    if (best) { coaches = best.found; staffUrl = best.url; }
  }

  // Many coaches pages hide emails but the department staff directory lists them.
  if (coaches.length && coaches.filter((c) => c.email).length < coaches.length / 2) {
    const origin = safeUrl(staffUrl)?.origin;
    for (const path of origin ? ["/staff-directory", "/staff.aspx"] : []) {
      const res = await get(`${origin}${path}`);
      const directory = res.ok && res.text ? extractCoaches(res.text, res.url, { footballOnly: true }) : [];
      debug?.tried.push({ url: `${origin}${path}`, status: res.status, coaches: directory.length });
      if (!directory.length) continue;
      const before = coaches.filter((c) => c.email).length;
      coaches = mergeContactInfo(coaches, directory);
      if (coaches.filter((c) => c.email).length > before) sources.push({ label: "Official staff directory", url: res.url });
      break;
    }
  }

  if (staffUrl) sources.splice(1, 0, { label: "Official staff page", url: staffUrl });
  else if (website) sources.push({ label: "Official athletics site", url: website });

  if (!website) notes.push("We couldn't find the official athletics website.");
  else if (!coaches.length) notes.push("We couldn't read the coaching staff from the official site. Open it to find your position coach, then add them below.");
  if (wikiHeadCoach && !coaches.length) {
    coaches = [{ name: wikiHeadCoach, title: "Head Coach (from Wikipedia)", roles: [] }];
  } else if (wikiHeadCoach && coaches.length && !coaches.some((c) => c.name.toLowerCase().includes(wikiHeadCoach.split(" ").pop()!.toLowerCase()))) {
    notes.push(`Wikipedia lists ${wikiHeadCoach} as head coach, but the official site doesn't. There may have been a coaching change. Trust the official site.`);
  }
  const counts = new Map<string, number>();
  for (const c of coaches) if (c.email && /coach|coordinator/i.test(c.title) && !/strength|equipment|video|nutrition/i.test(c.title)) counts.set(c.email, (counts.get(c.email) ?? 0) + 1);
  const shared = [...counts.entries()].find(([, n]) => n >= 3)?.[0];
  if (shared) notes.push(`Coaches here share one recruiting inbox (${shared}). Start with "Coach [last name]," so it reaches the right person.`);
  if (coaches.length && !coaches.some((c) => c.email)) notes.push("The official site doesn't list coach emails. Use the recruiting questionnaire or X DMs, or ask your coordinator.");

  const ranked = rankCoaches(coaches, input.position);
  return {
    ok: true,
    query: input.query,
    school,
    coaches: ranked.coaches.slice(0, 40),
    bestIndex: ranked.bestIndex !== null && ranked.bestIndex < 40 ? ranked.bestIndex : null,
    sources,
    notes,
    candidates: candidates.filter((c) => c.title !== info.title).slice(0, 4),
    checkedAt: input.today,
  };
}
