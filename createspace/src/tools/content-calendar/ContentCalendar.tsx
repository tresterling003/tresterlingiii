import { CalendarDays, Check, ChevronLeft, ChevronRight, Download, List, Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { useCloud } from '@/cloud/CloudProvider';
import { newId } from '@/cloud/projectModel';
import { describeError } from '@/cloud/runtime';
import { CloudGate, LoadNotice } from '@/components/cloud/CloudGate';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, TextField } from '@/components/ui/Dialog';
import { cn } from '@/lib/cn';
import { saveFile } from '@/lib/saveFile';
import { useBusiness } from '@/tools/business-dashboard/useBusiness';
import { toCsv } from '@/tools/business-dashboard/model';
import {
  businessDates,
  EVENT_TYPES,
  eventsByDate,
  formatTime,
  fromISO,
  monthGrid,
  PLATFORMS,
  relativeDay,
  daysBetween,
  sortEvents,
  STATUS_LABELS,
  STATUSES,
  todayISO,
  typeInfo,
  type CalEvent,
  type EventStatus,
  type EventType,
} from './model';
import { useCalendar } from './useCalendar';

const WEEKDAYS = Array.from({ length: 7 }, (_, i) => new Date(2026, 10, 1 + i).toLocaleDateString(undefined, { weekday: 'short' }));
const longDate = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

export default function ContentCalendar() {
  return (
    <CloudGate feature="Content Calendar">
      <Calendar />
    </CloudGate>
  );
}

