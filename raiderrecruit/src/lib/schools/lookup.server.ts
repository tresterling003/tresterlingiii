/**
 * School lookup (server only). Finds a college football program on
 * Wikipedia, follows it to the school's official athletics site and reads the
 * current coaching staff from that site's staff page.
 *
 * Only public pages are read. No athlete data is sent anywhere: the request
 * carries just the school name the athlete typed.
 */
import { cleanWiki, divisionFrom, extractCoaches, extractInfobox, isProgramTitle, locationFrom, mergeContactInfo, rankCoaches, safeUrl, teamFromTitle, universityFromIntro, websiteFrom } from "./parse";
import type { FoundCoach, SchoolCandidate, SchoolLookupResponse } from "./types";

const UA = "Mozilla/5.0 (compatible; RecruitingStaffLookup/1.0; reads public staff directories)";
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

async function wiki(get: Fetcher, params: Record<string, string>): Promise<unknown> {
  const qs = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  const res = await get(`${WIKI}?${qs}`, "application/json");
  if (!res.ok) return null;
  try { return JSON.parse(res.text); } catch { return null; }
}

/** Program articles that match what the athlete typed. */
export async function searchPrograms(get: Fetcher, query: string): Promise<SchoolCandidate[]> {
  const data = (await wiki(get, { action: "query", list: "search", srsearch: `${query} football`, srlimit: "12", srnamespace: "0" })) as { query?: { search?: { title: string }[] } } | null;
  const titles = (data?.query?.search ?? []).map((r) => r.title).filter(isProgramTitle);
  return [...new Set(titles)].slice(0, 6).map((title) => ({ title, label: teamFromTitle(title) }));
}

interface PageInfo { title: string; wikitext: string; intro: string; wikidata: string }

async function page(get: Fetcher, title: string): Promise<PageInfo | null> {
  const data = (await wiki(get, {
    action: "query", prop: "revisions|extracts|pageprops", rvprop: "content", rvslots: "main", rvsection: "0",
    exintro: "1", explaintext: "1", exsentences: "3", ppprop: "wikibase_item", redirects: "1", titles: title,
  })) as { query?: { pages?: { title: string; missing?: boolean; extract?: string; pageprops?: { wikibase_item?: string }; revisions?: { slots?: { main?: { content?: string } } }[] }[] } } | null;
  const p = data?.query?.pages?.[0];
  if (!p || p.missing) return null;
  return { title: p.title, wikitext: p.revisions?.[0]?.slots?.main?.content ?? "", intro: p.extract ?? "", wikidata: p.pageprops?.wikibase_item ?? "" };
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
export interface LookupDebug { tried: { url: string; status: number; coaches: number }[] }

export async function lookupSchool(input: LookupInput, get: Fetcher = httpGet, debug?: LookupDebug): Promise<SchoolLookupResponse> {
  const candidates = input.title ? [] : await searchPrograms(get, input.query);
  const title = input.title ?? candidates[0]?.title;
  if (!title) return { ok: false, error: `Couldn't find a college football program called "${input.query}". Check the spelling or add it yourself.` };

  const info = await page(get, title);
  if (!info) return { ok: false, error: "That school's page couldn't be loaded. Try again in a minute.", candidates };
  const box = extractInfobox(info.wikitext);
  const sources: { label: string; url: string }[] = [{ label: "Wikipedia", url: `https://en.wikipedia.org/wiki/${encodeURIComponent(info.title.replace(/ /g, "_"))}` }];

  let website = websiteFrom(box.website ?? box.url);
  if (!website) website = await officialSite(get, info.wikidata);
  if (!website) {
    // Fall back to the athletics department article (title without "football").
    const dept = await page(get, teamFromTitle(info.title));
    if (dept) website = websiteFrom(extractInfobox(dept.wikitext).website) || (await officialSite(get, dept.wikidata));
  }

  const { city, state } = locationFrom(box.location ?? box.city);
  const school = {
    name: universityFromIntro(info.intro) || teamFromTitle(info.title),
    program: info.title,
    division: divisionFrom(box),
    conference: cleanWiki(box.conference ?? "").replace(/\s*\(.*\)$/, ""),
    city,
    state,
    website,
  };
  const wikiHeadCoach = cleanWiki(box.head_coach ?? box.headcoach ?? "").split(",")[0]?.replace(/\s*\(.*$/, "").trim() ?? "";

  // Read the official staff page. Try the likely URLs together and keep the best one.
  const notes: string[] = [];
  let coaches: FoundCoach[] = [];
  let staffUrl = "";
  const pages = staffPageCandidates(website);
  for (let i = 0; i < pages.length && !coaches.length; i += 3) {
    const batch = pages.slice(i, i + 3);
    const results = await Promise.all(batch.map(async (c) => {
      const res = await get(c.url);
      const found = res.ok && res.text ? extractCoaches(res.text, res.url, { footballOnly: c.footballOnly }) : [];
      debug?.tried.push({ url: c.url, status: res.status, coaches: found.length });
      return { url: res.url, found };
    }));
    const best = results.sort((a, b) => b.found.length - a.found.length)[0];
    if (best && best.found.length >= 2) { coaches = best.found; staffUrl = best.url; }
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
