/*
 * The text slide designer: pick a template, fill in its boxes, choose an icon, background,
 * colors and font, and see the slide exactly as the TVs will show it.
 */
import { Check, ChevronDown, ChevronUp, ImageOff, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { pictureArea } from '../../shared/clock';
import { BACKGROUNDS, PATTERNS, readDesign, TEMPLATES, templateInfo } from '../../shared/design';
import { publicFileUrl } from '../../shared/env';
import { HEADING_FONTS, headingFont } from '../../shared/fonts';
import { ICONS, iconMarkup } from '../../shared/icons';
import { readLayers } from '../../shared/layers';
import type {
  Fit,
  ItineraryItem,
  Layout,
  Media,
  PayloadEvent,
  PayloadItem,
  Settings,
  SlideBackground,
  SlideDesign,
  SlideKind,
  SlideTemplate,
} from '../../shared/types';
import { previewData } from '../api';
import { RecordsFields, ScrollTextFields } from './ListFields';
import { Button, ColorField, Field, FieldGroup, Segmented, Toggle } from '../ui';

/* ------------------------------------------------------------------ icons */

export function IconGlyph({ id, size = 24 }: { id: string; size?: number }) {
  return <span className="icon-glyph" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: iconMarkup(id) }} />;
}

export function IconPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = ICONS.find((i) => i.id === value);
  const groups = useMemo(() => {
    const map: Record<string, typeof ICONS> = {};
    for (const icon of ICONS) (map[icon.group] ??= []).push(icon);
    return Object.entries(map);
  }, []);
  return (
    <div className="icon-picker">
      <button type="button" className="icon-current" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="icon-swatch">{current ? <IconGlyph id={current.id} size={28} /> : <ImageOff size={22} />}</span>
        <span>{current ? current.label : 'No icon'}</span>
        {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {open && (
        <div className="icon-grid-wrap">
          <button type="button" className={`icon-none${!current ? ' on' : ''}`} onClick={() => (onChange(''), setOpen(false))}>
            No icon
          </button>
          {groups.map(([group, icons]) => (
            <div key={group} className="icon-group">
              <span className="icon-group-name">{group}</span>
              <div className="icon-grid">
                {icons.map((icon) => (
                  <button
                    type="button"
                    key={icon.id}
                    className={`icon-tile${icon.id === value ? ' on' : ''}`}
                    title={icon.label}
                    aria-label={icon.label}
                    aria-pressed={icon.id === value}
                    onClick={() => {
                      onChange(icon.id);
                      setOpen(false);
                    }}
                  >
                    <IconGlyph id={icon.id} size={26} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------- templates */

function TemplateThumb({ id }: { id: SlideTemplate }) {
  switch (id) {
    case 'bigtype':
      return (
        <span className="tt tt-bigtype">
          <b className="tt-big">PACK</b>
          <b className="tt-big outline">THE</b>
          <b className="tt-big">GYM</b>
        </span>
      );
    case 'spotlight':
      return (
        <span className="tt tt-spotlight">
          <span className="tt-col">
            <b className="tt-kbar" />
            <b className="tt-word">SMITH</b>
            <b className="tt-line" />
          </span>
          <b className="tt-photo" />
        </span>
      );
    case 'score':
      return (
        <span className="tt tt-score">
          <b className="tt-row">
            <i>US</i>
            <em>56</em>
          </b>
          <b className="tt-row lost">
            <i>THEM</i>
            <em>48</em>
          </b>
        </span>
      );
    case 'scroll':
      return (
        <span className="tt tt-scroll">
          <b className="tt-line small" />
          <b className="tt-line" />
          <b className="tt-line" />
          <b className="tt-line small" />
          <b className="tt-line" />
        </span>
      );
    case 'records':
      return (
        <span className="tt tt-records">
          <b className="tt-rec head" />
          <b className="tt-rec" />
          <b className="tt-rec" />
          <b className="tt-rec" />
        </span>
      );
    case 'minimal':
      return (
        <span className="tt tt-minimal">
          <b className="tt-line small" />
          <b className="tt-line big" />
          <b className="tt-line" />
        </span>
      );
    case 'center':
      return (
        <span className="tt tt-center">
          <b className="tt-dot" />
          <b className="tt-line big" />
          <b className="tt-line" />
        </span>
      );
    case 'split':
      return (
        <span className="tt tt-split">
          <b className="tt-side" />
          <span className="tt-col">
            <b className="tt-line big" />
            <b className="tt-line" />
          </span>
        </span>
      );
    case 'game':
      return (
        <span className="tt tt-game">
          <b className="tt-word">US</b>
          <i>vs</i>
          <b className="tt-word">THEM</b>
          <b className="tt-bar" />
        </span>
      );
    case 'stat':
      return (
        <span className="tt tt-stat">
          <b className="tt-num">12-2</b>
          <b className="tt-line" />
        </span>
      );
    case 'countdown':
      return (
        <span className="tt tt-count">
          <b className="tt-num">11</b>
          <i>DAYS</i>
        </span>
      );
    case 'quote':
      return (
        <span className="tt tt-quote">
          <b className="tt-mark">“</b>
          <b className="tt-line big" />
          <b className="tt-line" />
        </span>
      );
    case 'poster':
      return (
        <span className="tt tt-poster">
          <span className="tt-col">
            <b className="tt-line big" />
            <b className="tt-line" />
          </span>
        </span>
      );
    default:
      return (
        <span className="tt tt-classic">
          <span className="tt-col">
            <b className="tt-kbar" />
            <b className="tt-line big" />
            <b className="tt-line" />
          </span>
          <b className="tt-stripes" />
        </span>
      );
  }
}

export function TemplatePicker({ value, onChange }: { value: SlideTemplate; onChange: (t: SlideTemplate) => void }) {
  return (
    <div className="template-grid" role="radiogroup" aria-label="Template">
      {TEMPLATES.map((t) => (
        <button
          type="button"
          key={t.id}
          role="radio"
          aria-checked={value === t.id}
          className={`template-card${value === t.id ? ' on' : ''}`}
          onClick={() => onChange(t.id)}
          title={t.description}
        >
          <TemplateThumb id={t.id} />
          <strong>{t.name}</strong>
          {value === t.id && (
            <span className="template-check">
              <Check size={14} />
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ the editor */

export interface DesignState {
  template: SlideTemplate;
  title: string;
  body: string;
  design: SlideDesign;
}

/** The boxes for the chosen template (headline, opponent, number, date...). */
export function TemplateFields({ state, set }: { state: DesignState; set: (patch: Partial<DesignState>) => void }) {
  const info = templateInfo(state.template);
  const d = readDesign(state.design, state.template);
  const setDesign = (patch: Partial<SlideDesign>) => set({ design: { ...state.design, ...patch } });
  const f = info.fields;
  const input = (key: 'kicker' | 'home' | 'away' | 'home_score' | 'away_score' | 'when' | 'where' | 'number', value: string) => {
    const field = f[key]!;
    return (
      <Field label={field.label} hint={field.hint}>
        <input value={value} maxLength={field.max} placeholder={field.placeholder} onChange={(e) => setDesign({ [key]: e.target.value })} />
      </Field>
    );
  };
  return (
    <div className="template-fields">
      <p className="muted small template-about">{info.description}</p>
      {f.kicker && input('kicker', state.design.kicker ?? '')}
      {f.home && f.home_score ? (
        <>
          <div className="row-score">
            {input('home', d.home)}
            {input('home_score', d.homeScore)}
          </div>
          <div className="row-score">
            {input('away', d.away)}
            {f.away_score && input('away_score', d.awayScore)}
          </div>
        </>
      ) : (
        f.home && (
          <div className="row-2">
            {input('home', d.home)}
            {f.away && input('away', d.away)}
          </div>
        )
      )}
      {f.number && input('number', d.number)}
      {f.date && (
        <Field label={f.date.label} hint="The slide counts down to this day, says “Today” on the day, then hides itself.">
          <input type="date" value={d.date} onChange={(e) => setDesign({ date: e.target.value })} />
        </Field>
      )}
      {f.title && (
        <Field label={f.title.label} hint={`${state.title.length}/${f.title.max}`}>
          <input value={state.title} maxLength={f.title.max} placeholder={f.title.placeholder} onChange={(e) => set({ title: e.target.value })} />
        </Field>
      )}
      {f.body && (
        <Field label={f.body.label} hint={`${state.body.length}/${f.body.max}`}>
          <textarea rows={3} value={state.body} maxLength={f.body.max} placeholder={f.body.placeholder} onChange={(e) => set({ body: e.target.value })} />
        </Field>
      )}
      {f.when && (
        <div className="row-2">
          {input('when', d.when)}
          {f.where && input('where', d.where)}
        </div>
      )}
      {state.template === 'scroll' && <ScrollTextFields design={state.design} setDesign={setDesign} />}
      {state.template === 'records' && <RecordsFields design={state.design} setDesign={setDesign} />}
    </div>
  );
}

const CAPS = [
  { value: 'theme', label: 'Like the theme' },
  { value: 'yes', label: 'CAPITALS' },
  { value: 'no', label: 'Normal' },
] as const;

/** Icon, background, colors, font and the rest of the look. `kind` 'schedule' shows only what applies to it. */
export function DesignFields({
  kind,
  state,
  set,
  settings,
  images,
}: {
  kind: SlideKind;
  state: DesignState;
  set: (patch: Partial<DesignState>) => void;
  settings: Settings;
  images: Media[] | null;
}) {
  const info = templateInfo(state.template);
  const d = readDesign(state.design, state.template);
  const setDesign = (patch: Partial<SlideDesign>) => set({ design: { ...state.design, ...patch } });
  const schedule = kind === 'schedule';
  const allowed: SlideBackground[] | null = schedule ? ['team', 'dark', 'light', 'solid'] : info.sidePhoto ? ['team', 'dark', 'light', 'solid', 'accent'] : null;
  const backgrounds = BACKGROUNDS.filter((b) => !allowed || allowed.includes(b.id));
  const [ownColors, setOwnColors] = useState(Boolean(d.textColor || d.accentColor));
  const themeFont = headingFont(settings.font_heading);

  return (
    <div className="design-fields">
      {!info.noIcon && (
        <FieldGroup label="Icon">
          <IconPicker value={d.icon} onChange={(icon) => setDesign({ icon })} />
        </FieldGroup>
      )}
      {!schedule && settings.logo_path && (
        <Toggle
          checked={d.logo}
          onChange={(logo) => setDesign({ logo })}
          label={state.template === 'split' || state.template === 'center' ? 'Show the logo instead of the icon' : 'Show your logo'}
        />
      )}

      <FieldGroup label="Background">
        <div className="bg-choices">
          {backgrounds.map((b) => (
            <button
              type="button"
              key={b.id}
              className={`bg-choice bg-${b.id}${d.background === b.id ? ' on' : ''}`}
              aria-pressed={d.background === b.id}
              onClick={() => setDesign({ background: b.id as SlideBackground })}
              style={
                {
                  '--c1': settings.primary_color,
                  '--c2': settings.secondary_color,
                  '--c3': settings.accent_color,
                  '--c4': d.bgColor || settings.secondary_color,
                } as CSSProperties
              }
            >
              <span className="bg-swatch" aria-hidden />
              {b.name}
            </button>
          ))}
        </div>
      </FieldGroup>
      {d.background === 'solid' && (
        <ColorField label="Background color" value={d.bgColor || settings.secondary_color} onChange={(bg_color) => setDesign({ bg_color })} />
      )}
      {d.background === 'photo' && !info.sidePhoto && (
        <PhotoChoice images={images} value={d.bg} dim={d.dim} onPick={(bg) => setDesign({ bg })} onDim={(dim) => setDesign({ dim })} />
      )}
      {info.sidePhoto && (
        <FieldGroup label="Their photo (optional)" hint="Shown on the right. Without one, the slide shows the jersey number big instead.">
          <PhotoChoice images={images} value={d.bg} dim={d.dim} onPick={(bg) => setDesign({ bg: bg === d.bg ? '' : bg })} />
        </FieldGroup>
      )}

      {!info.fixedAlign && !schedule && (
        <FieldGroup label="Text position">
          <Segmented
            label="Text position"
            value={d.align}
            onChange={(align) => setDesign({ align })}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'center', label: 'Centered' },
            ]}
          />
        </FieldGroup>
      )}
      {!schedule && !info.noPattern && (
        <FieldGroup label="Pattern">
          <Segmented
            label="Pattern"
            value={d.pattern}
            onChange={(pattern) => setDesign({ pattern })}
            options={PATTERNS.map((p) => ({ value: p.id, label: p.name }))}
          />
        </FieldGroup>
      )}

      <div className="row-2">
        <Field label="Headline font">
          <select value={d.font} onChange={(e) => setDesign({ font: e.target.value as SlideDesign['font'] })}>
            <option value="">Theme font ({themeFont.name})</option>
            {HEADING_FONTS.map((font) => (
              <option key={font.id} value={font.id}>
                {font.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Capital letters">
          <select
            value={d.caps === null ? 'theme' : d.caps ? 'yes' : 'no'}
            onChange={(e) => {
              const v = e.target.value;
              const next = { ...state.design };
              if (v === 'theme') delete next.caps;
              else next.caps = v === 'yes';
              set({ design: next });
            }}
          >
            {CAPS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Toggle
        checked={ownColors}
        onChange={(on) => {
          setOwnColors(on);
          if (!on) {
            const next = { ...state.design };
            delete next.text_color;
            delete next.accent_color;
            set({ design: next });
          }
        }}
        label="Pick my own text and highlight colors"
      />
      {ownColors && (
        <div className="row-2">
          <ColorField label="Text" value={d.textColor || '#FFFFFF'} onChange={(text_color) => setDesign({ text_color })} />
          <ColorField label="Highlight" value={d.accentColor || settings.accent_color} onChange={(accent_color) => setDesign({ accent_color })} />
        </div>
      )}
    </div>
  );
}

function PhotoChoice({
  images,
  value,
  dim,
  onPick,
  onDim,
}: {
  images: Media[] | null;
  value: string;
  dim: number;
  onPick: (id: string) => void;
  /** Leave out to hide the "darken" slider. */
  onDim?: (dim: number) => void;
}) {
  if (!images) return <p className="muted small">Loading your photos…</p>;
  if (images.length === 0)
    return (
      <p className="note">
        Upload a photo under <a href="#/media">Photos & Videos</a> first, then pick it here. Until then the slide uses your team colors.
      </p>
    );
  return (
    <div className="photo-choice">
      <div className="photo-strip" role="radiogroup" aria-label="Background photo">
        {images.map((m) => (
          <button
            type="button"
            key={m.id}
            role="radio"
            aria-checked={value === m.id}
            className={`photo-pick${value === m.id ? ' on' : ''}`}
            onClick={() => onPick(m.id)}
            title={m.file_name}
          >
            <img src={publicFileUrl(m.thumb_path || m.storage_path)} alt={m.file_name} loading="lazy" />
          </button>
        ))}
      </div>
      {!value && onDim && <p className="muted small">Pick a photo. Until then the slide uses your team colors.</p>}
      {onDim && (
        <label className="range-field">
          <span>Darken the photo so the text stands out</span>
          <input type="range" min={0} max={90} step={5} value={dim} onChange={(e) => onDim(Number(e.target.value))} />
          <span className="muted small">{dim}%</span>
        </label>
      )}
    </div>
  );
}

/* --------------------------------------------------------- live preview */

/** The slide drawn by the real TV page, in a frame, updated as you type. */
export function SlidePreview({
  kind,
  state,
  settings,
  layout,
  images,
  screenCode,
  media = null,
  fit = 'contain',
  seconds = 10,
}: {
  kind: SlideKind;
  state: DesignState;
  settings: Settings;
  layout: Layout;
  images: Media[] | null;
  screenCode: string | null;
  /** The picture or video of a photo/video slide. */
  media?: Media | null;
  fit?: Fit;
  seconds?: number;
}) {
  const [replay, setReplay] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0.3);
  const [loaded, setLoaded] = useState(false);
  const [calendar, setCalendar] = useState<{ events: PayloadEvent[]; itinerary: ItineraryItem[] } | null>(null);
  const area = pictureArea(layout, false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / area.width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [area.width]);

  // The schedule slide needs the calendar: borrow it from a TV's data.
  useEffect(() => {
    if (kind !== 'schedule' || !screenCode) return;
    let live = true;
    void previewData(screenCode)
      .then((data) => live && setCalendar(data))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [kind, screenCode]);

  const d = readDesign(state.design, state.template);
  const photo = (d.background === 'photo' || templateInfo(state.template).sidePhoto) && d.bg ? images?.find((m) => m.id === d.bg) : null;
  const item: PayloadItem = {
    id: 'preview',
    kind,
    duration: seconds,
    start_date: null,
    end_date: null,
    title: state.title,
    body: state.body,
    fit,
    template: state.template,
    design: state.design,
    bg: photo ? { path: photo.storage_path, width: photo.width, height: photo.height } : null,
    media: media
      ? {
          id: media.id,
          kind: media.kind,
          path: media.storage_path,
          mime: media.mime_type,
          width: media.width,
          height: media.height,
          duration: media.duration_seconds,
          size: media.size_bytes,
          blur: media.blur,
        }
      : null,
  };
  const message = JSON.stringify({ type: 'lobbytv:slide', item, settings, layout, events: calendar?.events ?? [], itinerary: calendar?.itinerary ?? [], replay });

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => frame.current?.contentWindow?.postMessage(JSON.parse(message), window.location.origin), 120);
    return () => clearTimeout(t);
  }, [message, loaded]);

  const moving = readLayers(state.design).some((l) => l.anim !== 'none');
  return (
    <>
      <div className="slide-preview" ref={box} style={{ aspectRatio: `${area.width} / ${area.height}` }}>
        <div className="slide-preview-inner" style={{ width: area.width, height: area.height, transform: `scale(${scale})` }}>
          <iframe ref={frame} title="Slide preview" src="/tv/?slide=1" width={area.width} height={area.height} tabIndex={-1} onLoad={() => setLoaded(true)} />
        </div>
      </div>
      {moving && (
        <Button variant="ghost" className="replay" icon={<RotateCcw size={16} />} onClick={() => setReplay((n) => n + 1)}>
          Play the animation again
        </Button>
      )}
    </>
  );
}
