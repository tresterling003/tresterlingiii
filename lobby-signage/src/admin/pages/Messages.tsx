import { CalendarClock, ChevronDown, ChevronUp, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { zonedNow } from '../../shared/time';
import type { Announcement, TickerSpeed } from '../../shared/types';
import { addAnnouncement, deleteAnnouncement, listAnnouncements, reorderAnnouncements, saveSettings, updateAnnouncement } from '../api';
import { useApp } from '../App';
import { AlertControl } from '../components/AlertControl';
import { dateState } from '../components/slideInfo';
import { WeatherAlertSettings } from '../components/WeatherAlertSettings';
import { Button, Card, Empty, ErrorNote, Field, IconButton, Loading, Modal, Segmented, Toggle, useFeedback, useLoad } from '../ui';

export function MessagesPage() {
  const { settings, setSettings, screens } = useApp();
  const { toast, fail } = useFeedback();
  const list = useLoad(listAnnouncements);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const today = zonedNow(settings.timezone).date;
  const items = list.data ?? [];
  const tickerOff = screens.filter((s) => !s.show_ticker);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await addAnnouncement(text.trim());
      setText('');
      toast('Message added.');
      void list.reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const change = async (id: string, patch: Partial<Announcement>, ok?: string) => {
    list.setData(items.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    try {
      await updateAnnouncement(id, patch);
      if (ok) toast(ok);
    } catch (e) {
      fail(e);
      void list.reload();
    }
  };

  const move = async (index: number, delta: number) => {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    [next[index], next[to]] = [next[to], next[index]];
    list.setData(next);
    try {
      await reorderAnnouncements(next.map((a) => a.id));
    } catch (e) {
      fail(e);
      void list.reload();
    }
  };

  const setSpeed = async (speed: TickerSpeed) => {
    try {
      setSettings(await saveSettings({ ticker_speed: speed }));
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Messages & Alerts</h1>
          <p className="intro">Short messages scroll along the bottom of the TVs. For emergencies, use the urgent alert.</p>
        </div>
      </header>

      <Card title="Urgent alert" className="alert-card">
        <p className="muted">Covers every TV with a big message until you turn it off. Use it for weather, closures or emergencies.</p>
        <AlertControl />
      </Card>

      <Card title="Automatic weather warnings">
        <WeatherAlertSettings />
      </Card>

      <Card title="Scrolling messages">
        <form className="inline-form big" onSubmit={add}>
          <input
            value={text}
            maxLength={280}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. Spring league registration closes Friday!"
            aria-label="New message"
          />
          <Button type="submit" variant="primary" icon={<Plus size={20} />} busy={busy} disabled={!text.trim()}>
            Add
          </Button>
        </form>

        {list.error ? (
          <ErrorNote error={list.error} onRetry={list.reload} />
        ) : !list.data ? (
          <Loading />
        ) : items.length === 0 ? (
          <Empty icon={<Megaphone size={32} />} title="No messages yet">
            <p>Add one above. When there are none, the scrolling bar is hidden.</p>
          </Empty>
        ) : (
          <ul className="message-list">
            {items.map((a, i) => {
              const dates = dateState(a, today);
              const hidden = !a.enabled || dates.tone === 'ended' || dates.tone === 'waiting';
              return (
                <li key={a.id} className={hidden ? 'is-hidden' : ''}>
                  <Toggle checked={a.enabled} onChange={(v) => change(a.id, { enabled: v }, v ? 'Message on.' : 'Message off.')} label={<span className="sr-only">Show</span>} />
                  <div className="msg-text">
                    <span>{a.text}</span>
                    {dates.label && <span className={`date-tag ${dates.tone}`}>{dates.label}</span>}
                  </div>
                  <div className="msg-actions">
                    <IconButton label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                      <ChevronUp size={20} />
                    </IconButton>
                    <IconButton label="Move down" onClick={() => move(i, 1)} disabled={i === items.length - 1}>
                      <ChevronDown size={20} />
                    </IconButton>
                    <IconButton label="Edit" onClick={() => setEditing(a)}>
                      <Pencil size={20} />
                    </IconButton>
                    <IconButton
                      label="Delete"
                      onClick={async () => {
                        try {
                          await deleteAnnouncement(a.id);
                          toast('Message deleted.');
                          void list.reload();
                        } catch (e) {
                          fail(e);
                        }
                      }}
                    >
                      <Trash2 size={20} />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="speed-row">
          <span className="field-label">Scrolling speed</span>
          <Segmented
            label="Scrolling speed"
            value={settings.ticker_speed}
            onChange={setSpeed}
            options={[
              { value: 'slow', label: 'Slow' },
              { value: 'normal', label: 'Normal' },
              { value: 'fast', label: 'Fast' },
            ]}
          />
        </div>
        {tickerOff.length > 0 && (
          <p className="muted small">
            Not shown on: {tickerOff.map((s) => s.name).join(', ')} (turn it on in <a href="#/tvs">TVs</a>).
          </p>
        )}
      </Card>

      {editing && (
        <EditMessage
          item={editing}
          onClose={() => setEditing(null)}
          onSave={async (patch) => {
            await updateAnnouncement(editing.id, patch);
            toast('Saved.');
            setEditing(null);
            void list.reload();
          }}
        />
      )}
    </div>
  );
}

function EditMessage({
  item,
  onClose,
  onSave,
}: {
  item: Announcement;
  onClose: () => void;
  onSave: (patch: Partial<Announcement>) => Promise<void>;
}) {
  const { fail } = useFeedback();
  const [text, setText] = useState(item.text);
  const [start, setStart] = useState(item.start_date ?? '');
  const [end, setEnd] = useState(item.end_date ?? '');
  const [busy, setBusy] = useState(false);
  const bad = start && end && end < start;
  return (
    <Modal
      title="Edit message"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            big
            busy={busy}
            disabled={!text.trim() || Boolean(bad)}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave({ text: text.trim(), start_date: start || null, end_date: end || null });
              } catch (e) {
                fail(e);
              } finally {
                setBusy(false);
              }
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <Field label="Message" hint={`${text.length}/280`}>
        <textarea rows={3} value={text} maxLength={280} onChange={(e) => setText(e.target.value)} />
      </Field>
      <p className="field-label">
        <CalendarClock size={16} /> Show only between these dates (optional)
      </p>
      <div className="row-2">
        <Field label="First day">
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Last day">
          <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      {bad && <p className="note note-error">The last day is before the first day.</p>}
    </Modal>
  );
}
