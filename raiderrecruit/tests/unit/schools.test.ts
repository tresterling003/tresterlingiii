import { describe, expect, it } from "vitest";
import { lookupSchool, staffPageCandidates, type Fetcher } from "@/lib/schools/lookup.server";
import { abbreviationMatch, athleticsSiteFromLinks, titleMatch, cleanName, decodeCfEmail, divisionFrom, extractCoaches, extractInfobox, isProgramTitle, locationFrom, rankCoaches, safeUrl, universityFromIntro, websiteFrom } from "@/lib/schools/parse";

// Fictional fixtures shaped like real pages. No real coaches.
const WIKITEXT = `{{Short description|College football team}}
{{Infobox NCAA football school
| name = Sample State Mustangs football
| logo = Sample logo.svg
| current = 2026 Sample State Mustangs football team
| head_coach = [[Pat Example]]<ref>{{cite web|url=https://x.example|title=Hire}}</ref>
| hc_start = 2023
| stadium = [[Example Field]]
| location = [[Lubbock, Texas]], U.S.
| ncaa_division = [[NCAA Division I|Division I]]
| ncaa_subdivision = [[NCAA Division I Football Bowl Subdivision|FBS]]
| conference = [[Big 12 Conference|Big 12]]
| past_conferences = [[Southwest Conference|SWC]] (1956–1995)
| website = {{URL|samplestate.example.com/sports/football}}
}}
The '''Sample State Mustangs football''' program represents Sample State University.`;

const SIDEARM_TABLE = `<html><body>
<table class="sidearm-table">
 <thead><tr><th>Name</th><th>Title</th><th>Phone</th><th>Email</th></tr></thead>
 <tbody>
  <tr><th scope="row"><a href="/sports/football/roster/coaches/pat-example/1">Pat Example</a></th><td>Head Coach</td><td>806-555-0100</td><td><a href="mailto:pat.example@samplestate.example">Email</a></td></tr>
  <tr><th scope="row"><a href="/sports/football/roster/coaches/jo-sample/2">Jo Sample</a></th><td>Wide Receivers</td><td></td><td><a href="mailto:jo.sample@samplestate.example">Email</a></td></tr>
  <tr><th scope="row"><a href="/coaches/3">Chris Demo</a></th><td>Offensive Coordinator / Quarterbacks</td><td></td><td></td></tr>
  <tr><th scope="row">Lee Placeholder</th><td>Assistant Head Coach / Recruiting Coordinator / Safeties</td><td></td><td><a href="/cdn-cgi/l/email-protection#${cfEncode("lee@samplestate.example")}">[email protected]</a></td></tr>
  <tr><th scope="row">Sam Tester</th><td>Offensive Analyst - Wide Receivers</td><td></td><td></td></tr>
  <tr><th scope="row">Morgan Ops</th><td>Director of Recruiting Operations</td><td></td><td></td></tr>
 </tbody>
</table></body></html>`;

const CARDS = `<div class="roster">
 <div class="s-person-card"><a href="/sports/football/roster/coaches/alex-card/9"><h3 class="s-person-details__personal-single-line">Alex Card</h3></a>
  <div class="s-person-details__position">Defensive Line</div><a href="https://x.com/CoachCardEx">X</a></div>
 <div class="s-person-card"><h3 class="s-person-details__personal-single-line">Riley Example</h3><div class="s-person-details__position">Linebackers</div></div>
</div>`;

const DIRECTORY = `<table><tbody>
 <tr><th colspan="4">Baseball</th></tr>
 <tr><td>Bo Diamond</td><td>Head Coach</td><td>bo@x.example</td><td></td></tr>
 <tr><th colspan="4">Football</th></tr>
 <tr><td>Jamie Gridiron</td><td>Head Coach</td><td>jamie@x.example</td><td></td></tr>
 <tr><td>Taylor Endzone</td><td>Defensive Backs</td><td>taylor@x.example</td><td></td></tr>
 <tr><th colspan="4">Golf</th></tr>
 <tr><td>Par Putter</td><td>Head Coach</td><td></td><td></td></tr>
</tbody></table>`;

