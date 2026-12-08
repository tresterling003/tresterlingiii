import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { daySchedule, rowStatuses } from '../../shared/schedule';
import { addDays, formatDateLong, formatTimeRange, relativeDayLabel, zonedNow } from '../../shared/time';
import type { ItineraryItem } from '../../shared/types';
import { clearItinerary, copyItinerary, deleteItinerary, listCategories, listEvents, listItinerary, saveItinerary } from '../api';
import { go, useApp } from '../App';
import { Button, Card, Empty, ErrorNote, Field, IconButton, Loading, Modal, useFeedback, useLoad } from '../ui';
import { ScheduleTabs } from '../components/ScheduleTabs';

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '');

export function TodayPage() {
  const { settings } = useApp();
  const { toast, fail, confirm } = useFeedback();
  const today = zonedNow(settings.timezone).date;
  const [date, setDate] = useState(today);
  const items = useLoad(() => listItinerary(date), [date]);
  const calendar = useLoad(async () => {
    const [events, categories] = await Promise.all([listEvents(), listCategories()]);
    const byId = Object.fromEntries(categories.map((c) => [c.id, c]));
    return events.map((e) => ({
      ...e,
      category: e.category_id ? byId[e.category_id]?.name ?? null : null,
      color: e.category_id ? byId[e.category_id]?.color ?? null : null,
    }));
  });
  const [editing, setEditing] = useState<ItineraryItem | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);

  const rows = daySchedule(calendar.data ?? [], items.data ?? [], date);
  const statuses = date === today ? rowStatuses(rows, zonedNow(settings.timezone).minutes) : null;
  const fromCalendar = rows.filter((r) => r.source === 'calendar');

  const clearDay = async () => {
    const ok = await confirm({
      title: `Clear the entries for ${formatDateLong(date)}?`,
      message: 'All entries you added for this day are removed. Calendar events are not touched.',
      confirm: 'Clear day',
      danger: true,
    });
    if (!ok) return;
    try {
      await clearItinerary(date);
      toast('Day cleared.');
      void items.reload();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className="page">
      <ScheduleTabs current="today" />
      <header className="page-header">
        <div>
          <h1>Today's Schedule</h1>
          <p className="intro">What's happening hour by hour. It shows in the TV sidebar, and the current item gets a “NOW” tag.</p>
        </div>
      </header>

      <div className="date-switch">
        <IconButton label="Previous day" onClick={() => setDate(addDays(date, -1))}>
          <ChevronLeft size={24} />
        </IconButton>
        <div className="date-switch-label">
          <strong>{relativeDayLabel(date, today)}</strong>
          <span>{formatDateLong(date)}</span>
        </div>
        <IconButton label="Next day" onClick={() => setDate(addDays(date, 1))}>
          <ChevronRight size={24} />
        </IconButton>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Pick a day" />
        {date !== today && (
          <Button variant="ghost" onClick={() => setDate(today)}>
            Back to today
          </Button>
        )}
      </div>

      <div className="today-layout">
        <div>
          <AddItemForm date={date} onAdded={() => void items.reload()} />

          <Card
            title="Entries for this day"
            actions={
              <>
                <Button variant="ghost" icon={<Copy size={18} />} onClick={() => setCopyOpen(true)}>
                  Copy from another day
                </Button>
                {(items.data?.length ?? 0) > 0 && (
                  <Button variant="ghost" className="danger-text" icon={<Trash2 size={18} />} onClick={clearDay}>
                    Clear
                  </Button>
                )}
              </>
            }
          >
            {items.error ? (
              <ErrorNote error={items.error} onRetry={items.reload} />
            ) : !items.data ? (
              <Loading />
            ) : items.data.length === 0 ? (
              <Empty icon={<ClipboardList size={32} />} title="Nothing added for this day">
                <p>Use the form above, or copy a day you already typed in.</p>
              </Empty>
            ) : (
              <ul className="itinerary-list">
                {items.data.map((item) => (
                  <li key={item.id}>
                    <span className="it-time">{item.start_time ? formatTimeRange(item.start_time, item.end_time) : 'All day'}</span>
                    <span className="it-title">
                      <strong>{item.title}</strong>
                      {item.location && <small>{item.location}</small>}
                    </span>
                    <IconButton label={`Edit ${item.title}`} onClick={() => setEditing(item)}>
                      <Pencil size={20} />
                    </IconButton>
                    <IconButton
                      label={`Delete ${item.title}`}
                      onClick={async () => {
                        try {
                          await deleteItinerary(item.id);
                          toast('Removed.');
                          void items.reload();
                        } catch (e) {
                          fail(e);
                        }
                      }}
                    >
                      <Trash2 size={20} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {fromCalendar.length > 0 && (
            <Card
              title="Also on this day (from the Calendar)"
              actions={
                <Button variant="ghost" icon={<CalendarDays size={18} />} onClick={() => go('calendar')}>
                  Open Calendar
                </Button>
              }
            >
              <ul className="itinerary-list readonly">
                {fromCalendar.map((r) => (
                  <li key={r.id}>
                    <span className="it-time">{r.allDay ? 'All day' : formatTimeRange(r.start, r.end)}</span>
                    <span className="it-title">
                      <strong>
                        {r.color && <span className="cat-dot" style={{ background: r.color }} />}
                        {r.title}
                      </strong>
                      {r.location && <small>{r.location}</small>}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Card title="How it looks on the TV" className="tv-list-card">
          {rows.length === 0 ? (
            <p className="muted">Nothing scheduled. The TV shows upcoming calendar events instead.</p>
          ) : (
            <ul className="tv-schedule">
              {rows.map((r, i) => (
                <li key={r.id} className={statuses?.[i] ?? ''}>
                  <span className="tv-time">{r.allDay ? 'ALL DAY' : formatTimeRange(r.start, r.end)}</span>
                  <span className="tv-title">
                    {r.color && <span className="cat-dot" style={{ background: r.color }} />}
                    {r.title}
                    {statuses?.[i] === 'now' && <span className="now-tag">NOW</span>}
                  </span>
                  {r.location && <span className="tv-loc">{r.location}</span>}
                </li>
              ))}
            </ul>
          )}
          {statuses && <p className="muted small">Past items drop off the TV automatically.</p>}
        </Card>
      </div>

      {editing && (
        <EditItem
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void items.reload();
          }}
        />
      )}
      {copyOpen && (
        <CopyDay
          to={date}
          onClose={() => setCopyOpen(false)}
          onCopied={() => {
            setCopyOpen(false);
            void items.reload();
          }}
        />
      )}
    </div>
  );
}

function ItemFields({
  value,
  onChange,
}: {
  value: { start: string; end: string; title: string; location: string };
  onChange: (v: { start: string; end: string; title: string; location: string }) => void;
}) {
  return (
    <div className="item-fields">
      <Field label="Starts" className="f-time">
        <input type="time" value={value.start} onChange={(e) => onChange({ ...value, start: e.target.value })} />
      </Field>
      <Field label="Ends (optional)" className="f-time">
        <input type="time" value={value.end} onChange={(e) => onChange({ ...value, end: e.target.value })} />
      </Field>
      <Field label="What" className="f-title">
        <input value={value.title} maxLength={120} onChange={(e) => onChange({ ...value, title: e.target.value })} placeholder="e.g. U12 Volleyball Practice" />
      </Field>
      <Field label="Where (optional)" className="f-loc">
        <input value={value.location} maxLength={80} onChange={(e) => onChange({ ...value, location: e.target.value })} placeholder="e.g. Court 2" />
      </Field>
    </div>
  );
}

const blank = { start: '', end: '', title: '', location: '' };

function AddItemForm({ date, onAdded }: { date: string; onAdded: () => void }) {
  const { toast, fail } = useFeedback();
  const [value, setValue] = useState(blank);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.title.trim()) return;
    setBusy(true);
    try {
      await saveItinerary({
        item_date: date,
        start_time: value.start || null,
        end_time: value.start && value.end ? value.end : null,
        title: value.title.trim(),
        location: value.location.trim(),
      });
      toast('Added.');
      // Keep the end time as the next start: handy when typing a full day in order.
      setValue({ ...blank, start: value.end || '' });
      onAdded();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card add-item" onSubmit={submit}>
      <h2>Add to this day</h2>
      <ItemFields value={value} onChange={setValue} />
      <p className="muted small">No start time = shows as “All day”.</p>
      <Button type="submit" variant="primary" big icon={<Plus size={20} />} busy={busy} disabled={!value.title.trim()}>
        Add
      </Button>
    </form>
  );
}

function EditItem({ item, onClose, onSaved }: { item: ItineraryItem; onClose: () => void; onSaved: () => void }) {
  const { toast, fail } = useFeedback();
  const [value, setValue] = useState({
    start: hhmm(item.start_time),
    end: hhmm(item.end_time),
    title: item.title,
    location: item.location,
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await saveItinerary({
        id: item.id,
        item_date: item.item_date,
        start_time: value.start || null,
        end_time: value.start && value.end ? value.end : null,
        title: value.title.trim(),
        location: value.location.trim(),
      });
      toast('Saved.');
      onSaved();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Edit entry"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" big onClick={save} busy={busy} disabled={!value.title.trim()}>
            Save
          </Button>
        </>
      }
    >
      <ItemFields value={value} onChange={setValue} />
    </Modal>
  );
}

function CopyDay({ to, onClose, onCopied }: { to: string; onClose: () => void; onCopied: () => void }) {
  const { toast, fail } = useFeedback();
  const [from, setFrom] = useState(addDays(to, -7));
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Copy entries from another day"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            big
            busy={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const n = await copyItinerary(from, to);
                toast(n ? `Copied ${n} entr${n === 1 ? 'y' : 'ies'}.` : 'That day has no entries to copy.', n ? 'ok' : 'info');
                if (n) onCopied();
              } catch (e) {
                fail(e);
              } finally {
                setBusy(false);
              }
            }}
          >
            Copy
          </Button>
        </>
      }
    >
      <p className="muted">Handy when this week looks like last week. Entries are added to {formatDateLong(to)}.</p>
      <div className="chips">
        {[-1, -7, -14].map((d) => (
          <button type="button" key={d} className={`chip${from === addDays(to, d) ? ' on' : ''}`} onClick={() => setFrom(addDays(to, d))}>
            {d === -1 ? 'The day before' : d === -7 ? 'Same day last week' : 'Two weeks ago'}
          </button>
        ))}
      </div>
      <Field label="Copy from">
        <input type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
      </Field>
    </Modal>
  );
}
