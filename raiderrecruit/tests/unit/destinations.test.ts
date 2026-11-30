import { describe, expect, it } from "vitest";
import { ROADMAP } from "@/config/roadmap";
import { destinationFor } from "@/lib/logic/destinations";

describe("task destinations", () => {
  it("sends coordinator assignments to where the work is done, not the list", () => {
    expect(destinationFor("Update your season statistics", undefined).href).toBe("/athlete/stats");
    expect(destinationFor("Update your season statistics", "/athlete/roadmap").href).toBe("/athlete/stats");
    expect(destinationFor("Juniors: build a 15-school target list").href).toBe("/athlete/tracker?add=1");
    expect(destinationFor("Complete your recruiting profile").href).toBe("/athlete/profile");
  });
  it("opens the exact school when a task names one", () => {
    const contacts = [{ id: "c1", schoolName: "Summit Valley University" }, { id: "c2", schoolName: "Prairie Ridge University" }];
    expect(destinationFor("Submit questionnaire: Summit Valley University (sample)", "/athlete/tracker", contacts).href).toBe("/athlete/tracker?contact=c1");
    expect(destinationFor("Follow-up overdue: Prairie Ridge University", "/athlete/tracker", contacts).href).toBe("/athlete/email?template=follow_up&contact=c2");
  });
  it("opens profile sections ready to edit", () => {
    expect(destinationFor("Begin collecting film").href).toBe("/athlete/profile?edit=recruiting");
    expect(destinationFor("Fall semester grade check with your counselor", "/athlete/eligibility").href).toBe("/athlete/eligibility");
    expect(destinationFor("Measurements verified", "/athlete/profile#athletic").href).toBe("/athlete/profile?edit=athletic");
    expect(destinationFor("Announcement: Junior recruiting meeting", "/athlete").href).toBe("/athlete");
  });
  it("gives every roadmap milestone a real destination", () => {
    for (const stage of ROADMAP) {
      for (const m of stage.milestones) {
        const d = destinationFor(m.title);
        expect(d.href, m.title).not.toBe("/athlete/roadmap");
        expect(d.cta, m.title).not.toBe("Open");
      }
    }
  });
});

import { createSeedState, DEMO_IDS } from "@/lib/demo/seed";
import { parseRecruiting, recruitingToForm } from "@/lib/validation";

describe("film links", () => {
  const marcus = createSeedState(new Date("2026-11-28T18:00:00Z")).athletes.find((a) => a.id === DEMO_IDS.athlete)!;
  it("rejects a bare homepage and accepts the athlete's own page", () => {
    const bad = parseRecruiting({ ...recruitingToForm(marcus.recruiting), hudlUrl: "https://hudl.com/" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.hudlUrl).toMatch(/homepage/);
    const good = parseRecruiting({ ...recruitingToForm(marcus.recruiting), hudlUrl: "hudl.com/profile/123456/tre-sterling" });
    expect(good.ok).toBe(true);
  });
});