function cfEncode(email: string): string {
  const key = 0x2a;
  return key.toString(16) + [...email].map((ch) => (ch.charCodeAt(0) ^ key).toString(16).padStart(2, "0")).join("");
}

describe("wikipedia parsing", () => {
  const box = extractInfobox(WIKITEXT);
  it("reads infobox fields", () => {
    expect(box.head_coach).toContain("Pat Example");
    expect(websiteFrom(box.website)).toBe("https://samplestate.example.com/sports/football");
    expect(divisionFrom(box)).toBe("FBS");
    expect(locationFrom(box.location)).toEqual({ city: "Lubbock", state: "TX" });
  });
  it("finds the university in the intro", () => {
    expect(universityFromIntro("The Sample State Mustangs football program represents Sample State University. They play in the Big 12.")).toBe("Sample State University");
    expect(universityFromIntro("The Example Longhorns football program represents the University of Example at Austin in college football.")).toBe("University of Example at Austin");
    expect(universityFromIntro("The Houston Cougars football team represents the University of Houston. The Cougars compete in the Big 12.")).toBe("University of Houston");
    expect(universityFromIntro("The Sample Bears football team represents Saint Sample University in St. Louis. The Bears play in D3.")).toBe("Saint Sample University");
  });
  it("maps divisions", () => {
    expect(divisionFrom({ ncaa_division: "[[NCAA Division III|Division III]]" })).toBe("D3");
    expect(divisionFrom({ ncaa_division: "Division II" })).toBe("D2");
    expect(divisionFrom({ association: "[[National Association of Intercollegiate Athletics|NAIA]]" })).toBe("NAIA");
    expect(divisionFrom({ conference: "[[Southwest Junior College Football Conference|SWJCFC]]", association: "NJCAA" })).toBe("JUCO");
    expect(divisionFrom({ ncaa_division: "Division I", conference: "[[Southland Conference]]" })).toBe("FCS");
    expect(divisionFrom({})).toBeNull();
    // The current conference beats stray mentions elsewhere in the infobox.
    expect(divisionFrom({ conference: "[[Lone Star Conference]]", national_titles: "NAIA (1978)" })).toBe("D2");
    expect(divisionFrom({ conference: "[[Great American Conference]]" })).toBe("D2");
    expect(divisionFrom({ conference: "[[American Southwest Conference|ASC]]" })).toBe("D3");
  });
  it("keeps program articles only", () => {
    expect(isProgramTitle("Sample State Mustangs football")).toBe(true);
    expect(isProgramTitle("2025 Sample State Mustangs football team")).toBe(false);
    expect(isProgramTitle("List of Sample State Mustangs football seasons")).toBe(false);
    expect(isProgramTitle("Sample Bowl")).toBe(false);
  });
  it("only allows public web addresses", () => {
    expect(safeUrl("https://samplestate.example.com")).not.toBeNull();
    expect(safeUrl("http://127.0.0.1/admin")).toBeNull();
    expect(safeUrl("http://localhost:3000")).toBeNull();
    expect(safeUrl("file:///etc/passwd")).toBeNull();
  });
});

