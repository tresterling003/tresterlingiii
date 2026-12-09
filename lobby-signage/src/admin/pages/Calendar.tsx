import { CalendarDays, ChevronLeft, ChevronRight, Link2, Palette, Plus, Repeat, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { occurrencesBetween, repeatDays, type Occurrence } from '../../shared/schedule';
import {
  addDays,
  dowOf,
  formatDateLong,
  formatMonthYear,
  formatTimeRange,
  formatWeekday,
  toISODate,
  parseISODate,
  zonedNow,
} from '../../shared/time';
import type { CalendarEvent, Category } from '../../shared/types';
import { deleteCategory, deleteEvent, listCategories, listEvents, listFeeds, saveCategory, saveEvent, skipOccurrence, type EventDraft } from '../api';
import { useApp } from '../App';
import { Button, Card, Empty, ErrorNote, Field, IconButton, Loading, Modal, Segmented, Toggle, useFeedback, useLoad } from '../ui';
import { CalendarFeeds } from '../components/CalendarFeeds';
import { ScheduleTabs } from '../components/ScheduleTabs';

const DAY_LETTERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '');

function monthStart(date: string) {
  return `${date.slice(0, 7)}-01`;
}
function addMonths(first: string, n: number) {
  const d = parseISODate(first);
  d.setUTCMonth(d.getUTCMonth() + n, 1);
  return toISODate(d);
}

type Occ = Occurrence<CalendarEvent>;