function Calendar() {
  const { downloads } = useCloud();
  const { events, state, save } = useCalendar();
  const business = useBusiness();
  const today = todayISO();
  const [view, setView] = useState<'month' | 'list'>('month');
  const [cursor, setCursor] = useState(() => ({ y: fromISO(today).getFullYear(), m: fromISO(today).getMonth() }));
  const [selected, setSelected] = useState(today);
  const [hidden, setHidden] = useState<Set<EventType>>(new Set());
  const [showBusiness, setShowBusiness] = useState(true);
  const [editing, setEditing] = useState<{ event?: CalEvent; date: string } | null>(null);
  const [notice, setNotice] = useState('');
  const fail = (e: unknown) => setNotice(describeError(e));

  const visible = useMemo(() => events.filter((e) => !hidden.has(e.type)), [events, hidden]);
  const byDate = useMemo(() => eventsByDate(visible), [visible]);
  const biz = useMemo(() => {
    const map = new Map<string, ReturnType<typeof businessDates>>();
    if (showBusiness) for (const b of businessDates(business.data.income, business.data.contracts)) map.set(b.date, [...(map.get(b.date) ?? []), b]);
    return map;
  }, [business.data.income, business.data.contracts, showBusiness]);

  const upsert = (e: CalEvent) => save((l) => (l.some((x) => x.id === e.id) ? l.map((x) => (x.id === e.id ? e : x)) : [...l, e])).catch(fail);
  const move = (id: string, date: string) => save((l) => l.map((x) => (x.id === id ? { ...x, date } : x))).catch(fail);
  const setStatus = (e: CalEvent, status: EventStatus) => upsert({ ...e, status });

  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const shift = (n: number) => setCursor((c) => ({ y: new Date(c.y, c.m + n, 1).getFullYear(), m: new Date(c.y, c.m + n, 1).getMonth() }));
  const goToday = () => {
    setCursor({ y: fromISO(today).getFullYear(), m: fromISO(today).getMonth() });
    setSelected(today);
  };

  const exportCsv = async () => {
    const rows = [['Date', 'Time', 'Title', 'Type', 'Status', 'Platforms', 'Notes'], ...[...events].sort(sortEvents).map((e) => [e.date, e.time, e.title, typeInfo(e.type).label, STATUS_LABELS[e.status], e.platforms.join('; '), e.notes])];
    try {
      await saveFile(new Blob([toCsv(rows)], { type: 'text/csv' }), `createspace-calendar-${today}.csv`, downloads);
      setNotice('Exported your calendar as a spreadsheet file.');
    } catch (e) {
      if ((e as { code?: string })?.code !== 'declined') fail(e);
    }
  };

  return (
    <div className="space-y-4">
      <LoadNotice state={state} />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Calendar view" className="inline-flex rounded-full bg-surface p-1 shadow-card">
          {(
            [
              ['month', 'Month', CalendarDays],
              ['list', 'List', List],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-bold', view === id ? 'bg-ink text-ink-contrast' : 'text-muted hover:text-fg')}
            >
              <Icon className="size-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        {view === 'month' && (
          <div className="flex items-center gap-1">
            <RoundBtn label="Previous month" onClick={() => shift(-1)}>
              <ChevronLeft />
            </RoundBtn>
            <h2 className="min-w-36 text-center font-display text-lg" aria-live="polite">
              {monthLabel}
            </h2>
            <RoundBtn label="Next month" onClick={() => shift(1)}>
              <ChevronRight />
            </RoundBtn>
            <Button size="sm" variant="ghost" onClick={goToday}>
              Today
            </Button>
          </div>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {events.length > 0 && (
            <Button size="sm" onClick={exportCsv}>
              <Download aria-hidden="true" /> Export
            </Button>
          )}
          <Button size="sm" variant="primary" onClick={() => setEditing({ date: view === 'month' ? selected : today })}>
            <Plus aria-hidden="true" /> Add
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div role="group" aria-label="Show types" className="flex flex-wrap items-center gap-1.5">
        {EVENT_TYPES.map((t) => {
          const on = !hidden.has(t.id);
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() =>
                setHidden((h) => {
                  const n = new Set(h);
                  if (n.has(t.id)) n.delete(t.id);
                  else n.add(t.id);
                  return n;
                })
              }
              className={cn('inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold shadow-card', on ? 'bg-surface text-fg' : 'bg-surface/50 text-muted line-through')}
            >
              <span className="size-2.5 rounded-full" style={{ background: t.color }} aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
        <label className="ml-1 inline-flex items-center gap-1.5 text-xs font-bold text-muted">
          <input type="checkbox" checked={showBusiness} onChange={(e) => setShowBusiness(e.target.checked)} className="size-4 accent-[var(--color-ink)]" />
          Business dates
        </label>
      </div>

      {notice && (
        <p role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2.5 text-sm font-bold shadow-card">
          {notice}
          <button type="button" aria-label="Dismiss message" onClick={() => setNotice('')} className="grid size-7 place-items-center rounded-full text-muted hover:text-fg">
            <X className="size-4" aria-hidden="true" />
          </button>
        </p>
      )}

      {view === 'month' ? (
        <>
          <section aria-label={monthLabel} className="panel overflow-hidden p-2 sm:p-3">
            <div className="grid grid-cols-7 gap-1 pb-1" aria-hidden="true">
              {WEEKDAYS.map((d) => (
                <div key={d} className="text-center text-[0.6875rem] font-extrabold text-muted">
                  {d}
                </div>
              ))}
            </div>
            <div role="grid" className="grid grid-cols-7 gap-1">
              {monthGrid(cursor.y, cursor.m).map(({ date, inMonth }) => {
                const day = byDate.get(date) ?? [];
                const bdays = biz.get(date) ?? [];
                const all = [...day.map((e) => ({ key: e.id, color: typeInfo(e.type).color, title: e.title, event: e })), ...bdays.map((b) => ({ key: b.key, color: b.color, title: b.title, event: undefined }))];
                const isToday = date === today;
                const isSel = date === selected;
                return (
                  <div
                    key={date}
                    role="gridcell"
                    aria-selected={isSel}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      const id = e.dataTransfer.getData('text/cs-event');
                      if (id) move(id, date);
                    }}
                    className={cn(
                      'group relative min-h-16 rounded-xl p-1 text-left transition-colors sm:min-h-24 sm:p-1.5',
                      inMonth ? 'bg-surface' : 'bg-surface/40',
                      isSel && 'ring-2 ring-ink',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelected(date)}
                      onDoubleClick={() => setEditing({ date })}
                      aria-label={`${longDate(date)}${all.length ? `, ${all.length} ${all.length === 1 ? 'item' : 'items'}` : ''}`}
                      className="absolute inset-0 rounded-xl"
                    />
                    <span
                      className={cn(
                        'relative grid size-6 place-items-center rounded-full text-xs font-extrabold',
                        isToday ? 'bg-brand text-white' : inMonth ? 'text-fg' : 'text-muted/60',
                      )}
                    >
                      {fromISO(date).getDate()}
                    </span>
                    {/* phones: dots */}
                    <div className="relative mt-1 flex flex-wrap gap-0.5 sm:hidden" aria-hidden="true">
                      {all.slice(0, 4).map((x) => (
                        <span key={x.key} className="size-1.5 rounded-full" style={{ background: x.color }} />
                      ))}
                    </div>
                    {/* larger screens: chips */}
                    <ul className="relative mt-1 hidden space-y-0.5 sm:block">
                      {all.slice(0, 3).map((x) => (
                        <li key={x.key}>
                          {x.event ? (
                            <button
                              type="button"
                              draggable
                              onDragStart={(e) => e.dataTransfer.setData('text/cs-event', x.key)}
                              onClick={() => setEditing({ event: x.event, date })}
                              title={x.title}
                              style={{ '--c': x.color } as CSSProperties}
                              className={cn(
                                'block w-full truncate rounded-md bg-[color-mix(in_oklab,var(--c)_18%,transparent)] px-1.5 py-0.5 text-left text-[0.6875rem] font-bold text-fg',
                                x.event.status === 'done' && 'line-through opacity-60',
                              )}
                            >
                              {x.event.time && <span className="text-muted">{formatTime(x.event.time)} </span>}
                              {x.title}
                            </button>
                          ) : (
                            <span
                              title={x.title}
                              style={{ '--c': x.color } as CSSProperties}
                              className="block truncate rounded-md border border-dashed border-[var(--c)] px-1.5 py-0.5 text-[0.6875rem] font-bold text-muted"
                            >
                              {x.title}
                            </span>
                          )}
                        </li>
                      ))}
                      {all.length > 3 && <li className="px-1 text-[0.6875rem] font-bold text-muted">+{all.length - 3} more</li>}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          <DayPanel
            date={selected}
            today={today}
            events={byDate.get(selected) ?? []}
            business={biz.get(selected) ?? []}
            onAdd={() => setEditing({ date: selected })}
            onEdit={(event) => setEditing({ event, date: event.date })}
            onStatus={setStatus}
          />
        </>
      ) : (
        <ListView events={visible} today={today} business={showBusiness ? businessDates(business.data.income, business.data.contracts) : []} onEdit={(event) => setEditing({ event, date: event.date })} onStatus={setStatus} />
      )}

      {events.length === 0 && state === 'ready' && (
        <p className="px-1 text-sm text-muted">
          Nothing planned yet. Click <strong>Add</strong> to schedule a post, a video, a deadline or a shoot. Upcoming items also appear on your Home page.
        </p>
      )}

      {editing && (
        <EventDialog
          event={editing.event}
          date={editing.date}
          onClose={() => setEditing(null)}
          onSave={(e) => {
            upsert(e);
            setSelected(e.date);
            const d = fromISO(e.date);
            setCursor({ y: d.getFullYear(), m: d.getMonth() });
          }}
          onDelete={(e) => save((l) => l.filter((x) => x.id !== e.id)).catch(fail)}
        />
      )}
    </div>
  );
}

function RoundBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-9 place-items-center rounded-full bg-surface shadow-card hover:bg-surface-2 [&_svg]:size-4">
      {children}
    </button>
  );
}

function EventRow({ event, today, onEdit, onStatus }: { event: CalEvent; today: string; onEdit: () => void; onStatus: (s: EventStatus) => void }) {
  const t = typeInfo(event.type);
  const overdue = event.status !== 'done' && event.date < today;
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-card">
      <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden="true" />
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left" aria-label={`Edit ${event.title}`}>
        <span className={cn('block truncate font-extrabold', event.status === 'done' && 'line-through opacity-60')}>{event.title}</span>
        <span className="block truncate text-xs font-semibold text-muted">
          {[event.time && formatTime(event.time), t.label, event.platforms.join(', ')].filter(Boolean).join(' · ')}
        </span>
      </button>
      {overdue ? <Badge tone="amber">Overdue</Badge> : <Badge tone={event.status === 'done' ? 'green' : 'neutral'}>{STATUS_LABELS[event.status]}</Badge>}
      <button
        type="button"
        aria-label={event.status === 'done' ? `Mark ${event.title} not done` : `Mark ${event.title} done`}
        title={event.status === 'done' ? 'Mark not done' : 'Mark done'}
        onClick={() => onStatus(event.status === 'done' ? 'planned' : 'done')}
        className={cn('grid size-9 shrink-0 place-items-center rounded-full border-2', event.status === 'done' ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-line-strong text-transparent hover:text-muted')}
      >
        <Check className="size-4" aria-hidden="true" />
      </button>
    </li>
  );
}

function DayPanel(props: {
  date: string;
  today: string;
  events: CalEvent[];
  business: { key: string; title: string; color: string }[];
  onAdd: () => void;
  onEdit: (e: CalEvent) => void;
  onStatus: (e: CalEvent, s: EventStatus) => void;
}) {
  const diff = daysBetween(props.today, props.date);
  return (
    <section aria-label="Selected day" className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg">
          {longDate(props.date)}
          <span className="ml-2 text-sm font-bold text-muted">{Math.abs(diff) <= 7 ? relativeDay(diff) : ''}</span>
        </h3>
        <Button size="sm" onClick={props.onAdd}>
          <Plus aria-hidden="true" /> Add to this day
        </Button>
      </div>
      {props.events.length === 0 && props.business.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nothing on this day.</p>
      ) : (
        <ul className="mt-3 space-y-2" aria-label="Items on this day">
          {props.events.map((e) => (
            <EventRow key={e.id} event={e} today={props.today} onEdit={() => props.onEdit(e)} onStatus={(s) => props.onStatus(e, s)} />
          ))}
          {props.business.map((b) => (
            <li key={b.key} className="flex items-center gap-3 rounded-2xl border border-dashed border-line-strong p-3 text-sm font-bold text-muted">
              <span className="h-6 w-1.5 rounded-full" style={{ background: b.color }} aria-hidden="true" />
              {b.title}
              <span className="ml-auto text-xs">from Business Dashboard</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ListView(props: {
  events: CalEvent[];
  today: string;
  business: { key: string; date: string; title: string; color: string }[];
  onEdit: (e: CalEvent) => void;
  onStatus: (e: CalEvent, s: EventStatus) => void;
}) {
  const [showPast, setShowPast] = useState(false);
  const overdue = props.events.filter((e) => e.date < props.today && e.status !== 'done').sort(sortEvents);
  const shown = props.events.filter((e) => (showPast ? true : e.date >= props.today)).sort(sortEvents);
  const groups = new Map<string, CalEvent[]>();
  for (const e of shown) groups.set(e.date, [...(groups.get(e.date) ?? []), e]);
  const bizByDate = new Map<string, typeof props.business>();
  for (const b of props.business) if (showPast || b.date >= props.today) bizByDate.set(b.date, [...(bizByDate.get(b.date) ?? []), b]);
  const dates = [...new Set([...groups.keys(), ...bizByDate.keys()])].sort();

  return (
    <section aria-label="List" className="space-y-4">
      {!showPast && overdue.length > 0 && (
        <div className="panel p-4 sm:p-5">
          <h3 className="font-display text-lg text-amber-700 dark:text-amber-300">Overdue</h3>
          <ul className="mt-3 space-y-2" aria-label="Overdue items">
            {overdue.map((e) => (
              <EventRow key={e.id} event={e} today={props.today} onEdit={() => props.onEdit(e)} onStatus={(s) => props.onStatus(e, s)} />
            ))}
          </ul>
        </div>
      )}
      <div className="panel p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg">{showPast ? 'Everything' : 'Upcoming'}</h3>
          <label className="flex items-center gap-1.5 text-xs font-bold text-muted">
            <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} className="size-4 accent-[var(--color-ink)]" />
            Show past
          </label>
        </div>
        {dates.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing coming up.</p>
        ) : (
          <div className="mt-3 space-y-4">
            {dates.map((d) => (
              <div key={d}>
                <p className="mb-1.5 px-1 text-xs font-extrabold text-muted">
                  {longDate(d)} · {relativeDay(daysBetween(props.today, d))}
                </p>
                <ul className="space-y-2">
                  {(groups.get(d) ?? []).map((e) => (
                    <EventRow key={e.id} event={e} today={props.today} onEdit={() => props.onEdit(e)} onStatus={(s) => props.onStatus(e, s)} />
                  ))}
                  {(bizByDate.get(d) ?? []).map((b) => (
                    <li key={b.key} className="flex items-center gap-3 rounded-2xl border border-dashed border-line-strong p-3 text-sm font-bold text-muted">
                      <span className="h-6 w-1.5 rounded-full" style={{ background: b.color }} aria-hidden="true" />
                      {b.title}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function EventDialog({ event, date, onClose, onSave, onDelete }: { event?: CalEvent; date: string; onClose: () => void; onSave: (e: CalEvent) => void; onDelete: (e: CalEvent) => void }) {
  const [title, setTitle] = useState(event?.title ?? '');
  const [day, setDay] = useState(event?.date ?? date);
  const [time, setTime] = useState(event?.time ?? '');
  const [type, setType] = useState<EventType>(event?.type ?? 'post');
  const [status, setStatus] = useState<EventStatus>(event?.status ?? 'planned');
  const [platforms, setPlatforms] = useState<string[]>(event?.platforms ?? []);
  const [notes, setNotes] = useState(event?.notes ?? '');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const submit = () => {
    if (!title.trim()) return setError('Give it a short title.');
    if (!day) return setError('Choose a date.');
    onSave({ id: event?.id ?? newId('ev'), title: title.trim(), date: day, time, type, status, platforms: type === 'post' || type === 'video' ? platforms : [], notes: notes.trim() });
    onClose();
  };
  const field = 'h-12 w-full rounded-2xl border border-line bg-surface px-4 text-base font-semibold shadow-card';

  return (
    <Dialog
      title={event ? 'Edit item' : 'Add to calendar'}
      onClose={onClose}
      actions={
        <>
          {event &&
            (confirmDelete ? (
              <Button
                variant="danger"
                className="mr-auto"
                onClick={() => {
                  onDelete(event);
                  onClose();
                }}
              >
                Confirm delete
              </Button>
            ) : (
              <Button variant="ghost" className="mr-auto" onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden="true" /> Delete
              </Button>
            ))}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>
            {event ? 'Save' : 'Add'}
          </Button>
        </>
      }
    >
      <form
        className="max-h-[60vh] space-y-4 overflow-y-auto px-0.5 pb-1"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TextField label="Title" value={title} onChange={setTitle} maxLength={160} placeholder="e.g. Behind-the-scenes reel" />
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block px-1 text-sm font-extrabold">Date</span>
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className={field} />
          </label>
          <label className="block">
            <span className="mb-1.5 block px-1 text-sm font-extrabold">Time (optional)</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} />
          </label>
        </div>
        <fieldset>
          <legend className="mb-1.5 px-1 text-sm font-extrabold">Type</legend>
          <div className="flex flex-wrap gap-1.5">
            {EVENT_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={type === t.id}
                onClick={() => setType(t.id)}
                className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold shadow-card', type === t.id ? 'bg-ink text-ink-contrast' : 'bg-surface text-muted hover:text-fg')}
              >
                <span className="size-2.5 rounded-full" style={{ background: t.color }} aria-hidden="true" />
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 px-1 text-sm font-extrabold">Status</legend>
          <div className="flex flex-wrap gap-1.5">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => setStatus(s)}
                className={cn('h-9 rounded-full px-3 text-sm font-bold shadow-card', status === s ? 'bg-ink text-ink-contrast' : 'bg-surface text-muted hover:text-fg')}
              >
                {STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        </fieldset>
        {(type === 'post' || type === 'video') && (
          <fieldset>
            <legend className="mb-1.5 px-1 text-sm font-extrabold">Platforms (optional)</legend>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map((p) => {
                const on = platforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPlatforms((l) => (on ? l.filter((x) => x !== p) : [...l, p]))}
                    className={cn('h-8 rounded-full px-3 text-xs font-bold shadow-card', on ? 'bg-ink text-ink-contrast' : 'bg-surface text-muted hover:text-fg')}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        <TextField label="Notes (optional)" value={notes} onChange={setNotes} maxLength={2000} multiline placeholder="Caption ideas, shot list, links…" />
        {error && (
          <p role="alert" className="text-sm font-bold text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialog>
  );
}