describe("staff page parsing", () => {
  it("reads a Sidearm-style coaches table", () => {
    const coaches = extractCoaches(SIDEARM_TABLE, "https://samplestate.example.com/sports/football/coaches");
    expect(coaches.map((c) => c.name)).toEqual(["Pat Example", "Jo Sample", "Chris Demo", "Lee Placeholder", "Sam Tester", "Morgan Ops"]);
    expect(coaches[0]).toMatchObject({ title: "Head Coach", email: "pat.example@samplestate.example", phone: "806-555-0100", profileUrl: "https://samplestate.example.com/sports/football/roster/coaches/pat-example/1" });
    expect(coaches[2]!.email).toBeUndefined(); // never guessed
    expect(coaches[3]!.email).toBe("lee@samplestate.example"); // decoded, it was on the page
  });
  it("reads person cards", () => {
    const coaches = extractCoaches(CARDS, "https://samplestate.example.com/sports/football/roster");
    expect(coaches).toHaveLength(2);
    expect(coaches[0]).toMatchObject({ name: "Alex Card", title: "Defensive Line", x: "CoachCardEx" });
  });
  it("keeps only the football section of a staff directory", () => {
    const coaches = extractCoaches(DIRECTORY, "https://x.example/staff-directory", { footballOnly: true });
    expect(coaches.map((c) => c.name)).toEqual(["Jamie Gridiron", "Taylor Endzone"]);
    expect(coaches[1]!.email).toBe("taylor@x.example");
  });
  it("cleans names", () => {
    expect(cleanName("Coach Pat Example")).toBe("Pat Example");
    expect(cleanName("Example, Pat")).toBe("Pat Example");
    expect(cleanName("Full Bio")).toBe("");
    expect(cleanName("Name")).toBe("");
    expect(decodeCfEmail(cfEncode("a@b.example"))).toBe("a@b.example");
  });
});

describe("who to email", () => {
  const coaches = extractCoaches(SIDEARM_TABLE, "https://samplestate.example.com/sports/football/coaches");
  it("picks the full-time position coach for a WR", () => {
    const r = rankCoaches(coaches, "WR");
    expect(r.coaches[r.bestIndex!]!.name).toBe("Jo Sample");
    expect(r.coaches[0]!.roles).toContain("head");
    expect(r.coaches.find((c) => c.name === "Sam Tester")!.roles).not.toContain("position");
  });
  it("uses the safeties coach for a S and flags the recruiting coordinator", () => {
    const r = rankCoaches(coaches, "S");
    expect(r.coaches[r.bestIndex!]!.name).toBe("Lee Placeholder");
    expect(r.coaches.find((c) => c.name === "Lee Placeholder")!.roles).toEqual(expect.arrayContaining(["position", "recruiting"]));
    expect(r.coaches.find((c) => c.name === "Lee Placeholder")!.roles).not.toContain("head");
  });
  it("falls back to the recruiting coordinator when no position coach is listed", () => {
    const r = rankCoaches(coaches, "K");
    expect(r.coaches[r.bestIndex!]!.name).toBe("Lee Placeholder");
  });
});

describe("lookupSchool", () => {
  const fake: Fetcher = async (url) => {
    const json = (v: unknown) => ({ ok: true, status: 200, url, text: JSON.stringify(v) });
    if (url.includes("list=search")) return json({ query: { search: [{ title: "2026 Sample State Mustangs football team" }, { title: "Sample State Mustangs football" }, { title: "Other Sample Owls football" }] } });
    if (url.includes("prop=revisions")) return json({ query: { pages: [{ title: "Sample State Mustangs football", extract: "The Sample State Mustangs football program represents Sample State University.", pageprops: { wikibase_item: "Q1" }, revisions: [{ slots: { main: { content: WIKITEXT } } }] }] } });
    if (url === "https://samplestate.example.com/sports/football/coaches") return { ok: true, status: 200, url, text: SIDEARM_TABLE };
    return { ok: false, status: 404, url, text: "" };
  };
  it("finds the program, the official staff page and the best coach", async () => {
    const r = await lookupSchool({ query: "sample state", position: "WR", today: "2026-11-29" }, fake);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.school).toMatchObject({ name: "Sample State University", division: "FBS", conference: "Big 12", city: "Lubbock", state: "TX" });
    expect(r.coaches[r.bestIndex!]!.name).toBe("Jo Sample");
    expect(r.sources.map((s) => s.label)).toEqual(["Wikipedia", "Official staff page"]);
    expect(r.candidates.map((c) => c.title)).toEqual(["Other Sample Owls football"]);
    expect(r.notes).toEqual([]);
  });
  it("says so when the staff page can't be read, and never invents contacts", async () => {
    const noStaff: Fetcher = async (url) => (url.includes("samplestate") ? { ok: false, status: 403, url, text: "" } : fake(url));
    const r = await lookupSchool({ query: "sample state", position: "WR", today: "2026-11-29" }, noStaff);
    if (!r.ok) throw new Error("expected ok");
    expect(r.coaches).toEqual([{ name: "Pat Example", title: "Head Coach (from Wikipedia)", roles: ["head"] }]);
    expect(r.notes[0]).toMatch(/couldn't read the coaching staff/);
  });
  it("tries the common staff page addresses", () => {
    expect(staffPageCandidates("https://samplestate.example.com/sports/football").map((c) => c.url)[0]).toBe("https://samplestate.example.com/sports/football/coaches");
    expect(staffPageCandidates("ftp://nope")).toEqual([]);
  });
});

