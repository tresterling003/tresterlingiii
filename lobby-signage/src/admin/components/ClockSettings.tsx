/* "Clock, date & weather" card on the Look & Logo page: what the box shows, where it goes, how it looks. */
import { Crosshair, MapPin, Search, X } from 'lucide-react';
import { useState } from 'react';
import type { ClockPosition, Layout, Settings } from '../../shared/types';
import { fetchReading, formatTemp, lookupPoint, lookupZip, WeatherError } from '../../shared/weather';
import { FriendlyError } from '../api';
import { Button, Card, ColorField, Field, FieldGroup, Segmented, Toggle, useFeedback } from '../ui';

export const CLOCK_KEYS = [
  'clock_show_time',
  'clock_show_date',
  'clock_show_weather',
  'clock_position',
  'clock_size',
  'clock_arrangement',
  'clock_bg_color',
  'clock_bg_opacity',
  'clock_text_color',
  'clock_shape',
  'weather_place',
  'weather_lat',
  'weather_lon',
  'temp_unit',
] as const;

export type ClockFields = Pick<Settings, (typeof CLOCK_KEYS)[number]>;

const SPOTS: { value: ClockPosition; label: string }[] = [
  { value: 'top-left', label: 'Top left' },
  { value: 'top-center', label: 'Top middle' },
  { value: 'top-right', label: 'Top right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'bottom-center', label: 'Bottom middle' },
  { value: 'bottom-right', label: 'Bottom right' },
];

export function ClockSettings({
  draft,
  set,
  layout,
  panelSide,
  brand,
}: {
  draft: ClockFields;
  set: (patch: Partial<ClockFields>) => void;
  /** The usual layout, to draw the position picker. */
  layout: Layout;
  panelSide: 'left' | 'right';
  brand: { primary: string; accent: string };
}) {
  const dashboard = layout !== 'fullscreen'; // the sidebar and frame layouts both have a side panel
  const shown = draft.clock_position === 'panel' && !dashboard ? 'top-right' : draft.clock_position;
  const inPanel = dashboard && draft.clock_position === 'panel';

  const styles: { name: string; patch: Partial<ClockFields>; bg: string; fg: string }[] = [
    { name: 'Dark glass', patch: { clock_bg_color: '#000000', clock_bg_opacity: 60, clock_text_color: '#FFFFFF' }, bg: 'rgba(0,0,0,.6)', fg: '#fff' },
    { name: 'Team colors', patch: { clock_bg_color: brand.primary, clock_bg_opacity: 92, clock_text_color: brand.accent }, bg: brand.primary, fg: brand.accent },
    { name: 'Light', patch: { clock_bg_color: '#FFFFFF', clock_bg_opacity: 88, clock_text_color: '#0B1F3A' }, bg: '#fff', fg: '#0b1f3a' },
    { name: 'Text only', patch: { clock_bg_opacity: 0, clock_text_color: '#FFFFFF' }, bg: 'transparent', fg: '#fff' },
  ];

  return (
    <Card title="Clock, date & weather" className="clock-card">
      <div className="clock-shows">
        <Toggle checked={draft.clock_show_time} onChange={(v) => set({ clock_show_time: v })} label="Time" />
        <Toggle checked={draft.clock_show_date} onChange={(v) => set({ clock_show_date: v })} label="Date" />
        <Toggle checked={draft.clock_show_weather} onChange={(v) => set({ clock_show_weather: v })} label="Weather" />
      </div>

      {draft.clock_show_weather && <WeatherPlace draft={draft} set={set} />}

      <div className="field">
        <span className="field-label">Where it goes</span>
        <div className={`spot-tv ${dashboard ? `dash panel-${panelSide}` : 'full'}${layout === 'frame' ? ' frame' : ''}`}>
          <div className="spot-area">
            {SPOTS.map((spot) => (
              <button
                type="button"
                key={spot.value}
                className={`spot spot-${spot.value}${shown === spot.value ? ' on' : ''}`}
                aria-pressed={shown === spot.value}
                aria-label={spot.label}
                title={spot.label}
                onClick={() => set({ clock_position: spot.value })}
              >
                <span>12:00</span>
              </button>
            ))}
          </div>
          {dashboard && (
            <button
              type="button"
              className={`spot-panel${inPanel ? ' on' : ''}`}
              aria-pressed={inPanel}
              onClick={() => set({ clock_position: 'panel' })}
            >
              In the side panel
            </button>
          )}
        </div>
        <span className="field-hint">
          {dashboard
            ? 'Click a spot on the picture, or keep it in the side panel. TVs set to full screen have no side panel; there it shows at the top right.'
            : 'Click a spot. The box sits on top of your pictures and videos.'}
        </span>
      </div>

      <div className={`clock-style${inPanel ? ' muted-block' : ''}`}>
        <span className="field-label">How it looks</span>
        {inPanel && <p className="muted small">In the side panel it uses your team colors. These choices apply when it's on the picture, and on full-screen TVs.</p>}
        <div className="style-presets">
          {styles.map((style) => (
            <button type="button" key={style.name} className="style-preset" onClick={() => set(style.patch)}>
              <span className="style-sample" aria-hidden>
                <span style={{ background: style.bg, color: style.fg }}>7:05</span>
              </span>
              {style.name}
            </button>
          ))}
        </div>
        <div className="clock-style-grid">
          <FieldGroup label="Size">
            <Segmented
              label="Size"
              value={draft.clock_size}
              onChange={(v) => set({ clock_size: v })}
              options={[
                { value: 'small', label: 'Small' },
                { value: 'medium', label: 'Medium' },
                { value: 'large', label: 'Large' },
              ]}
            />
          </FieldGroup>
          <FieldGroup label="Arrangement">
            <Segmented
              label="Arrangement"
              value={draft.clock_arrangement}
              onChange={(v) => set({ clock_arrangement: v })}
              options={[
                { value: 'row', label: 'In a row' },
                { value: 'stack', label: 'Stacked' },
              ]}
            />
          </FieldGroup>
          <FieldGroup label="Corners">
            <Segmented
              label="Corners"
              value={draft.clock_shape}
              onChange={(v) => set({ clock_shape: v })}
              options={[
                { value: 'square', label: 'Square' },
                { value: 'rounded', label: 'Rounded' },
                { value: 'pill', label: 'Round' },
              ]}
            />
          </FieldGroup>
        </div>
        <div className="color-row two">
          <ColorField label="Box color" value={draft.clock_bg_color} onChange={(v) => set({ clock_bg_color: v })} />
          <ColorField label="Text color" value={draft.clock_text_color} onChange={(v) => set({ clock_text_color: v })} />
        </div>
        <Field
          label={`Box strength: ${draft.clock_bg_opacity === 0 ? 'none (text only)' : draft.clock_bg_opacity === 100 ? 'solid' : `${draft.clock_bg_opacity}%`}`}
          hint="Lower lets the picture show through. At none, the text gets a soft shadow so it stays readable."
        >
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={draft.clock_bg_opacity}
            onChange={(e) => set({ clock_bg_opacity: Number(e.target.value) })}
          />
        </Field>
      </div>
    </Card>
  );
}

function WeatherPlace({ draft, set }: { draft: ClockFields; set: (patch: Partial<ClockFields>) => void }) {
  const { fail, toast } = useFeedback();
  const hasPlace = draft.weather_lat !== null && draft.weather_lon !== null;
  const [editing, setEditing] = useState(!hasPlace);
  const [zip, setZip] = useState('');
  const [busy, setBusy] = useState<'' | 'zip' | 'here'>('');
  const [now, setNow] = useState('');

  const usePlace = async (lat: number, lon: number, name: string | null) => {
    let point;
    try {
      point = await lookupPoint(lat, lon);
    } catch (e) {
      if (e instanceof WeatherError && e.status === 404) {
        throw new FriendlyError('Weather is only available for places in the United States.', 'Check the ZIP code and try again.');
      }
      throw new FriendlyError("The weather service didn't answer.", 'Try again in a minute.');
    }
    const place = (name || point.place || 'Your facility').slice(0, 80);
    set({ weather_lat: Math.round(lat * 10_000) / 10_000, weather_lon: Math.round(lon * 10_000) / 10_000, weather_place: place });
    setEditing(false);
    setZip('');
    try {
      const reading = await fetchReading(point.forecastUrl, Date.now());
      setNow(`Right now: ${formatTemp(reading.tempF, draft.temp_unit)}${draft.temp_unit}, ${reading.text}`);
    } catch {
      setNow('');
    }
    toast(`Weather set to ${place}. Press Save to show it on the TVs.`);
  };

  const findZip = async () => {
    const value = zip.trim();
    if (!/^\d{5}$/.test(value)) {
      fail(new FriendlyError('Please type a 5-digit ZIP code.', 'For example 75201.'));
      return;
    }
    setBusy('zip');
    try {
      let found;
      try {
        found = await lookupZip(value);
      } catch (e) {
        if (e instanceof WeatherError && e.status === 404) throw new FriendlyError(`We couldn't find ZIP code ${value}.`, 'Check the number and try again.');
        throw new FriendlyError("The ZIP code lookup didn't answer.", 'Try again in a minute, or use "Use this device\'s location".');
      }
      await usePlace(found.lat, found.lon, found.place);
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  };

  const useHere = () => {
    if (!navigator.geolocation) {
      fail(new FriendlyError("This browser can't share its location.", 'Type the ZIP code instead.'));
      return;
    }
    setBusy('here');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void usePlace(pos.coords.latitude, pos.coords.longitude, null)
          .catch(fail)
          .finally(() => setBusy(''));
      },
      () => {
        setBusy('');
        fail(new FriendlyError("We couldn't get this device's location.", 'Allow location when the browser asks, or type the ZIP code instead.'));
      },
      { timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  };

  return (
    <div className="weather-place">
      <span className="field-label">Weather for</span>
      {!editing && hasPlace ? (
        <div className="weather-current">
          <MapPin size={18} aria-hidden />
          <strong>{draft.weather_place || 'Your facility'}</strong>
          <Button variant="ghost" onClick={() => setEditing(true)}>
            Change
          </Button>
          <Button
            variant="ghost"
            className="danger-text"
            icon={<X size={16} />}
            onClick={() => {
              set({ weather_lat: null, weather_lon: null, weather_place: '' });
              setNow('');
              setEditing(true);
            }}
          >
            Remove
          </Button>
        </div>
      ) : (
        <div className="weather-find">
          <input
            value={zip}
            onChange={(e) => setZip(e.target.value.replace(/[^\d]/g, '').slice(0, 5))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void findZip();
              }
            }}
            inputMode="numeric"
            placeholder="ZIP code"
            aria-label="ZIP code"
          />
          <Button icon={<Search size={16} />} busy={busy === 'zip'} disabled={!!busy} onClick={() => void findZip()}>
            Find
          </Button>
          <Button variant="ghost" icon={<Crosshair size={16} />} busy={busy === 'here'} disabled={!!busy} onClick={useHere}>
            Use this device's location
          </Button>
          {hasPlace && (
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          )}
        </div>
      )}
      {now && <p className="muted small">{now}</p>}
      <div className="weather-unit">
        <Segmented
          label="Temperature in"
          value={draft.temp_unit}
          onChange={(v) => set({ temp_unit: v })}
          options={[
            { value: 'F', label: '°F' },
            { value: 'C', label: '°C' },
          ]}
        />
        <span className="field-hint">US only. From the National Weather Service; the TVs update it every 20 minutes.</span>
      </div>
      {!hasPlace && <p className="note">Weather shows once you pick a place.</p>}
    </div>
  );
}
