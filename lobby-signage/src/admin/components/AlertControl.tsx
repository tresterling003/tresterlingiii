/* The big red button: put a message over every TV until it's turned off. */
import { Siren } from 'lucide-react';
import { useState } from 'react';
import type { AlertStyle } from '../../shared/types';
import { timeAgo } from '../../shared/time';
import { saveSettings } from '../api';
import { useApp } from '../App';
import { Button, Field, Modal, Segmented, useFeedback } from '../ui';

const TEMPLATES = [
  'Severe weather warning. Please stay inside until further notice.',
  'The facility is closing early today. Thank you!',
  'Please clear the gym. Follow staff instructions.',
  'Lost child: please bring them to the front desk.',
  'The parking lot is closed. Please use the side entrance.',
];

export function AlertControl() {
  const { settings, setSettings } = useApp();
  const { toast, fail, confirm } = useFeedback();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(settings.alert_text || '');
  const [style, setStyle] = useState<AlertStyle>(settings.alert_style || 'urgent');
  const [busy, setBusy] = useState(false);

  const turnOn = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      setSettings(await saveSettings({ alert_active: true, alert_text: text.trim(), alert_style: style }));
      setOpen(false);
      toast('Alert is now showing on every TV.');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    const ok = await confirm({ title: 'Turn off the alert?', message: 'The TVs go back to the normal slideshow.', confirm: 'Turn off alert' });
    if (!ok) return;
    setBusy(true);
    try {
      setSettings(await saveSettings({ alert_active: false }));
      toast('Alert turned off.');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  if (settings.alert_active) {
    return (
      <section className={`alert-live ${settings.alert_style}`}>
        <div className="alert-live-head">
          <Siren size={28} />
          <div>
            <strong>{settings.alert_style === 'urgent' ? 'Urgent alert is ON' : 'Notice is ON'}</strong>
            <small>Showing on every TV{settings.alert_started_at ? ` · turned on ${timeAgo(settings.alert_started_at)}` : ''}</small>
          </div>
        </div>
        <p className="alert-live-text">“{settings.alert_text}”</p>
        <Button variant="secondary" big onClick={turnOff} busy={busy}>
          Turn off alert
        </Button>
      </section>
    );
  }

  return (
    <>
      <Button
        variant="alert"
        big
        icon={<Siren size={24} />}
        onClick={() => {
          setText(settings.alert_text || '');
          setStyle(settings.alert_style || 'urgent');
          setOpen(true);
        }}
      >
        Urgent alert
      </Button>
      {open && (
        <Modal
          title="Show an alert on every TV"
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="alert" big onClick={turnOn} busy={busy} disabled={!text.trim()}>
                Show it now
              </Button>
            </>
          }
        >
          <p className="muted">
            The message fills every screen right away, and stays until you turn it off here.
          </p>
          <Field label="Message" hint={`${text.length}/200`}>
            <textarea rows={3} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type the alert…" />
          </Field>
          <div className="chips">
            {TEMPLATES.map((t) => (
              <button type="button" key={t} className="chip" onClick={() => setText(t)}>
                {t}
              </button>
            ))}
          </div>
          <Field label="Style">
            <Segmented
              label="Alert style"
              value={style}
              onChange={setStyle}
              options={[
                { value: 'urgent', label: 'Urgent (red)' },
                { value: 'info', label: 'Notice (blue)' },
              ]}
            />
          </Field>
        </Modal>
      )}
    </>
  );
}