describe("real-world page quirks", () => {
  const staff = (rows: [string, string][]) => rows.map(([name, title]) => ({ name, title, roles: [] }));
  it("prefers the exact position coach over a broader one", () => {
    const r = rankCoaches(staff([["Pat Example", "Head Coach"], ["Alex Broad", "Co-Defensive Coordinator / Secondary"], ["Kim Corner", "Cornerbacks"], ["Jo Helper", "Assistant Secondary Coach"]]), "CB");
    expect(r.coaches[r.bestIndex!]!.name).toBe("Kim Corner");
    // "Assistant Coach: X" is a full-time coach; "Assistant X Coach" is a helper.
    const s = rankCoaches(staff([["Hal Helper", "Assistant Safeties Coach"], ["Sam Safe", "Assistant Coach: Safeties"]]), "S");
    expect(s.coaches[s.bestIndex!]!.name).toBe("Sam Safe");
    const ilb = rankCoaches(staff([["Lee Outside", "Outside Linebackers Coach"], ["Ray Inside", "Defensive Coordinator / Inside Linebackers"]]), "ILB");
    expect(ilb.coaches[ilb.bestIndex!]!.name).toBe("Ray Inside");
  });
  it("only the real head coach gets the head coach tag", () => {
    const r = rankCoaches(staff([["Ann Ops", "Executive Director of Head Coach Operations"], ["Bo Aide", "Special Assistant to the Head Coach"], ["Cy Boss", "Head Coach"], ["Di Second", "Associate Head Coach / Defensive Line"]]), "WR");
    expect(r.coaches.filter((c) => c.roles.includes("head")).map((c) => c.name)).toEqual(["Cy Boss"]);
  });
  it("never reads a position label or an email as a person", () => {
    expect(cleanName("Defensive Line")).toBe("");
    expect(cleanName("Special Teams Coordinator")).toBe("");
    const html = `<table><thead><tr><th>Name</th><th>Title</th></tr></thead><tbody>
      <tr><td>Defensive Line</td><td>fbrecruiting@x.example</td></tr><tr><td>Kim Corner</td><td>Cornerbacks</td></tr></tbody></table>`;
    expect(extractCoaches(html, "https://x.example/sports/football/coaches").map((c) => c.name)).toEqual(["Kim Corner"]);
  });
  it("finds the athletics site from a page's links", () => {
    expect(athleticsSiteFromLinks([
      "https://www.espn.com/college-football/team/_/id/1", "https://samplesports.example.com/news/2025/1/1/story.aspx",
      "https://samplesports.example.com/sports/football/schedule", "https://www.sample.edu/about",
    ])).toBe("https://samplesports.example.com/sports/football");
    expect(athleticsSiteFromLinks(["https://en.wikipedia.org/wiki/X"])).toBe("");
    // News sites with a /sports section are not the school's site.
    expect(athleticsSiteFromLinks(["https://www.citypaper.example/sports/college/article1.html", "https://www.city-telegram.com/sports/a.html"])).toBe("");
    expect(athleticsSiteFromLinks(["https://www.sample.edu/athletics/football"], "https://www.sample.edu")).toBe("https://www.sample.edu");
  });
});

