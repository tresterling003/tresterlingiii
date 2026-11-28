import { headers } from "next/headers";
import { pageUser } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, Section, TopBar } from "@/components/ui";
import { HealthToken } from "@/components/HealthToken";
import { fmtDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

const STEPS: { title: string; body: string }[] = [
  { title: "Make the token", body: "Tap \"Make my token\" above and copy the header value." },
  { title: "New Shortcut", body: "Open the Shortcuts app → + → name it \"ARC Health Sync\"." },
  { title: "Steps", body: "Add \"Find Health Samples\": Type Steps, Start Date is in the last 1 days. Then \"Calculate Statistics\": Sum." },
  { title: "Resting heart rate", body: "Find Health Samples: Resting Heart Rate, last 1 days, Sort by Start Date (latest first), Limit 1." },
  { title: "HRV", body: "Find Health Samples: Heart Rate Variability, last 1 days → Calculate Statistics: Average." },
  { title: "Sleep", body: "Find Health Samples: Sleep Analysis, last 1 days, where Value is any Asleep stage → Get Details: Duration → Calculate Statistics: Sum. That gives minutes or seconds depending on iOS: send it as sleepMinutes, and if ARC shows 0.1 h or 400 h, rename the key to sleepSeconds or sleepHours." },
  { title: "Active energy + weight", body: "Find Health Samples: Active Energy, last 1 days → Sum. Find Health Samples: Weight (Body Mass), Limit 1, latest first." },
  { title: "Send it to ARC", body: "Add \"Get Contents of URL\": paste the endpoint URL. Method POST. Headers: Authorization = the \"Bearer arc_…\" value. Request Body: JSON with keys steps, restingHR, hrv, sleepMinutes, activeEnergy, weight, each set to the matching result from the steps above." },
  { title: "Run it once", body: "Tap ▶. iOS asks for Health permission the first time: allow each type. You should see {\"ok\":true…} and the numbers appear on Progress." },
  { title: "Automate it", body: "Shortcuts → Automation → + → Time of Day → 5:00 AM, Daily → Run Shortcut \"ARC Health Sync\" → choose Run Immediately. Add a second one at 8:00 PM so Watch workouts are counted the same day." },
];

export default async function HealthSettings() {
  const u = await pageUser();
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || (host?.startsWith("localhost") ? "http" : "https");
  const endpoint = `${proto}://${host}/api/health/import`;
  const [tok, recent, workouts] = await Promise.all([
    db.one<{ last_used_at: string | null }>("select last_used_at::text from api_tokens where user_id = $1 and label = 'health'", [u.id]),
    db.query<{ kind: string; value: number; day: string }>("select distinct on (kind) kind, value::float8, day::text from metrics where user_id = $1 and source = 'health' order by kind, day desc", [u.id]),
    db.query<{ activity: string; started_at: string; duration_s: number }>("select activity, started_at::date::text as started_at, duration_s from health_workouts where user_id = $1 order by started_at desc limit 5", [u.id]),
  ]);
  return (
    <Screen>
      <TopBar title="Apple Health" back="/settings" />
      <div className="px-5 text-sm text-muted space-y-2">
        <p>ARC is a web app, so it can&apos;t read Apple Health directly. Apple only allows that for native apps. The free workaround is an iPhone <b className="text-ink">Shortcut</b> that reads your Health data and sends it to ARC every morning and evening.</p>
        <p>What comes through: steps, resting heart rate, HRV, sleep, active energy, weight, and (optionally) Watch workouts. Imported values power Readiness, Progress and the &quot;stop reminding me&quot; check.</p>
      </div>
      <Section title="Your connection">
        <HealthToken endpoint={endpoint} hasToken={!!tok} />
        <p className="text-xs text-muted mt-2">{tok?.last_used_at ? `Last import: ${new Date(tok.last_used_at).toLocaleString("en-US", { timeZone: u.timezone })}` : "No imports yet."}</p>
      </Section>
      {recent.length > 0 && (
        <Section title="Latest imported">
          <div className="card divide-y divide-line">{recent.map((r) => <div key={r.kind} className="p-3 flex justify-between text-sm"><span>{r.kind}</span><span>{Math.round(r.value * 10) / 10} · {fmtDate(r.day)}</span></div>)}</div>
          {workouts.length > 0 && <div className="card divide-y divide-line mt-2">{workouts.map((w, i) => <div key={i} className="p-3 flex justify-between text-sm"><span>{w.activity}</span><span>{Math.round(w.duration_s / 60)} min · {fmtDate(w.started_at)}</span></div>)}</div>}
        </Section>
      )}
      <Section title="Set up the Shortcut (about 10 minutes, once)">
        <ol className="space-y-2">
          {STEPS.map((s, i) => (
            <li key={i} className="card p-4 flex gap-3"><span className="num text-2xl text-volt w-6">{i + 1}</span><div><div className="font-semibold">{s.title}</div><p className="text-sm text-muted mt-0.5">{s.body}</p></div></li>
          ))}
        </ol>
        <p className="text-xs text-faint mt-3">Optional workouts: add a JSON key <code>workouts</code> with a list of items like {"{"}&quot;type&quot;:&quot;Running&quot;,&quot;start&quot;:&quot;2026-12-01T12:05:00Z&quot;,&quot;durationMin&quot;:32,&quot;distanceMi&quot;:3.1,&quot;avgHR&quot;:151{"}"}. Shortcut action names differ slightly between iOS versions; this guide was written without an iPhone to test on, so tell the Coach (or me) if a step doesn&apos;t match.</p>
      </Section>
      <Section title="What only a native app could do">
        <div className="card p-4 text-sm text-muted space-y-1.5">
          <p>• Live heart rate during a workout inside ARC, and ARC on the Apple Watch itself (sets, rest timers on the wrist).</p>
          <p>• Reading Health in the background without a Shortcut.</p>
          <p>• Reminders that break through Focus modes (needs Apple&apos;s paid developer account).</p>
          <p>ARC&apos;s notifications do show on your Apple Watch when your iPhone is locked, like any iPhone notification.</p>
        </div>
      </Section>
    </Screen>
  );
}
