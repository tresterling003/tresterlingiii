import { DIVISIONS, POSITIONS } from "@/lib/domain";
import type { Athlete, ContactRecord } from "@/lib/types";
import { positionWords } from "./templates";

/**
 * "Why this school?" without typing: ready-made reasons that are true for any
 * program, written in the athlete's voice and filled in with the school, the
 * level and the athlete's position. Athletes tap one or two; nothing claims a
 * fact about the school that the athlete would have to know.
 */
export interface WhyOption { id: string; label: string; text: string }

export const MAX_WHY = 2;

export function whyOptions(a: Athlete, c: Pick<ContactRecord, "schoolName" | "division" | "state">): WhyOption[] {
  const [, plural] = positionWords(a.basic.primaryPosition);
  const players = plural || "players";
  const side = POSITIONS.find((p) => p.code === a.basic.primaryPosition)?.side;
  const unit = side === "Offense" ? "offense" : side === "Defense" ? "defense" : "program";
  const level = DIVISIONS.find((d) => d.id === c.division);
  const major = a.academic.intendedMajor.trim();
  const studying = major && !/^undecided$/i.test(major);
  const school = c.schoolName;
  const options: WhyOption[] = [
    { id: "develop", label: `How they coach ${players}`, text: `I'm looking for a staff that develops ${players}, and I believe I can grow a lot under your coaching at ${school}.` },
    { id: "fit", label: level ? `My game fits ${level.short}` : "My game fits their level", text: `I believe my game fits ${level ? level.label : "college"} football, and I'm ready to prove it at ${school}.` },
    { id: "culture", label: "Tough, disciplined culture", text: `I want to be part of a tough, disciplined program that pushes players to get better every day, and that's what I'm looking for at ${school}.` },
    { id: "compete", label: "Competing for championships", text: "I want to compete for championships with teammates who expect to win." },
    { id: "role", label: "Earning a role early", text: "I'm looking for a place where I can earn a role through hard work and compete from day one." },
    {
      id: "academics",
      label: studying ? `Studying ${major}` : "Getting a great degree",
      text: studying
        ? `I plan to study ${major}, and earning that degree at ${school} while playing football is a big goal for me and my family.`
        : "Earning a degree matters to me and my family, and I want a school where I can do that while playing football at a high level.",
    },
    { id: "watched", label: "I've watched them play", text: `I've watched ${school} play, and I can see myself fitting in your ${unit}.` },
  ];
  // Sunnyvale is in Texas: only offer "close to home" for Texas schools.
  if (c.state === "TX") options.push({ id: "home", label: "Close to home", text: "Playing in Texas, close enough for my family to see my games, means a lot to me." });
  return options;
}

/** The sentences for the picked reasons, in the order they were picked. */
export function whyText(ids: string[], options: WhyOption[]): string {
  return ids.map((id) => options.find((o) => o.id === id)?.text).filter(Boolean).join(" ");
}

/** Tap a reason: add it (dropping the oldest past the limit) or remove it. */
export function toggleWhy(current: string[], id: string): string[] {
  if (current.includes(id)) return current.filter((x) => x !== id);
  return [...current, id].slice(-MAX_WHY);
}
