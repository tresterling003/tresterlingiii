import { statGroupFor, statsProse } from "@/lib/stats";
import type { Athlete, Camp, CampRsvp, ContactRecord } from "@/lib/types";

/**
 * Ready-made social media posts, filled in from the athlete's profile. The
 * athlete copies one and posts it from their own account; RaiderRecruit never
 * posts anything for them.
 */
export interface SocialPost {
  id: "highlight" | "bio" | "stats" | "camp" | "offer" | "commit";
  title: string;
  /** Where it goes. */
  where: string;
  text: string;
  /** Opens X with the post filled in (nothing is posted until they tap Post). */
  xIntent?: string;
}

export interface SocialContext {
  athlete: Athlete;
  contacts: ContactRecord[];
  camps: Camp[];
  campRsvps: CampRsvp[];
  /** Put GPA in the bio (academics are private unless they choose). */
  includeGpa?: boolean;
}

const SCHOOL = "Sunnyvale HS (TX)";
const intent = (text: string) => `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;

export function socialPosts({ athlete: a, contacts, camps, campRsvps, includeGpa }: SocialContext): SocialPost[] {
  const name = `${a.basic.firstName} ${a.basic.lastName}`.trim();
  const code = a.basic.primaryPosition;
  const cls = a.basic.gradYear ? `Class of ${a.basic.gradYear}` : "";
  const h = a.athletic.heightIn;
  const size = [h !== null ? `${Math.floor(h / 12)}'${h % 12}"` : "", a.athletic.weightLb !== null ? `${a.athletic.weightLb} lbs` : ""].filter(Boolean).join(" ");
  const film = (a.recruiting.highlightUrl || a.recruiting.hudlUrl).trim();
  const line = [cls, code, size, SCHOOL].filter(Boolean).join(" | ");
  const stats = a.athletic.seasonStats ? statsProse(statGroupFor(code), a.athletic.seasonStats.values) : "";
  const tag = a.basic.gradYear ? `#${a.basic.gradYear}Recruit #Recruiting` : "#Recruiting";
  const out: SocialPost[] = [];

  const highlight = [
    `New highlights 🎥`,
    `${name} | ${line}`,
    stats ? `${a.athletic.seasonStats!.season}: ${stats}` : "",
    film ? `Full film: ${film}` : "",
    tag,
  ].filter(Boolean).join("\n");
  out.push({ id: "highlight", title: "Highlight post", where: "X and Instagram. Pin it to the top of your profile.", text: highlight, xIntent: intent(highlight) });

  const gpa = includeGpa && a.academic.gpa !== null ? `${a.academic.gpa} GPA` : "";
  const bio = [[cls, code].filter(Boolean).join(" "), size, SCHOOL, gpa].filter(Boolean).join(" | ") + (film ? `\nFilm ⬇️` : "");
  out.push({ id: "bio", title: "Recruiting bio", where: "Your X and Instagram bio. Put your film link in the website box.", text: bio });

  if (stats) {
    const s = `${a.athletic.seasonStats!.season} season: ${stats}.\nThankful for my teammates and coaches. More to come.\n${film ? `Film: ${film}\n` : ""}${tag}`;
    out.push({ id: "stats", title: "Season stats post", where: "X", text: s, xIntent: intent(s) });
  }

  const going = campRsvps.filter((r) => r.athleteId === a.id && (r.status === "registered" || r.status === "attended"))
    .map((r) => ({ r, c: camps.find((c) => c.id === r.campId) }))
    .filter((x): x is { r: CampRsvp; c: Camp } => !!x.c && !x.c.isSample);
  const camp = going[0];
  if (camp) {
    const t = camp.r.status === "attended"
      ? `Great day competing at the ${camp.c.name}. Thank you to the ${camp.c.host} staff for the coaching. Back to work.\n${tag}`
      : `Excited to compete at the ${camp.c.name}. Ready to work and learn from the ${camp.c.host} staff.\n${tag}`;
    out.push({ id: "camp", title: camp.r.status === "attended" ? "After the camp" : "Camp announcement", where: "X", text: t, xIntent: intent(t) });
  }

  const offer = contacts.find((c) => c.athleteId === a.id && c.offer && !c.isSample);
  if (offer) {
    const coach = offer.coachName ? ` Thank you Coach ${offer.coachName.split(" ").at(-1)}` : " Thank you to the coaching staff";
    const t = `Blessed to receive an offer from ${offer.schoolName}!${coach} for believing in me. 🙏\n${tag}`;
    out.push({ id: "offer", title: `Offer post: ${offer.schoolName}`, where: "X and Instagram", text: t, xIntent: intent(t) });
  }

  const committed = contacts.find((c) => c.athleteId === a.id && c.status === "committed" && !c.isSample);
  if (committed) {
    const t = `100% committed to ${committed.schoolName}! Thank you to my family, my coaches at Sunnyvale and everyone who helped me get here.\n${tag}`;
    out.push({ id: "commit", title: "Commitment post", where: "X and Instagram", text: t, xIntent: intent(t) });
  }
  return out;
}

export const SOCIAL_TIPS = [
  "Pin your highlight post so it's the first thing coaches see.",
  "Keep your account public, with a clear photo and your recruiting bio.",
  "Tag the schools you're interested in when you post film.",
  "Delete anything you wouldn't want a coach to read.",
  "Never pay anyone for \"exposure.\" Coaches find players through film, camps and emails.",
];
