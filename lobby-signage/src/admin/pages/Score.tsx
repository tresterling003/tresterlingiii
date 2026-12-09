/* Live Score: keep score from a phone during a game; every TV shows it within a second or two. */
import { Eye, EyeOff, RotateCcw, Trophy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_PERIOD,
  MAX_SCORE_NOTE,
  MAX_TEAM_NAME,
  SPORTS,
  SPORT_RULES,
  inningLabel,
  isScoreStale,
  parseInning,
  type InningHalf,
} from '../../shared/score';
import { addDays, timeAgo, zonedNow } from '../../shared/time';
import type { Scoreboard, ScoreDisplay, ScoreSport } from '../../shared/types';
import { addPoints, addSlides, getScoreboard, saveScoreboard } from '../api';
import { useApp } from '../App';
import { Button, Card, ColorField, ErrorNote, Field, Loading, Modal, PageHeader, Segmented, useFeedback } from '../ui';

const POLL_MS = 10_000;
const AWAY_GRAY = '#8B93A1';

export function ScorePage() {
  const { settings, playlists, screens } = useApp();
  const { toast, fail, confirm } = useFeedback();
  const [board, setBoard] = useState<Scoreboard | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(0);
  const colorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const row = await getScoreboard();
      if (pending.current === 0) setBoard(row);
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, []);

  // Stay in step with anyone else keeping score on another phone.
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_MS);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  if (error && !board) return <ErrorNote error={error} onRetry={load} />;
  if (!board) return <Loading />;

  const rules = SPORT_RULES[board.sport] ?? SPORT_RULES.other;
  const stale = board.active && isScoreStale(board, Date.now());

  const save = async (patch: Partial<Scoreboard>, ok?: string) => {
    setBoard((b) => (b ? { ...b, ...patch } : b));
    pending.current++;
    try {
      const row = await saveScoreboard(patch);
      pending.current--;
      if (pending.current === 0) setBoard(row);
      if (ok) toast(ok);
    } catch (e) {
      pending.current--;
      fail(e);
      void load();
    }
  };

  const score = async (side: 'home' | 'away', points: number) => {
    const key = side === 'home' ? 'home_score' : 'away_score';
    const next = Math.max(0, Math.min(999, board[key] + points));
    if (next === board[key]) return;
    setBoard((b) => (b ? { ...b, [key]: Math.max(0, Math.min(999, b[key] + points)) } : b));
    (navigator as Navigator & { vibrate?: (ms: number) => boolean }).vibrate?.(12);
    pending.current++;
    try {
      const row = await addPoints(side, points);
      pending.current--;
      if (pending.current === 0) setBoard(row);
    } catch (e) {
      pending.current--;
      fail(e);
      void load();
    }
  };

  const toggleShow = async () => {
    setBusy(true);
    await save({ active: !board.active }, board.active ? 'The score is off the TVs.' : 'The score is on every TV now.');
    setBusy(false);
  };

  const reset = async () => {
    const ok = await confirm({
      title: 'Start a new game?',
      message: 'Both scores go back to 0 and the period is cleared. Team names stay.',
      confirm: 'Reset to 0–0',
    });
    if (ok) await save({ home_score: 0, away_score: 0, period: '' }, 'Scores reset to 0–0.');
  };

  return (
    <div className="page score-page">
      <PageHeader title="Live Score" intro="Keep score from your phone during a game. Every TV shows it within a second or two." />

      <section className={`score-status${board.active ? ' on' : ''}`}>
        <div>
          <strong>{board.active ? (stale ? 'Hidden for now' : 'Showing on every TV') : 'Not on the TVs'}</strong>
          <small>
            {board.active
              ? stale
                ? 'Nothing changed for 4 hours, so the TVs stopped showing it. Change the score to bring it back.'
                : board.display === 'full'
                  ? 'Big scoreboard. The slideshow waits until you hide it.'
                  : 'Score box on top of the slides.'
              : 'Get the game ready below, then tap Show.'}
            {board.updated_at ? ` · Last change ${timeAgo(board.updated_at)}` : ''}
          </small>
        </div>
        <Button
          variant={board.active ? 'secondary' : 'primary'}
          big
          busy={busy}
          icon={board.active ? <EyeOff size={20} /> : <Eye size={20} />}
          onClick={toggleShow}
        >
          {board.active ? 'Hide from TVs' : 'Show on TVs'}
        </Button>
      </section>

      <div className="score-pad">
        {(['home', 'away'] as const).map((side) => {
          const name = (side === 'home' ? board.home_name : board.away_name) || (side === 'home' ? 'Home' : 'Away');
          const value = side === 'home' ? board.home_score : board.away_score;
          return (
            <div className={`score-side ${side}`} key={side}>
              <span className="score-chip" style={side === 'away' ? { background: board.away_color || AWAY_GRAY } : undefined} aria-hidden />
              <span className="score-team">{name}</span>
              <output className="score-num" aria-live="polite" aria-label={`${name} score`}>
                {value}
              </output>
              <div className="score-buttons">
                {rules.points.map((p) => (
                  <button type="button" key={p.points} className="score-add" onClick={() => void score(side, p.points)}>
                    <strong>+{p.points}</strong>
                    {p.label && <small>{p.label}</small>}
                  </button>
                ))}
                <button
                  type="button"
                  className="score-minus"
                  aria-label={`Take 1 point from ${name}`}
                  disabled={value <= 0}
                  onClick={() => void score(side, -1)}
                >
                  −1
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <Card title={rules.innings ? 'Inning' : 'Period'}>
        <PeriodPicker board={board} onPick={(period) => void save({ period })} />
      </Card>

      <Card title="Game setup">
        <Field label="Sport">
          <div className="chips" role="radiogroup" aria-label="Sport">
            {SPORTS.map((s) => (
              <button
                type="button"
                key={s}
                role="radio"
                aria-checked={board.sport === s}
                className={`chip${board.sport === s ? ' on' : ''}`}
                onClick={() => board.sport !== s && void save({ sport: s as ScoreSport, period: '' })}
              >
                {SPORT_RULES[s].label}
              </button>
            ))}
          </div>
        </Field>
        <div className="row-2">
          <TextSetting
            label="Home team"
            value={board.home_name}
            placeholder="e.g. Raiders"
            max={MAX_TEAM_NAME}
            onSave={(home_name) => save({ home_name })}
          />
          <TextSetting
            label="Visitors"
            value={board.away_name}
            placeholder="e.g. Wildcats"
            max={MAX_TEAM_NAME}
            onSave={(away_name) => save({ away_name })}
          />
        </div>
        <div className="score-color">
          <ColorField
            label="Visitors' color"
            value={board.away_color || AWAY_GRAY}
            onChange={(away_color) => {
              // The color picker fires while dragging: save once it settles.
              setBoard((b) => (b ? { ...b, away_color } : b));
              if (colorTimer.current) clearTimeout(colorTimer.current);
              colorTimer.current = setTimeout(() => void save({ away_color }), 600);
            }}
          />
          {board.away_color && (
            <button type="button" className="link-btn" onClick={() => void save({ away_color: '' })}>
              Use gray
            </button>
          )}
        </div>
        <TextSetting
          label="Small note (optional)"
          value={board.note}
          placeholder="e.g. District game · Senior night"
          max={MAX_SCORE_NOTE}
          onSave={(note) => save({ note })}
        />
        <Field
          label="How it looks on the TVs"
          hint={
            board.display === 'full'
              ? 'Fills the picture area. The slideshow waits until you switch back or hide it.'
              : 'A small box over the slides, which keep playing.'
          }
        >
          <Segmented<ScoreDisplay>
            label="How the score looks on the TVs"
            value={board.display}
            onChange={(display) => void save({ display })}
            options={[
              { value: 'corner', label: 'Score box' },
              { value: 'full', label: 'Big scoreboard' },
            ]}
          />
        </Field>
        <div className="score-actions">
          <Button icon={<RotateCcw size={18} />} onClick={reset}>
            New game (0–0)
          </Button>
          <Button icon={<Trophy size={18} />} onClick={() => setSaving(true)}>
            Make a Final Score slide
          </Button>
        </div>
      </Card>

      {saving && (
        <FinalSlideDialog
          board={board}
          playlists={playlists}
          defaultPlaylist={screens.find((s) => s.playlist_id)?.playlist_id ?? playlists[0]?.id ?? null}
          today={zonedNow(settings.timezone).date}
          onClose={() => setSaving(false)}
          onDone={(name) => {
            setSaving(false);
            toast(`Final Score slide added to “${name}”. It turns off by itself after a week.`);
          }}
          onError={fail}
        />
      )}
    </div>
  );
}

/** Quarter, half, set or inning: one tap, or type anything. */
function PeriodPicker({ board, onPick }: { board: Scoreboard; onPick: (period: string) => void }) {
  const rules = SPORT_RULES[board.sport] ?? SPORT_RULES.other;
  const inning = parseInning(board.period);
  const [half, setHalf] = useState<InningHalf>(inning?.half ?? 'Top');
  useEffect(() => {
    if (inning) setHalf(inning.half);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.period]);

  return (
    <>
      {rules.innings && (
        <>
          <Segmented<InningHalf>
            label="Top or bottom of the inning"
            value={half}
            onChange={(h) => {
              setHalf(h);
              if (inning) onPick(inningLabel(h, inning.inning));
            }}
            options={[
              { value: 'Top', label: 'Top ▲' },
              { value: 'Bot', label: 'Bottom ▼' },
            ]}
          />
          <div className="chips period-chips">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
              const label = inningLabel(half, n);
              return (
                <button type="button" key={n} className={`chip${board.period === label ? ' on' : ''}`} onClick={() => onPick(label)}>
                  {n}
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="chips period-chips">
        {rules.periods.map((p) => (
          <button type="button" key={p} className={`chip${board.period === p ? ' on' : ''}`} onClick={() => onPick(board.period === p ? '' : p)}>
            {p}
          </button>
        ))}
      </div>
      <TextSetting label="Or type it" value={board.period} placeholder="e.g. 2nd OT" max={MAX_PERIOD} onSave={async (p) => onPick(p)} />
    </>
  );
}

/** A text box that saves when you leave it (or press Enter). */
function TextSetting({
  label,
  value,
  placeholder,
  max,
  onSave,
}: {
  label: string;
  value: string;
  placeholder: string;
  max: number;
  onSave: (value: string) => Promise<void> | void;
}) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);
  const commit = () => {
    const next = text.trim();
    if (next !== value) void onSave(next);
  };
  return (
    <Field label={label}>
      <input
        value={text}
        maxLength={max}
        placeholder={placeholder}
        onFocus={() => (focused.current = true)}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          focused.current = false;
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </Field>
  );
}

function FinalSlideDialog({
  board,
  playlists,
  defaultPlaylist,
  today,
  onClose,
  onDone,
  onError,
}: {
  board: Scoreboard;
  playlists: { id: string; name: string }[];
  defaultPlaylist: string | null;
  today: string;
  onClose: () => void;
  onDone: (playlistName: string) => void;
  onError: (e: unknown) => void;
}) {
  const [playlistId, setPlaylistId] = useState(defaultPlaylist ?? '');
  const [busy, setBusy] = useState(false);
  const sport = SPORT_RULES[board.sport]?.label ?? '';

  const add = async () => {
    const playlist = playlists.find((p) => p.id === playlistId);
    if (!playlist) return;
    setBusy(true);
    try {
      await addSlides(playlist.id, [
        {
          kind: 'text',
          enabled: true,
          template: 'score',
          title: board.sport === 'other' ? '' : sport,
          body: '',
          end_date: addDays(today, 7),
          design: {
            icon: 'trophy',
            kicker: 'Final',
            logo: true,
            pattern: 'none',
            align: 'left',
            background: 'dark',
            home: board.home_name,
            away: board.away_name || 'Visitors',
            home_score: String(board.home_score),
            away_score: String(board.away_score),
            when: board.note,
          },
        },
      ]);
      onDone(playlist.name);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Make a Final Score slide"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={busy} disabled={!playlistId} onClick={add}>
            Add the slide
          </Button>
        </>
      }
    >
      <p className="muted">
        {board.home_name || 'Home'} {board.home_score}–{board.away_score} {board.away_name || 'Visitors'}. The slide goes at the end of the slideshow
        and turns off by itself after a week. You can change it on the Slideshow page.
      </p>
      {playlists.length > 1 && (
        <Field label="Add it to">
          <select value={playlistId} onChange={(e) => setPlaylistId(e.target.value)}>
            {playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      )}
    </Modal>
  );
}