describe("search relevance", () => {
  it("rejects programs that don't match what was typed", () => {
    expect(titleMatch("trinity valley", "Duke Blue Devils football")).toBe(0);
    expect(titleMatch("trinity valley", "Trinity Valley Community College")).toBe(1);
    expect(titleMatch("mary hardin-baylor", "Mary Hardin–Baylor Crusaders football")).toBe(1);
    expect(titleMatch("Texas A&M", "Texas A&M Aggies football")).toBe(1);
    expect(titleMatch("texas tech", "Texas Tech Red Raiders football")).toBe(1);
    expect(titleMatch("Hardin Simmons", "Hardin–Simmons Cowboys football")).toBe(1);
  });
  it("matches abbreviations by initials", () => {
    expect(abbreviationMatch("SFA", "Stephen F. Austin Lumberjacks football")).toBe(true);
    expect(abbreviationMatch("SFA", "Northwestern State Demons football")).toBe(false);
    expect(abbreviationMatch("UNT", "North Texas Mean Green football")).toBe(true);
    expect(abbreviationMatch("TCU", "TCU Horned Frogs football")).toBe(true);
    expect(abbreviationMatch("SHSU", "Sam Houston State University")).toBe(true);
    expect(abbreviationMatch("UMHB", "Mary Hardin–Baylor Crusaders football")).toBe(true);
  });
  it("reads PrestoSports coach cards", () => {
    const html = `<div class="page-content coaches-content"><div class="coaches-headshot-container"><div class="d-flex row g-3">
      <div class="col-12"><div class="card d-flex position-relative p-3"><div class="coach-thumb position-relative"><a href="/sports/fball/coaches/Pat_Example" aria-hidden="true"><span></span></a></div>
        <div class="card-body"><a href="/sports/fball/coaches/Pat_Example" class="card-title h5" aria-label="Pat Example, Head Coach, Full Bio"> Pat Example </a><p class="card-text small">Head Coach/Assistant Athletic Director</p></div></div></div>
      <div class="col-12"><div class="card d-flex position-relative p-3"><div class="coach-thumb position-relative"></div>
        <div class="card-body"><a href="/sports/fball/coaches/Jo_Sample" class="card-title h5"> Jo Sample </a><p class="card-text small">Wide Receivers Coach</p></div></div></div>
    </div></div></div>`;
    const coaches = extractCoaches(html, "https://jc.example/sports/fball/coaches/index");
    expect(coaches.map((c) => [c.name, c.title])).toEqual([["Pat Example", "Head Coach/Assistant Athletic Director"], ["Jo Sample", "Wide Receivers Coach"]]);
    expect(coaches[0]!.profileUrl).toBe("https://jc.example/sports/fball/coaches/Pat_Example");
  });
  it("does not read player cards as staff", () => {
    const html = `<div class="s-person-card"><h3 class="s-person-details__personal-single-line">Kim Player</h3><div class="s-person-details__position">Defensive Lineman</div></div>
      <div class="s-person-card"><h3 class="s-person-details__personal-single-line">Ray Wideout</h3><div class="s-person-details__position">Wide Receiver</div></div>
      <div class="s-person-card"><h3 class="s-person-details__personal-single-line">Max Roster</h3><div class="s-person-details__bio"><span>Position</span> WR <span>Academic Year</span> Jr. <span>Height</span> 6' 0'' <span>Weight</span> 205 lbs</div></div>
      <div class="s-person-card"><h3 class="s-person-details__personal-single-line">Ann Rivers</h3><div class="s-person-details__position">Defensive Line /Football</div></div>
      <div class="s-person-card"><h3 class="s-person-details__personal-single-line">Rob Relations</h3><div class="s-person-details__position">Director of High School Relations</div></div>`;
    expect(extractCoaches(html, "https://x.example/sports/football/roster").map((c) => [c.name, c.title])).toEqual([["Ann Rivers", "Defensive Line"], ["Rob Relations", "Director of High School Relations"]]);
  });
});
