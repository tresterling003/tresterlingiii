import { describe, expect, it } from "vitest";
import { device, gmailAndroidUrl, gmailAppUrl, gmailWebUrl, mailtoUrl } from "@/lib/email/gmail";

const draft = { to: "coach@sample.example", subject: "Marcus Reed | 2028 WR", body: "Coach Smith,\n\nThanks & see you soon." };

describe("opening emails in Gmail", () => {
  it("builds a Gmail app draft for iPhone", () => {
    const u = gmailAppUrl(draft);
    expect(u.startsWith("googlegmail:///co?to=coach%40sample.example&subject=Marcus%20Reed%20%7C%202028%20WR&body=")).toBe(true);
    expect(decodeURIComponent(u.split("body=")[1]!)).toBe(draft.body);
  });
  it("builds a gmail.com draft for computers (and as the fallback)", () => {
    const u = new URL(gmailWebUrl(draft));
    expect(u.origin + u.pathname).toBe("https://mail.google.com/mail/");
    expect(u.searchParams.get("view")).toBe("cm");
    expect(u.searchParams.get("to")).toBe(draft.to);
    expect(u.searchParams.get("su")).toBe(draft.subject);
    expect(u.searchParams.get("body")).toBe(draft.body);
  });
  it("opens the Gmail app on Android with gmail.com as the fallback", () => {
    const u = gmailAndroidUrl(draft);
    expect(u.startsWith("intent:coach@sample.example?subject=")).toBe(true);
    expect(u).toContain("#Intent;scheme=mailto;action=android.intent.action.SENDTO;package=com.google.android.gm;S.browser_fallback_url=https%3A%2F%2Fmail.google.com");
    expect(u.endsWith(";end")).toBe(true);
  });
  it("BCCs a list of coaches and drops bad addresses", () => {
    const u = new URL(gmailWebUrl({ bcc: ["a@x.example", "bad", "b@y.example", "a@x.example"], subject: "s", body: "b" }));
    expect(u.searchParams.get("bcc")).toBe("a@x.example,b@y.example");
    expect(u.searchParams.get("to")).toBeNull();
    expect(mailtoUrl({ bcc: ["a@x.example"], subject: "s", body: "b" })).toBe("mailto:?bcc=a%40x.example&subject=s&body=b");
  });
  it("knows which phone it's on", () => {
    expect(device("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe("ios");
    expect(device("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("ios");
    expect(device("Mozilla/5.0 (Linux; Android 15; Pixel 9)", 5)).toBe("android");
    expect(device("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 0)).toBe("computer");
  });
});

import { createSeedState, DEMO_IDS } from "@/lib/demo/seed";
import { getTemplate, renderTemplate } from "@/lib/email/templates";
import { basicToForm, parseBasic } from "@/lib/validation";

describe("cell number", () => {
  const marcus = createSeedState(new Date("2026-11-28T18:00:00Z")).athletes.find((a) => a.id === DEMO_IDS.athlete)!;
  it("accepts any 10-digit format and tidies it; blank is fine", () => {
    const form = basicToForm(marcus.basic);
    for (const raw of ["4695550123", "469-555-0123", "(469) 555 0123", "+1 469 555 0123"]) {
      const r = parseBasic({ ...form, phone: raw });
      expect(r.ok && r.value.phone).toBe("(469) 555-0123");
    }
    expect(parseBasic({ ...form, phone: "" }).ok).toBe(true);
    expect(parseBasic({ ...form, phone: "55501" }).ok).toBe(false);
  });
  it("goes in the email signature next to the email", () => {
    const athlete = { ...marcus, basic: { ...marcus.basic, phone: "(469) 555-0123" } };
    const r = renderTemplate(getTemplate("intro"), { athlete, contact: { schoolName: "Sample State", coachName: "Jo Coach", coachPosition: "WR", lastContactedOn: null }, athleteEmail: "marcus@school.example", coordinatorName: "Coach", includeAcademics: false, extras: { why: "x" }, today: "2026-11-28" });
    expect(r.body).toContain("marcus@school.example | Cell: (469) 555-0123");
  });
});
