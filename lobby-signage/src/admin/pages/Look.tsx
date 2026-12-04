import { ImagePlus, LayoutDashboard, Maximize, RotateCw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { publicFileUrl } from '../../shared/env';
import { browserTimeZone } from '../../shared/time';
import type { Layout, Settings } from '../../shared/types';
import { friendly, removeFiles, saveSettings } from '../api';
import { useApp } from '../App';
import { TvPreview } from '../components/TvPreview';
import { newId, prepareImage, uploadWithProgress } from '../files';
import { Button, Card, Field, Stepper, useFeedback } from '../ui';

const PRESETS: { name: string; colors: [string, string, string] }[] = [
  { name: 'Navy & Gold', colors: ['#0B1F3A', '#1D4E89', '#FFB81C'] },
  { name: 'Red & Black', colors: ['#1A1A1A', '#B3121B', '#FFFFFF'] },
  { name: 'Royal Blue', colors: ['#0A2A6B', '#1F5FBF', '#F2F2F2'] },
  { name: 'Green & Gold', colors: ['#0E3B24', '#1F6E43', '#F2C230'] },
  { name: 'Maroon & Silver', colors: ['#3B0A16', '#7A1F2E', '#C9CED6'] },
  { name: 'Purple & Gold', colors: ['#2A0F4A', '#5B2A86', '#FDB927'] },
  { name: 'Orange & Navy', colors: ['#14213D', '#25395E', '#FA7A1E'] },
  { name: 'Black & Teal', colors: ['#101418', '#1F3B44', '#22C3B5'] },
];

const US_ZONES: [string, string][] = [
  ['America/New_York', 'Eastern'],
  ['America/Chicago', 'Central'],
  ['America/Denver', 'Mountain'],
  ['America/Phoenix', 'Arizona'],
  ['America/Los_Angeles', 'Pacific'],
  ['America/Anchorage', 'Alaska'],
  ['Pacific/Honolulu', 'Hawaii'],
];

type Draft = Pick<
  Settings,
  'facility_name' | 'tagline' | 'logo_path' | 'primary_color' | 'secondary_color' | 'accent_color' | 'layout' | 'timezone' | 'default_image_seconds'
>;

const pick = (s: Settings): Draft => ({
  facility_name: s.facility_name,
  tagline: s.tagline,
  logo_path: s.logo_path,
  primary_color: s.primary_color,
  secondary_color: s.secondary_color,
  accent_color: s.accent_color,
  layout: s.layout,
  timezone: s.timezone,
  default_image_seconds: s.default_image_seconds,
});

export function LookPage() {
  const { settings, setSettings, screens } = useApp();
  const { toast, fail } = useFeedback();
  const [draft, setDraft] = useState<Draft>(() => pick(settings));
  const [busy, setBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const uploadedLogos = useRef<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const saved = pick(settings);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const previewScreen = screens[0];

  // Leaving with unsaved changes: warn (browser asks "Leave site?").
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const zones = useMemo(() => {
    const list = [...US_ZONES];
    for (const z of [settings.timezone, browserTimeZone()]) if (z && !list.some(([id]) => id === z)) list.push([z, z.replace(/_/g, ' ')]);
    return list;
  }, [settings.timezone]);

  const chooseLogo = async (file: File | undefined) => {
    if (!file) return;
    setLogoBusy(true);
    try {
      const prepared = await prepareImage(file, { maxW: 800, maxH: 400, keepTransparency: true });
      const path = `branding/logo-${newId()}.${prepared.ext}`;
      await uploadWithProgress(path, prepared.blob, prepared.mime, () => undefined);
      uploadedLogos.current.push(path);
      set({ logo_path: path });
    } catch (e) {
      fail(e);
    } finally {
      setLogoBusy(false);
    }
  };

  const save = async () => {
    if (!draft.facility_name.trim()) {
      fail(new Error('Please enter the facility name.'));
      return;
    }
    setBusy(true);
    try {
      const old = settings.logo_path;
      const next = await saveSettings({ ...draft, facility_name: draft.facility_name.trim(), tagline: draft.tagline.trim() });
      setSettings(next);
      // Tidy up logo files nobody uses any more.
      const unused = [...uploadedLogos.current, ...(old ? [old] : [])].filter((p) => p !== next.logo_path);
      uploadedLogos.current = [];
      if (unused.length) void removeFiles(unused).catch(() => undefined);
      toast('Saved. The TVs update in a few seconds.');
    } catch (e) {
      const f = friendly(e);
      fail(f);
    } finally {
      setBusy(false);
    }
  };

  const undo = () => setDraft(saved);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Look & Logo</h1>
          <p className="intro">Your name, logo and team colors on every TV. Changes show in the preview first, then on the TVs when you press Save.</p>
        </div>
      </header>

      <div className="look-layout">
        <div className="look-form">
          <Card title="Name & logo">
            <Field label="Facility name">
              <input value={draft.facility_name} maxLength={80} onChange={(e) => set({ facility_name: e.target.value })} />
            </Field>
            <Field label="Tagline (optional)" hint="A short line under the name, like “Home of the Hawks”.">
              <input value={draft.tagline} maxLength={120} onChange={(e) => set({ tagline: e.target.value })} />
            </Field>
            <div className="logo-row">
              <div className="logo-box" style={{ background: draft.primary_color }}>
                {draft.logo_path ? <img src={publicFileUrl(draft.logo_path)} alt="Logo" /> : <span>No logo</span>}
              </div>
              <div className="logo-buttons">
                <Button icon={<ImagePlus size={18} />} busy={logoBusy} onClick={() => fileInput.current?.click()}>
                  {draft.logo_path ? 'Change logo' : 'Upload logo'}
                </Button>
                {draft.logo_path && (
                  <Button variant="ghost" className="danger-text" icon={<Trash2 size={18} />} onClick={() => set({ logo_path: null })}>
                    Remove
                  </Button>
                )}
                <p className="muted small">Best: a PNG with a see-through background.</p>
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                hidden
                onChange={(e) => {
                  void chooseLogo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </Card>

          <Card title="Colors">
            <div className="presets">
              {PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.name}
                  className="preset"
                  onClick={() => set({ primary_color: p.colors[0], secondary_color: p.colors[1], accent_color: p.colors[2] })}
                >
                  <span className="preset-swatch">
                    {p.colors.map((c) => (
                      <span key={c} style={{ background: c }} />
                    ))}
                  </span>
                  {p.name}
                </button>
              ))}
            </div>
            <div className="color-row">
              <ColorField label="Background" value={draft.primary_color} onChange={(v) => set({ primary_color: v })} />
              <ColorField label="Panels" value={draft.secondary_color} onChange={(v) => set({ secondary_color: v })} />
              <ColorField label="Highlight" value={draft.accent_color} onChange={(v) => set({ accent_color: v })} />
            </div>
            <p className="muted small">Text color is picked automatically so it's always readable.</p>
          </Card>

          <Card title="Layout">
            <div className="layout-cards">
              {(
                [
                  ['dashboard', 'With sidebar', 'Slides on the left; clock, today\'s schedule and upcoming events on the right.', <LayoutDashboard key="d" size={30} />],
                  ['fullscreen', 'Full screen', 'Slides fill the whole TV. Good for hallways or small TVs.', <Maximize key="f" size={30} />],
                ] as [Layout, string, string, ReactNode][]
              ).map(([value, title, text, icon]) => (
                <button
                  type="button"
                  key={value}
                  className={`layout-card${draft.layout === value ? ' on' : ''}`}
                  aria-pressed={draft.layout === value}
                  onClick={() => set({ layout: value })}
                >
                  <span className={`layout-pic ${value}`} aria-hidden>
                    <span className="lp-main" />
                    <span className="lp-side" />
                  </span>
                  <span className="layout-text">
                    {icon}
                    <strong>{title}</strong>
                    <small>{text}</small>
                  </span>
                </button>
              ))}
            </div>
            <p className="muted small">This is the usual layout. Each TV can be changed on the TVs page.</p>
          </Card>

          <Card title="Other settings">
            <Field label="Show each picture for" hint="Unless you set a different time on a slide. Videos always play to the end.">
              <Stepper value={draft.default_image_seconds} onChange={(v) => set({ default_image_seconds: v })} min={3} max={300} suffix="seconds" />
            </Field>
            <Field label="Time zone" hint="For the clock and the schedule on the TVs.">
              <select value={draft.timezone} onChange={(e) => set({ timezone: e.target.value })}>
                {zones.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                    {id !== label ? ` (${id})` : ''}
                  </option>
                ))}
              </select>
            </Field>
          </Card>
        </div>

        <aside className="look-preview">
          <Card title="Preview">
            {previewScreen ? (
              <TvPreview code={previewScreen.code} draft={{ settings: draft, layout: previewScreen.layout ?? draft.layout }} key={previewScreen.code} />
            ) : (
              <p className="muted">Add a TV on the TVs page to see a preview here.</p>
            )}
            {dirty && <p className="note">Not saved yet. The TVs still show the old look.</p>}
          </Card>
        </aside>
      </div>

      <div className={`save-bar${dirty ? ' show' : ''}`}>
        <span>You have unsaved changes.</span>
        <Button variant="ghost" icon={<RotateCw size={18} />} onClick={undo} disabled={busy}>
          Undo
        </Button>
        <Button variant="primary" big onClick={save} busy={busy}>
          Save
        </Button>
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="color-field">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} />
      <span>
        <strong>{label}</strong>
        <small>{value.toUpperCase()}</small>
      </span>
    </label>
  );
}
