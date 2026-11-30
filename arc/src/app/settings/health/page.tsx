import { headers } from "next/headers";
import { pageUser } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, Section, TopBar } from "@/components/ui";
import { HealthToken } from "@/components/HealthToken";
import { fmtDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

type Step = { title: string; taps: string[]; tip?: string };

const BUILD: Step[] = [
  { title: "Open Shortcuts", taps: ["Open the Shortcuts app (white and pink icon; it's already on your iPhone).", "Tap the Shortcuts tab at the bottom.", "Tap + in the top-right corner. A blank shortcut opens."] },
  { title: "Name it", taps: ["Tap the name at the top (it says \"New Shortcut\").", "Tap Rename, type ARC Health Sync, tap Done."] },
  { title: "Add your steps", taps: ["Tap the search bar at the bottom (\"Search for apps and actions\").", "Type Find Health Samples and tap it.", "In the action, tap the blue word next to Type and pick Steps.", "If you see a row \"Start Date is in the last…\", set it to today. If you don't, tap Add Filter → Start Date → is today."], tip: "Blue words are buttons. Tap them to change them." },
  { title: "Add them up", taps: ["Search for Calculate Statistics and tap it.", "Tap the blue word Average and change it to Sum.", "It automatically uses the steps from the action above. Leave it."] },
  { title: "Add your resting heart rate", taps: ["Search Find Health Samples again and tap it (a second copy).", "Tap Type → Resting Heart Rate.", "Turn on Limit, and set Get to 1 so it only takes the latest one."] },
  { title: "Paste your sync link", taps: ["Back in ARC, tap \"Copy my sync link\" above. Then come back to Shortcuts.", "Search Get Contents of URL and tap it.", "Tap the blue URL placeholder, then tap it again and choose Paste."] },
  { title: "Tell it what to send", taps: ["In that same action, tap the small arrow (Show More).", "Method: change GET to POST.", "Request Body: choose JSON.", "Tap Add new field → Text. In Key type steps. Tap Value, then pick Statistics from the bar above the keyboard.", "Tap Add new field → Text again. Key: restingHR. Value: pick Health Samples (the heart-rate one, the second Health Samples)."], tip: "The bar above the keyboard shows your variables. If Statistics isn't there, tap Select Variable and tap the Calculate Statistics action." },
  { title: "Run it once", taps: ["Tap ▶ (bottom right).", "iPhone asks to allow Health access: tap Allow, turn on Steps and Resting Heart Rate, tap Allow.", "If it asks whether to allow sending data to arc-hyrox.vercel.app, tap Always Allow.", "You'll see {\"ok\":true,…}. That's success. Pull down on ARC's Progress tab and your steps are there."] },
  { title: "Make it automatic (once a day)", taps: ["In Shortcuts, tap the Automation tab at the bottom → + (or New Automation).", "Tap Time of Day. Pick 8:00 PM, Daily.", "Choose Run Immediately (so it never asks you). Tap Next.", "Pick ARC Health Sync. Tap Done.", "Optional: do it again for 12:00 PM so your daytime numbers come in sooner."] },
];

const EXTRA: Step[] = [
  { title: "Add more later (same pattern)", taps: ["Add Find Health Samples → Type: Active Energy, then Calculate Statistics → Sum. In Get Contents of URL add a Text field: Key activeEnergy, Value: that Statistics.", "Weight: Find Health Samples → Type: Weight, Limit on, Get 1. Field: Key weight, Value: those Health Samples.", "HRV: Find Health Samples → Type: Heart Rate Variability, then Calculate Statistics → Average. Field: Key hrv."], tip: "Drag new actions above Get Contents of URL so they run before it sends." },
];

function Steps({ steps, start = 1 }: { steps: Step[]; start?: number }) {
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={i} className="card p-4">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-full bg-volt text-bg grid place-items-center num text-xl shrink-0">{i + start}</span>
            <div className="font-bold">{s.title}</div>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {s.taps.map((t, j) => <li key={j} className="flex gap-2"><span className="text-volt shrink-0">›</span><span>{t}</span></li>)}
          </ul>
          {s.tip && <p className="text-xs text-muted mt-3 rounded-xl bg-raised p-2.5">{s.tip}</p>}
        </li>
      ))}
    </ol>
  );
}

export default async function HealthSettings() {
  const u = await pageUser();
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || (host?.startsWith("localhost") ? "http" : "https");
  const endpoint = `${proto}://${host}/api/health/import`;
  const [tok, recent] = await Promise.all([
    db.one<{ last_used_at: string | null }>("select last_used_at::text from api_tokens where user_id = $1 and label = 'health'", [u.id]),
    db.query<{ kind: string; value: number; day: string }>("select distinct on (kind) kind, value::float8, day::text from metrics where user_id = $1 and source = 'health' order by kind, day desc", [u.id]),
  ]);
  const LABEL: Record<string, string> = { steps: "Steps", rhr: "Resting heart rate", hrv: "HRV", active_kcal: "Active energy", weight: "Weight", sleep_h: "Sleep", vo2max: "VO2 max" };
  return (
    <Screen>
      <TopBar title="Apple Health" back="/settings" />
      <div className="px-5 text-sm text-muted space-y-2">
        <p>Apple only lets real App Store apps read Health directly. So ARC uses a <b className="text-ink">Shortcut</b> on your iPhone that sends your numbers to ARC once a day. You build it once (about 10 minutes), then it runs by itself.</p>
        <p>Start with steps and resting heart rate. You can add more later.</p>
      </div>

      <Section title="Status">
        <div className="card p-4 text-sm">
          {tok?.last_used_at ? (
            <p><span className="text-good font-semibold">Connected.</span> Last sync: {new Date(tok.last_used_at).toLocaleString("en-US", { timeZone: u.timezone, weekday: "short", hour: "numeric", minute: "2-digit" })}</p>
          ) : (
            <p className="text-muted">Not connected yet. Follow the steps below.</p>
          )}
          {recent.length > 0 && (
            <div className="mt-3 divide-y divide-line">
              {recent.map((r) => <div key={r.kind} className="py-2 flex justify-between"><span>{LABEL[r.kind] ?? r.kind}</span><span className="text-muted">{Math.round(r.value * 10) / 10} · {fmtDate(r.day)}</span></div>)}
            </div>
          )}
        </div>
      </Section>

      <Section title="Your sync link">
        <HealthToken endpoint={endpoint} hasToken={!!tok} />
      </Section>

      <Section title="Build the Shortcut, step by step">
        <p className="text-xs text-muted mb-3">Tip: open this page and the Shortcuts app side by side by swiping between them along the bottom edge of the screen.</p>
        <Steps steps={BUILD} />
      </Section>

      <Section title="Optional">
        <Steps steps={EXTRA} start={BUILD.length + 1} />
      </Section>

      <Section title="If something goes wrong">
        <div className="card p-4 text-sm space-y-2 text-muted">
          <p><b className="text-ink">&quot;unauthorized&quot;</b>: the link is wrong or old. Tap &quot;Copy my sync link&quot; again and paste the new one into Get Contents of URL.</p>
          <p><b className="text-ink">Steps show 0</b>: in Find Health Samples, make sure Start Date is &quot;today&quot; and Type is Steps.</p>
          <p><b className="text-ink">The automation asks before running</b>: open it in the Automation tab and choose Run Immediately.</p>
          <p><b className="text-ink">Button names look different</b>: Apple renames things between iOS versions. Look for the closest match, or screenshot it and send it to me.</p>
        </div>
      </Section>
    </Screen>
  );
}
