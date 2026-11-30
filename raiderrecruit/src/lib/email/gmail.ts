/**
 * Opening a ready email in Gmail. RaiderRecruit never sends anything: these
 * links open a filled-in draft in the person's own Gmail (app on a phone,
 * gmail.com on a computer), and they press Send.
 *
 *   iPhone:   googlegmail:///co?…  (the Gmail app); if Gmail isn't installed,
 *             we fall back to gmail.com after a moment.
 *   Android:  an intent that opens the mailto draft in the Gmail app, with
 *             gmail.com as the browser fallback.
 *   Computer: gmail.com compose in a new tab.
 */
export interface Compose {
  to?: string;
  bcc?: string[];
  subject: string;
  body: string;
}

const okEmail = (e: string) => /^[^\s@?&#,]+@[^\s@?&#,]+$/.test(e.trim());
const enc = encodeURIComponent;
const lines = (t: string) => t.replace(/\r?\n/g, "\r\n");

function parts(c: Compose): { to: string; bcc: string } {
  return {
    to: c.to && okEmail(c.to) ? c.to.trim() : "",
    bcc: [...new Set((c.bcc ?? []).map((e) => e.trim()).filter(okEmail))].join(","),
  };
}

/** The Gmail app on iPhone and iPad. */
export function gmailAppUrl(c: Compose): string {
  const { to, bcc } = parts(c);
  const q = [to ? `to=${enc(to)}` : "", bcc ? `bcc=${enc(bcc)}` : "", `subject=${enc(c.subject)}`, `body=${enc(c.body)}`].filter(Boolean).join("&");
  return `googlegmail:///co?${q}`;
}

/** Gmail in a browser (signed in to whichever Gmail account they use). */
export function gmailWebUrl(c: Compose): string {
  const { to, bcc } = parts(c);
  const q = ["view=cm", "fs=1", to ? `to=${enc(to)}` : "", bcc ? `bcc=${enc(bcc)}` : "", `su=${enc(c.subject)}`, `body=${enc(c.body)}`].filter(Boolean).join("&");
  return `https://mail.google.com/mail/?${q}`;
}

/** Any email app (RFC 6068). */
export function mailtoUrl(c: Compose): string {
  const { to, bcc } = parts(c);
  const q = [bcc ? `bcc=${enc(bcc)}` : "", `subject=${enc(lines(c.subject))}`, `body=${enc(lines(c.body))}`].filter(Boolean).join("&");
  return `mailto:${to}?${q}`;
}

/** The Gmail app on Android, via Chrome's intent links; gmail.com if Gmail isn't there. */
export function gmailAndroidUrl(c: Compose): string {
  const draft = mailtoUrl(c).slice("mailto:".length);
  return `intent:${draft}#Intent;scheme=mailto;action=android.intent.action.SENDTO;package=com.google.android.gm;S.browser_fallback_url=${enc(gmailWebUrl(c))};end`;
}

export type Device = "ios" | "android" | "computer";

export function device(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent, touchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints): Device {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "computer";
}

/** Open the draft in Gmail. Call from a tap/click. */
export function openInGmail(c: Compose): void {
  const d = device();
  if (d === "computer") {
    window.open(gmailWebUrl(c), "_blank", "noopener");
    return;
  }
  if (d === "android") {
    window.location.href = gmailAndroidUrl(c);
    return;
  }
  // iPhone: try the app; if we're still here a moment later, Gmail isn't installed.
  let left = false;
  const onHide = () => { if (document.visibilityState === "hidden") left = true; };
  document.addEventListener("visibilitychange", onHide);
  window.location.href = gmailAppUrl(c);
  window.setTimeout(() => {
    document.removeEventListener("visibilitychange", onHide);
    if (!left && document.visibilityState === "visible") window.location.href = gmailWebUrl(c);
  }, 1600);
}
