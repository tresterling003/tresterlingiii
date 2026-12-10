/* TVs page: TV power hours (on and off by themselves) and "Turn all TVs on/off now". */
import { Moon, Power, Sun } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DAY_LETTERS, DAY_NAMES, daysText, powerDays, powerState, powerText, powerTimes, type PowerState } from '../../shared/power';
import { minutesToTime, timeToMinutes } from '../../shared/time';
import type { Settings } from '../../shared/types';
import { getScoreboard, saveSettings, tvPowerNow } from '../api';
import { useApp } from '../App';
import { Button, Card, Field, Toggle, useFeedback } from '../ui';

/** Whether the TVs are on right now (checked every 30 seconds), including a live score keeping them on. */
export function usePower(): { state: PowerState; now: number; settings: Settings } {
  const { settings } = useApp();
  const [now, setNow] = useState(Date.now());
  const [scoreAt, setScoreAt] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      getScoreboard().then(
        (s) => alive && setScoreAt(s.active ? s.updated_at : null),
        () => undefined,
      );
    void load();
    const t = setInterval(() => {
      setNow(Date.now());
      void load();
    }, 30_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return { state: powerState(settings, scoreAt ? { updated_at: scoreAt } : null, now), now, settings };
}

/** What the TVs are doing now, and "Turn all TVs off/on now" (on the TVs page, and on Home for phones). */
export function PowerNow({ compact = false }: { compact?: boolean }) {
  const { setSettings } = useApp();
  const { toast, fail } = useFeedback();
  const { state, now, settings } = usePower();
  const [busy, setBusy] = useState<'' | 'on' | 'off' | 'auto'>('');

  const act = async (choice: 'on' | 'off' | 'auto') => {
    setBusy(choice);
    try {
      const updated = await tvPowerNow(choice);
      setSettings(updated);
      const s = powerState(updated, null, Date.now());
      toast(
        choice === 'off'
          ? 'The TVs go dark now. Streaming sticks then go to sleep and the TVs turn off with them.'
          : choice === 'on'
            ? 'Turning the TVs on. A sleeping stick wakes up within about 5 minutes.'
            : `Back to the usual times. ${powerText(s, updated, Date.now())}.`,
      );
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  };

  const overridden = settings.tv_hours_on && (settings.tv_power_override === 'on' || settings.tv_power_override === 'off');
  const icon = state.on ? <Sun size={22} aria-hidden /> : <Moon size={22} aria-hidden />;

  return (
    <div className={`power-block${compact ? ' compact' : ''}`}>
      <div className={`power-now ${state.on ? 'is-on' : 'is-off'}`}>
        {icon}
        <strong>{powerText(state, settings, now)}</strong>
      </div>
      <div className="power-buttons">
        {state.on ? (
          <Button big={!compact} icon={<Power size={20} />} busy={busy === 'off'} disabled={state.reason === 'alert'} onClick={() => void act('off')}>
            Turn all TVs off now
          </Button>
        ) : (
          <Button big={!compact} variant="primary" icon={<Power size={20} />} busy={busy === 'on'} onClick={() => void act('on')}>
            Turn all TVs on now
          </Button>
        )}
        {overridden && (
          <Button variant="ghost" busy={busy === 'auto'} onClick={() => void act('auto')}>
            Back to the usual times
          </Button>
        )}
      </div>
    </div>
  );
}

export function TvPowerCard() {
  const { settings, setSettings } = useApp();
  const { toast, fail } = useFeedback();
  const times = powerTimes(settings);
  const days = powerDays(settings.tv_days);
  const [onTime, setOnTime] = useState(minutesToTime(times.on));
  const [offTime, setOffTime] = useState(minutesToTime(times.off));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setOnTime(minutesToTime(times.on));
    setOffTime(minutesToTime(times.off));
  }, [times.on, times.off]);

  const save = useCallback(
    async (patch: Partial<Settings>, ok: string) => {
      try {
        setSettings(await saveSettings(patch));
        toast(ok);
      } catch (e) {
        fail(e);
      }
    },
    [setSettings, toast, fail],
  );

  const on = timeToMinutes(onTime);
  const off = timeToMinutes(offTime);
  const timesOk = on !== null && off !== null && off > on;

  const changeTime = (which: 'on' | 'off', value: string) => {
    const nextOn = which === 'on' ? value : onTime;
    const nextOff = which === 'off' ? value : offTime;
    if (which === 'on') setOnTime(value);
    else setOffTime(value);
    if (timer.current) clearTimeout(timer.current);
    const a = timeToMinutes(nextOn);
    const b = timeToMinutes(nextOff);
    if (a === null || b === null || b <= a) return;
    timer.current = setTimeout(() => void save({ tv_on_time: nextOn, tv_off_time: nextOff }, 'Saved. The TVs use the new times.'), 700);
  };

  const toggleDay = (i: number) => {
    const next = days.slice();
    next[i] = !next[i];
    if (!next.some(Boolean)) return;
    void save({ tv_days: daysText(next) }, 'Saved.');
  };

  return (
    <Card title="Turn the TVs on and off" className="power-card">
      <PowerNow />

      <Toggle
        checked={settings.tv_hours_on}
        onChange={(v) =>
          void save({ tv_hours_on: v }, v ? 'Saved. The TVs now turn on and off by themselves.' : 'Saved. The TVs stay on all the time.')
        }
        label="Turn the TVs on and off by themselves"
      />

      {settings.tv_hours_on && (
        <div className="power-hours">
          <div className="power-times">
            <Field label="On at">
              <input type="time" value={onTime} step={300} onChange={(e) => changeTime('on', e.target.value)} aria-label="On at" />
            </Field>
            <Field label="Off at">
              <input type="time" value={offTime} step={300} onChange={(e) => changeTime('off', e.target.value)} aria-label="Off at" />
            </Field>
          </div>
          {!timesOk && <p className="note note-error">The off time has to be later than the on time (the same day).</p>}
          <span className="field-label">On these days</span>
          <div className="day-picker">
            {DAY_LETTERS.map((d, i) => (
              <button
                type="button"
                key={i}
                className={days[i] ? 'on' : ''}
                aria-pressed={days[i]}
                aria-label={DAY_NAMES[i]}
                onClick={() => toggleDay(i)}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="muted small power-how">
        With the Lobby TV app on a Fire TV or Google TV device, the device sleeps and the TV turns off with it, then both wake up at the on time. This
        needs the TV’s HDMI-CEC setting turned on. A computer or web browser shows a black screen instead. An urgent alert or a live score turns the
        TVs on.
      </p>
    </Card>
  );
}
