/* Calendar page: calendars that update themselves (game schedules from an iCal / .ics link). */
import { AlertTriangle, Check, Link2, RefreshCw, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { formatDateLong, formatTime, timeAgo } from '../../shared/time';
import type { CalendarFeed, Category } from '../../shared/types';
import { checkFeed, deleteFeed, listFeeds, saveFeed, syncFeedNow, type FeedPreview } from '../api';
import { Button, ErrorNote, Field, IconButton, Loading, Modal, Toggle, useFeedback, useLoad } from '../ui';

export function CalendarFeeds({ categories, onClose, onChanged }: { categories: Category[]; onClose: () => void; onChanged: () => void }) {
  const { toast, fail, confirm } = useFeedback();
  const feeds = useLoad(listFeeds);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('');
  const [preview, setPreview] = useState<{ url: string; data: FeedPreview } | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState<'check' | 'add' | string | null>(null);
  const list = feeds.data ?? [];

  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!url.trim()) return;
    setBusy('check');
    setProblem('');
    setPreview(null);
    try {
      setPreview({ url: url.trim(), data: await checkFeed(url.trim()) });
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    if (!preview || !name.trim()) return;
    setBusy('add');
    try {
      const feed = await saveFeed({ name: name.trim(), url: preview.url, category_id: category || null, enabled: true });
      const count = await syncFeedNow(feed.id).catch(() => null);
      toast(
        count === null ? 'Calendar added. Its events will appear within the hour.' : `Calendar added with ${count} event${count === 1 ? '' : 's'}.`,
      );
      setName('');
      setUrl('');
      setCategory('');
      setPreview(null);
      void feeds.reload();
      onChanged();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const syncNow = async (feed: CalendarFeed) => {
    setBusy(feed.id);
    try {
      const count = await syncFeedNow(feed.id);
      toast(`Updated: ${count} event${count === 1 ? '' : 's'}.`);
      onChanged();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
      void feeds.reload();
    }
  };

  const change = async (feed: CalendarFeed, patch: Partial<CalendarFeed>) => {
    feeds.setData(list.map((f) => (f.id === feed.id ? { ...f, ...patch } : f)));
    try {
      await saveFeed({ ...feed, ...patch });
      if ('category_id' in patch) {
        await syncFeedNow(feed.id).catch(() => undefined);
        onChanged();
      }
    } catch (err) {
      fail(err);
      void feeds.reload();
    }
  };

  const remove = async (feed: CalendarFeed) => {
    const ok = await confirm({
      title: `Remove “${feed.name}”?`,
      message: `Its ${feed.event_count} event${feed.event_count === 1 ? '' : 's'} are removed from the Lobby TV calendar too. The calendar itself is not changed.`,
      confirm: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteFeed(feed.id);
      toast('Calendar removed.');
      void feeds.reload();
      onChanged();
    } catch (err) {
      fail(err);
    }
  };

  return (
    <Modal title="Calendars that update themselves" onClose={onClose} wide>
      <p className="muted">
        Paste the link of an online calendar, like your team’s game schedule. Lobby TV copies its events onto the calendar and checks for changes
        every hour, so new games, moved times and cancellations show up on the TVs by themselves.
      </p>

      {feeds.error ? (
        <ErrorNote error={feeds.error} onRetry={feeds.reload} />
      ) : !feeds.data ? (
        <Loading />
      ) : (
        list.length > 0 && (
          <ul className="plain-list feed-list">
            {list.map((f) => (
              <li key={f.id} className={f.enabled ? '' : 'is-off'}>
                <div className="feed-head">
                  <Link2 size={18} aria-hidden />
                  <strong>{f.name}</strong>
                  <Button variant="ghost" icon={<RefreshCw size={16} />} busy={busy === f.id} onClick={() => void syncNow(f)}>
                    Update now
                  </Button>
                  <IconButton label={`Remove ${f.name}`} onClick={() => void remove(f)}>
                    <Trash2 size={18} />
                  </IconButton>
                </div>
                {f.last_error ? (
                  <p className="feed-status error">
                    <AlertTriangle size={16} aria-hidden /> {f.last_error}
                  </p>
                ) : (
                  <p className="feed-status">
                    {f.last_synced_at
                      ? `${f.event_count} event${f.event_count === 1 ? '' : 's'} · updated ${timeAgo(f.last_synced_at)}`
                      : 'Not read yet'}
                  </p>
                )}
                <div className="feed-controls">
                  <select
                    aria-label={`Category for ${f.name}`}
                    value={f.category_id ?? ''}
                    onChange={(e) => void change(f, { category_id: e.target.value || null })}
                  >
                    <option value="">No category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <Toggle checked={f.enabled} onChange={(v) => void change(f, { enabled: v })} label="Keep updating" />
                </div>
              </li>
            ))}
          </ul>
        )
      )}

      <form className="feed-add" onSubmit={check}>
        <h3>Add a calendar link</h3>
        <Field
          label="Calendar link"
          hint={
            <>
              Look for <em>Subscribe</em>, <em>iCal</em>, <em>.ics</em> or <em>Sync to calendar</em> on the schedule website. In Google Calendar:
              Settings → the calendar → <em>Secret address in iCal format</em>.
            </>
          }
        >
          <input
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setPreview(null);
              setProblem('');
            }}
            placeholder="https://… or webcal://…"
            spellCheck={false}
            autoComplete="off"
          />
        </Field>
        {!preview && (
          <Button type="submit" busy={busy === 'check'} disabled={!url.trim()}>
            Check the link
          </Button>
        )}
        {problem && (
          <p className="note note-error">
            <AlertTriangle size={18} aria-hidden /> {problem}
          </p>
        )}
        {preview && (
          <>
            <div className="feed-preview">
              <p>
                <Check size={18} aria-hidden />{' '}
                <strong>
                  Found {preview.data.count} event{preview.data.count === 1 ? '' : 's'}
                </strong>
                {preview.data.upcoming.length > 0 ? '. Coming up:' : ', none coming up.'}
              </p>
              {preview.data.upcoming.length > 0 && (
                <ul className="plain-list">
                  {preview.data.upcoming.map((e, i) => (
                    <li key={i}>
                      <span className="muted">
                        {formatDateLong(e.date)}
                        {e.start ? ` · ${formatTime(e.start)}` : ''}
                      </span>{' '}
                      {e.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="row-2">
              <Field label="Name">
                <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Raider Basketball" />
              </Field>
              <Field label="Category">
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">No category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Button variant="primary" busy={busy === 'add'} disabled={!name.trim()} onClick={() => void add()}>
              Add this calendar
            </Button>
          </>
        )}
      </form>
    </Modal>
  );
}