export function CalendarPage() {
  const { settings } = useApp();
  const today = zonedNow(settings.timezone).date;
  const data = useLoad(async () => {
    const [events, categories, feeds] = await Promise.all([listEvents(), listCategories(), listFeeds()]);
    return { events, categories, feeds };
  });
  const [view, setView] = useState<'month' | 'list'>(() => (window.innerWidth < 760 ? 'list' : 'month'));
  const [month, setMonth] = useState(monthStart(today));
  const [editing, setEditing] = useState<{ event: CalendarEvent | null; date: string; occurrence?: string } | null>(null);
  const [dayOpen, setDayOpen] = useState<string | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);
  const [feedsOpen, setFeedsOpen] = useState(false);
  const [imported, setImported] = useState<Occ | null>(null);

  const events = data.data?.events ?? [];
  const categories = data.data?.categories ?? [];
  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);
  const feedName = (e: CalendarEvent) => (e.feed_id ? (data.data?.feeds.find((f) => f.id === e.feed_id)?.name ?? 'a calendar link') : '');
  const colorOf = (e: CalendarEvent) => (e.category_id ? catById[e.category_id]?.color : undefined) ?? '#6C757D';

  const gridStart = addDays(month, -dowOf(month));
  const gridEnd = addDays(gridStart, 41);
  const monthOccs = useMemo(() => occurrencesBetween(events, gridStart, gridEnd), [events, gridStart, gridEnd]);
  const listOccs = useMemo(() => occurrencesBetween(events, today, addDays(today, 60)), [events, today]);

  const byDate = useMemo(() => {
    const map: Record<string, Occ[]> = {};
    for (const o of view === 'month' ? monthOccs : listOccs) (map[o.date] ??= []).push(o);
    return map;
  }, [monthOccs, listOccs, view]);

  const openOcc = (o: Occ) => (o.event.feed_id ? setImported(o) : setEditing({ event: o.event, date: o.event.event_date, occurrence: o.date }));
  const openNew = (date: string) => setEditing({ event: null, date });

  return (
    <div className="page">
      <ScheduleTabs current="calendar" />
      <header className="page-header">
        <div>
          <h1>Calendar</h1>
          <p className="intro">Games, practices, camps and other events. The TVs show the next 7 days, and today's events in the schedule.</p>
        </div>
        <div className="page-actions">
          <Button variant="ghost" icon={<Palette size={18} />} onClick={() => setCatsOpen(true)}>
            Categories
          </Button>
          <Button variant="ghost" icon={<Link2 size={18} />} onClick={() => setFeedsOpen(true)}>
            Calendar links
          </Button>
          <Button variant="primary" big icon={<Plus size={22} />} onClick={() => openNew(today)}>
            Add event
          </Button>
        </div>
      </header>

      <div className="cal-toolbar">
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: 'Month' },
            { value: 'list', label: 'List' },
          ]}
        />
        {view === 'month' && (
          <div className="month-nav">
            <IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft size={22} />
            </IconButton>
            <strong>{formatMonthYear(month)}</strong>
            <IconButton label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight size={22} />
            </IconButton>
            {month !== monthStart(today) && (
              <Button variant="ghost" onClick={() => setMonth(monthStart(today))}>
                Today
              </Button>
            )}
          </div>
        )}
      </div>

      {data.error ? (
        <ErrorNote error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <Loading />
      ) : view === 'month' ? (
        <div className="month-grid" role="grid">
          {DAY_LETTERS.map((d) => (
            <div key={d} className="month-dow" role="columnheader">
              {d}
            </div>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const date = addDays(gridStart, i);
            const occs = byDate[date] ?? [];
            const outside = date.slice(0, 7) !== month.slice(0, 7);
            return (
              <div
                key={date}
                role="gridcell"
                className={`month-day${outside ? ' outside' : ''}${date === today ? ' today' : ''}${date < today ? ' past' : ''}`}
                onClick={() => (occs.length ? setDayOpen(date) : openNew(date))}
              >
                <span className="month-num">{Number(date.slice(8))}</span>
                {occs.slice(0, 3).map((o) => (
                  <button
                    type="button"
                    key={o.event.id}
                    className="month-event"
                    style={{ borderLeftColor: colorOf(o.event) }}
                    onClick={(e) => {
                      e.stopPropagation();
                      openOcc(o);
                    }}
                  >
                    {!o.allDay && <span className="me-time">{formatTimeRange(o.start, null)}</span>} {o.event.title}
                  </button>
                ))}
                {occs.length > 3 && <span className="month-more">+{occs.length - 3} more</span>}
              </div>
            );
          })}
        </div>
      ) : listOccs.length === 0 ? (
        <Empty icon={<CalendarDays size={36} />} title="No events in the next 60 days">
          <Button variant="primary" onClick={() => openNew(today)}>
            Add an event
          </Button>
        </Empty>
      ) : (
        <div className="agenda">
          {Object.entries(byDate).map(([date, occs]) => (
            <Card key={date} title={`${formatDateLong(date)}${date === today ? ' · Today' : date === addDays(today, 1) ? ' · Tomorrow' : ''}`}>
              <ul className="agenda-list">
                {occs.map((o) => (
                  <li key={o.event.id}>
                    <button type="button" onClick={() => openOcc(o)}>
                      <span className="cat-bar" style={{ background: colorOf(o.event) }} />
                      <span className="ag-time">{o.allDay ? 'All day' : formatTimeRange(o.start, o.end)}</span>
                      <span className="ag-title">
                        <strong>{o.event.title}</strong>
                        <small>
                          {[
                            o.event.location,
                            o.event.category_id ? catById[o.event.category_id]?.name : '',
                            o.event.repeat_weekly ? 'Repeats weekly' : '',
                            o.event.feed_id ? `From ${feedName(o.event)}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {dayOpen && (
        <Modal
          title={formatDateLong(dayOpen)}
          onClose={() => setDayOpen(null)}
          footer={
            <Button
              variant="primary"
              icon={<Plus size={18} />}
              onClick={() => {
                const d = dayOpen;
                setDayOpen(null);
                openNew(d);
              }}
            >
              Add event on this day
            </Button>
          }
        >
          <ul className="agenda-list">
            {(byDate[dayOpen] ?? []).map((o) => (
              <li key={o.event.id}>
                <button
                  type="button"
                  onClick={() => {
                    setDayOpen(null);
                    openOcc(o);
                  }}
                >
                  <span className="cat-bar" style={{ background: colorOf(o.event) }} />
                  <span className="ag-time">{o.allDay ? 'All day' : formatTimeRange(o.start, o.end)}</span>
                  <span className="ag-title">
                    <strong>{o.event.title}</strong>
                    {o.event.location && <small>{o.event.location}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {editing && (
        <EventEditor
          event={editing.event}
          date={editing.date}
          occurrence={editing.occurrence}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void data.reload();
          }}
        />
      )}
      {imported && (
        <Modal title={imported.event.title} onClose={() => setImported(null)} footer={<Button onClick={() => setImported(null)}>Close</Button>}>
          <p>
            <strong>{formatDateLong(imported.date)}</strong>
            {imported.allDay ? ' · All day' : ` · ${formatTimeRange(imported.start, imported.end)}`}
          </p>
          {imported.event.location && <p>{imported.event.location}</p>}
          {imported.event.notes && <p className="muted">{imported.event.notes}</p>}
          <p className="note feed-note">
            <Link2 size={18} aria-hidden />
            <span>
              This comes from <strong>{feedName(imported.event)}</strong>, so it can’t be changed here. Change it in that calendar: Lobby TV picks up
              changes within the hour (or tap <em>Update now</em> under Calendar links).
            </span>
          </p>
        </Modal>
      )}
      {feedsOpen && <CalendarFeeds categories={categories} onClose={() => setFeedsOpen(false)} onChanged={() => void data.reload()} />}
      {catsOpen && <CategoriesEditor categories={categories} onClose={() => setCatsOpen(false)} onChanged={() => void data.reload()} />}
    </div>
  );
}

function EventEditor({
  event,
  date,
  occurrence,
  categories,
  onClose,
  onSaved,
}: {
  event: CalendarEvent | null;
  date: string;
  occurrence?: string;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast, fail, confirm } = useFeedback();
  const [draft, setDraft] = useState<EventDraft>(() =>
    event
      ? { ...event, start_time: hhmm(event.start_time) || null, end_time: hhmm(event.end_time) || null }
      : {
          title: '',
          location: '',
          category_id: categories[0]?.id ?? null,
          event_date: date,
          all_day: false,
          start_time: '18:00',
          end_time: '19:30',
          repeat_weekly: false,
          repeat_days: [],
          repeat_until: null,
          skip_dates: [],
          notes: '',
        },
  );
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<EventDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const days = draft.repeat_weekly ? repeatDays(draft) : [];
  const repeating = Boolean(event?.repeat_weekly);

  const problems: string[] = [];
  if (!draft.title.trim()) problems.push('Give the event a name.');
  if (!draft.all_day && !draft.start_time) problems.push('Add a start time, or turn on “All day”.');
  if (draft.repeat_weekly && draft.repeat_until && draft.repeat_until < draft.event_date) problems.push('“Repeat until” is before the first day.');

  const save = async () => {
    if (problems.length) return;
    setBusy(true);
    try {
      await saveEvent({
        ...draft,
        title: draft.title.trim(),
        location: draft.location.trim(),
        start_time: draft.all_day ? null : draft.start_time,
        end_time: draft.all_day ? null : draft.end_time || null,
        repeat_days: draft.repeat_weekly ? days : [],
        repeat_until: draft.repeat_weekly ? draft.repeat_until || null : null,
      });
      toast(event ? 'Event saved.' : 'Event added.');
      onSaved();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (scope: 'one' | 'all') => {
    if (!event) return;
    const ok = await confirm({
      title: scope === 'one' ? `Skip ${formatDateLong(occurrence!)} only?` : repeating ? 'Delete every week of this event?' : 'Delete this event?',
      message: scope === 'one' ? 'The other weeks stay on the calendar.' : "This can't be undone.",
      confirm: scope === 'one' ? 'Skip this day' : 'Delete',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      if (scope === 'one') await skipOccurrence(event, occurrence!);
      else await deleteEvent(event.id);
      toast(scope === 'one' ? 'That day was removed.' : 'Event deleted.');
      onSaved();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };

  const toggleDay = (d: number) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort();
    set({ repeat_days: next.length ? next : [dowOf(draft.event_date)] });
  };

  return (
    <Modal
      title={event ? 'Edit event' : 'New event'}
      onClose={onClose}
      footer={
        <>
          {event && repeating && occurrence && (
            <Button variant="ghost" className="danger-text" onClick={() => remove('one')} disabled={busy}>
              Skip this day
            </Button>
          )}
          {event && (
            <Button variant="ghost" className="danger-text" icon={<Trash2 size={18} />} onClick={() => remove('all')} disabled={busy}>
              {repeating ? 'Delete all' : 'Delete'}
            </Button>
          )}
          <span className="spacer" />
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" big onClick={save} busy={busy} disabled={problems.length > 0}>
            {event ? 'Save' : 'Add event'}
          </Button>
        </>
      }
    >
      {repeating && occurrence && (
        <p className="note">
          <Repeat size={16} /> This repeats every week. Changes here apply to every week.
        </p>
      )}
      <Field label="Event name">
        <input
          value={draft.title}
          maxLength={120}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="e.g. Varsity Basketball vs. Lincoln"
        />
      </Field>
      <div className="row-2">
        <Field label={draft.repeat_weekly ? 'First day' : 'Date'}>
          <input type="date" value={draft.event_date} onChange={(e) => e.target.value && set({ event_date: e.target.value })} />
        </Field>
        <Field label="Category">
          <div className="cat-select">
            <span className="cat-dot" style={{ background: categories.find((c) => c.id === draft.category_id)?.color ?? '#6C757D' }} />
            <select value={draft.category_id ?? ''} onChange={(e) => set({ category_id: e.target.value || null })}>
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </Field>
      </div>
      <Toggle checked={draft.all_day} onChange={(v) => set({ all_day: v })} label="All day" />
      {!draft.all_day && (
        <div className="row-2">
          <Field label="Starts">
            <input type="time" value={draft.start_time ?? ''} onChange={(e) => set({ start_time: e.target.value || null })} />
          </Field>
          <Field label="Ends (optional)">
            <input type="time" value={draft.end_time ?? ''} onChange={(e) => set({ end_time: e.target.value || null })} />
          </Field>
        </div>
      )}
      <Field label="Where (optional)">
        <input value={draft.location} maxLength={80} onChange={(e) => set({ location: e.target.value })} placeholder="e.g. Main Gym" />
      </Field>

      <Toggle
        checked={draft.repeat_weekly}
        onChange={(v) => set({ repeat_weekly: v, repeat_days: v ? [dowOf(draft.event_date)] : [] })}
        label="Repeats every week"
      />
      {draft.repeat_weekly && (
        <div className="repeat-box">
          <span className="field-label">On these days</span>
          <div className="day-picker">
            {DAY_LETTERS.map((d, i) => (
              <button type="button" key={d} className={days.includes(i) ? 'on' : ''} aria-pressed={days.includes(i)} onClick={() => toggleDay(i)}>
                {d}
              </button>
            ))}
          </div>
          <Field label="Until (optional)" hint="Leave empty to keep repeating.">
            <input
              type="date"
              value={draft.repeat_until ?? ''}
              min={draft.event_date}
              onChange={(e) => set({ repeat_until: e.target.value || null })}
            />
          </Field>
          {draft.skip_dates.length > 0 && (
            <p className="muted small">
              Skipped: {draft.skip_dates.map((d) => formatWeekday(d).slice(0, 3) + ' ' + d.slice(5).replace('-', '/')).join(', ')}{' '}
              <button type="button" className="link-btn" onClick={() => set({ skip_dates: [] })}>
                Bring them back
              </button>
            </p>
          )}
        </div>
      )}
      {problems.length > 0 && draft.title && <p className="note note-error">{problems[0]}</p>}
    </Modal>
  );
}

const SWATCHES = ['#D62828', '#E76F51', '#F2A900', '#2A9D8F', '#457B9D', '#1D4E89', '#7B2CBF', '#C2185B', '#6C757D', '#2E7D32'];

function CategoriesEditor({ categories, onClose, onChanged }: { categories: Category[]; onClose: () => void; onChanged: () => void }) {
  const { toast, fail, confirm } = useFeedback();
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(SWATCHES[3]);

  const run = async (fn: () => Promise<void>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      onChanged();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Modal title="Event categories" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <p className="muted">Each category has a color, shown next to its events on the TV.</p>
      <ul className="plain-list">
        {categories.map((c) => (
          <CategoryRow
            key={c.id}
            category={c}
            onSave={(patch, ok) => void run(() => saveCategory({ ...c, ...patch }), ok)}
            onDelete={async () => {
              const yes = await confirm({
                title: `Delete “${c.name}”?`,
                message: 'Events in it stay on the calendar, with no category.',
                confirm: 'Delete',
                danger: true,
              });
              if (yes) void run(() => deleteCategory(c.id), 'Category deleted.');
            }}
          />
        ))}
      </ul>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          const name = newName.trim();
          if (!name) return;
          void run(async () => {
            await saveCategory({ name, color: newColor });
            setNewName('');
          }, 'Category added.');
        }}
      >
        <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value.toUpperCase())} aria-label="New category color" />
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New category" maxLength={40} />
        <Button type="submit" icon={<Plus size={18} />} disabled={!newName.trim()}>
          Add
        </Button>
      </form>
    </Modal>
  );
}

function CategoryRow({
  category,
  onSave,
  onDelete,
}: {
  category: Category;
  onSave: (patch: Partial<Category>, ok?: string) => void;
  onDelete: () => void;
}) {
  const [color, setColor] = useState(category.color);
  // Color pickers fire while dragging: save once the choice settles.
  useEffect(() => {
    if (color.toUpperCase() === category.color.toUpperCase()) return;
    const t = setTimeout(() => onSave({ color: color.toUpperCase() }, 'Color saved.'), 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [color]);
  return (
    <li className="cat-row">
      <input type="color" value={color} aria-label={`Color for ${category.name}`} onChange={(e) => setColor(e.target.value)} />
      <input
        defaultValue={category.name}
        maxLength={40}
        aria-label="Category name"
        onBlur={(e) => {
          const name = e.target.value.trim();
          if (name && name !== category.name) onSave({ name }, 'Renamed.');
        }}
      />
      <IconButton label={`Delete ${category.name}`} onClick={onDelete}>
        <Trash2 size={20} />
      </IconButton>
    </li>
  );
}
