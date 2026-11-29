import { describe, expect, it } from "vitest";
import { currentSeason, headlineStats, parseStats, statGroupFor, statLine } from "@/lib/stats";

describe("season stats", () => {
  it("picks the stat boxes for the athlete's position", () => {
    expect(statGroupFor("WR")).toBe("WR");
    expect(statGroupFor("OLB")).toBe("LB");
    expect(statGroupFor("")).toBe("ATH");
  });
  it("knows the football season", () => {
    expect(currentSeason("2026-11-29")).toBe(2026);
    expect(currentSeason("2027-03-01")).toBe(2026);
    expect(currentSeason("2027-08-15")).toBe(2027);
  });
  it("builds a clean summary line coaches can scan", () => {
    expect(statLine("WR", 2026, { rec: 41, recYds: 688, recTd: 7 })).toBe("2026: 41 rec · 688 yds · 16.8 avg · 7 TD");
    expect(statLine("QB", 2026, { comp: 142, att: 231, passYds: 2104, passTd: 21, int: 6 })).toBe("2026: 142/231 · 61% · 2,104 pass yds · 21 TD · 6 INT");
    expect(statLine("RB", 2026, { carries: 180, rushYds: 1250 })).toBe("2026: 180 car · 1,250 yds · 6.9 ypc");
    expect(statLine("WR", 2026, {})).toBe("");
  });
  it("validates the boxes", () => {
    const bad = parseStats("QB", { comp: "200", att: "150", int: "x" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.comp).toMatch(/completions/);
      expect(bad.errors.int).toMatch(/Numbers/);
    }
    const ok = parseStats("DL", { tackles: "64", sacks: "7.5", tfl: "" });
    expect(ok.ok && ok.values).toEqual({ tackles: 64, sacks: 7.5 });
    expect(parseStats("WR", { rec: "4.5" }).ok).toBe(false);
  });
  it("shows up to three headline numbers", () => {
    expect(headlineStats("WR", { rec: 41, recYds: 688, recTd: 7, long: 74 })).toEqual([
      { label: "REC", value: "41" }, { label: "YDS", value: "688" }, { label: "TD", value: "7" },
    ]);
  });
});
