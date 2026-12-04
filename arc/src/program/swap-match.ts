/** Finds which exercises a message is about ("no SkiErg", "I don't have a sled"). No imports: runs in the browser. */

const EQUIP_WORDS: Record<string, string[]> = {
  skierg: ["skierg", "ski erg", "ski machine", "ski"],
  sled: ["sled", "sleds", "prowler"],
  rower: ["rower", "rowing machine", "row machine", "rowing", "concept2"],
  bike: ["bike", "assault", "airbike", "air bike", "echo bike", "bikeerg", "bike erg"],
  treadmill: ["treadmill"],
  barbell: ["barbell", "barbells", "squat rack", "rack"],
  dumbbells: ["dumbbell", "dumbbells", "dbs"],
  kettlebells: ["kettlebell", "kettlebells", "kb", "kbs"],
  pullup: ["pull up bar", "pullup bar", "pull-up bar", "chin up bar"],
  cables: ["cable", "cables", "cable machine", "pulley"],
  bench: ["bench", "box", "plyo box"],
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function matchTargets<T extends { id: string; name: string; gear: string[] }>(text: string, items: T[]): T[] {
  const words = " " + text.toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
  const flat = squash(text);
  const byName = items.filter((x) => {
    const n = squash(x.name);
    return (n.length >= 3 && flat.includes(n)) || flat.includes(squash(x.id));
  });
  if (byName.length) {
    // "pull-up" also matches "weighted pull-up": keep the longest names when one contains another.
    return byName.filter((x) => !byName.some((y) => y !== x && squash(y.name).includes(squash(x.name)) && flat.includes(squash(y.name))));
  }
  const gear = Object.entries(EQUIP_WORDS)
    .filter(([, ws]) => ws.some((w) => words.includes(" " + w + " ") || (w.length > 5 && flat.includes(squash(w)))))
    .map(([k]) => k);
  return gear.length ? items.filter((x) => x.gear.length > 0 && x.gear.some((g) => gear.includes(g))) : [];
}

const TOPIC_WORDS: Record<string, string[]> = {
  tired: ["tired", "exhausted", "sleepy", "no energy", "drained", "wiped"],
  sore: ["sore", "doms", "stiff"],
  short: ["no time", "short on time", "busy", "rushed", "only have", "minutes"],
  pain: ["hurt", "hurts", "pain", "injur", "ache", "tweak", "pulled"],
  sick: ["sick", "ill", "flu", "fever", "cold", "covid"],
  unmotivated: ["motivat", "not feeling", "dont want", "don't want", "lazy", "skip"],
  food: ["food", "ate", "pizza", "burger", "fries", "junk", "fast food", "cheat"],
  progress: ["on track", "progress", "how am i", "am i doing"],
};

export function matchTopic(text: string): string | null {
  const t = text.toLowerCase();
  for (const [id, ws] of Object.entries(TOPIC_WORDS)) if (ws.some((w) => t.includes(w))) return id;
  return null;
}

export const SWAP_INTENT = /(don'?t|do not|dont|no|without|can'?t|cannot|replace|swap|instead|substitute|sub |alternative|broken|busy|taken|doesn'?t have|gym has no)/i;
