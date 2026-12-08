/* Look & Logo page: fonts, side panel style, and how slides change. */
import { BODY_FONTS, HEADING_FONTS } from '../../shared/fonts';
import type { HeadingStyle, PanelStyle, Settings, Transition } from '../../shared/types';
import { Card, Field, FieldGroup, Segmented, Toggle } from '../ui';

export const STYLE_KEYS = [
  'font_heading',
  'font_body',
  'heading_caps',
  'transition',
  'transition_speed',
  'photo_motion',
  'panel_style',
  'heading_style',
  'today_label',
  'upcoming_label',
  'ticker_label',
] as const;

export type StyleFields = Pick<Settings, (typeof STYLE_KEYS)[number]>;

export const STYLE_DEFAULTS: StyleFields = {
  font_heading: 'barlow-condensed',
  font_body: 'barlow',
  heading_caps: true,
  transition: 'fade',
  transition_speed: 'normal',
  photo_motion: false,
  panel_style: 'classic',
  heading_style: 'slash',
  today_label: "Today's Schedule",
  upcoming_label: 'Coming Up',
  ticker_label: 'Updates',
};

export function FontSettings({ draft, set }: { draft: StyleFields; set: (patch: Partial<StyleFields>) => void }) {
  const caps = draft.heading_caps ? 'uppercase' : 'none';
  return (
    <Card title="Fonts">
      <FieldGroup label="Headlines" hint="Names, headlines, times and labels. All fonts are saved with the app, so TVs work offline.">
        <div className="font-grid">
          {HEADING_FONTS.map((font) => (
            <button
              type="button"
              key={font.id}
              className={`font-card${draft.font_heading === font.id ? ' on' : ''}`}
              aria-pressed={draft.font_heading === font.id}
              onClick={() => set({ font_heading: font.id })}
            >
              <span className="font-sample" style={{ fontFamily: font.family, textTransform: caps }}>
                Go Raiders
              </span>
              <strong>{font.name}</strong>
              <small>{font.note}</small>
            </button>
          ))}
        </div>
      </FieldGroup>
      <FieldGroup label="Other text" hint="Messages, event names and the scrolling messages.">
        <div className="font-grid body">
          {BODY_FONTS.map((font) => (
            <button
              type="button"
              key={font.id}
              className={`font-card${draft.font_body === font.id ? ' on' : ''}`}
              aria-pressed={draft.font_body === font.id}
              onClick={() => set({ font_body: font.id })}
            >
              <span className="font-sample body" style={{ fontFamily: font.family }}>
                Doors open at 6
              </span>
              <strong>{font.name}</strong>
              <small>{font.note}</small>
            </button>
          ))}
        </div>
      </FieldGroup>
      <Toggle checked={draft.heading_caps} onChange={(v) => set({ heading_caps: v })} label="Headlines in CAPITAL LETTERS" />
    </Card>
  );
}

const PANEL_STYLES: { id: PanelStyle; name: string }[] = [
  { id: 'classic', name: 'Classic' },
  { id: 'solid', name: 'Solid' },
  { id: 'gradient', name: 'Gradient' },
  { id: 'dark', name: 'Dark' },
  { id: 'light', name: 'Light' },
];

const HEADING_STYLES: { id: HeadingStyle; name: string }[] = [
  { id: 'slash', name: 'Slash' },
  { id: 'underline', name: 'Underline' },
  { id: 'block', name: 'Block' },
  { id: 'plain', name: 'Plain' },
];

export function PanelSettings({
  draft,
  set,
  colors,
}: {
  draft: StyleFields;
  set: (patch: Partial<StyleFields>) => void;
  colors: { primary: string; secondary: string; accent: string };
}) {
  const panelBg = (id: PanelStyle) =>
    id === 'dark'
      ? '#0c0d11'
      : id === 'light'
        ? '#f4f5f7'
        : id === 'gradient'
          ? `linear-gradient(180deg, ${colors.primary}, ${colors.secondary})`
          : id === 'classic'
            ? `repeating-linear-gradient(135deg, rgba(255,255,255,.05) 0 2px, transparent 2px 9px), ${colors.primary}`
            : colors.primary;
  return (
    <Card title="Side panel & labels">
      <p className="muted small">For TVs with the side panel or the frame layout.</p>
      <FieldGroup label="Panel style">
        <div className="choice-grid">
          {PANEL_STYLES.map((p) => (
            <button
              type="button"
              key={p.id}
              className={`choice${draft.panel_style === p.id ? ' on' : ''}`}
              aria-pressed={draft.panel_style === p.id}
              onClick={() => set({ panel_style: p.id })}
            >
              <span className={`panel-sample ${p.id}`} style={{ background: panelBg(p.id), borderLeftColor: colors.accent }} aria-hidden>
                <i />
                <i />
                <i />
              </span>
              {p.name}
            </button>
          ))}
        </div>
      </FieldGroup>
      <FieldGroup label="Heading style">
        <div className="choice-grid">
          {HEADING_STYLES.map((hs) => (
            <button
              type="button"
              key={hs.id}
              className={`choice${draft.heading_style === hs.id ? ' on' : ''}`}
              aria-pressed={draft.heading_style === hs.id}
              onClick={() => set({ heading_style: hs.id })}
            >
              <span className={`heading-sample ${hs.id}`} style={{ ['--hs-accent' as string]: colors.accent }} aria-hidden>
                Coming up
              </span>
              {hs.name}
            </button>
          ))}
        </div>
      </FieldGroup>
      <div className="row-2">
        <Field label="“Today” heading">
          <input value={draft.today_label} maxLength={40} placeholder="Today's Schedule" onChange={(e) => set({ today_label: e.target.value })} />
        </Field>
        <Field label="“Coming up” heading">
          <input value={draft.upcoming_label} maxLength={40} placeholder="Coming Up" onChange={(e) => set({ upcoming_label: e.target.value })} />
        </Field>
      </div>
      <Field label="Label on the scrolling messages" hint="The colored tab at the left of the messages along the bottom.">
        <input value={draft.ticker_label} maxLength={24} placeholder="Updates" onChange={(e) => set({ ticker_label: e.target.value })} />
      </Field>
    </Card>
  );
}

const TRANSITIONS: { id: Transition; name: string; text: string }[] = [
  { id: 'fade', name: 'Fade', text: 'Soft cross-fade' },
  { id: 'push', name: 'Push', text: 'Slides push in from the right' },
  { id: 'rise', name: 'Rise', text: 'Fades in, rising up' },
  { id: 'zoom', name: 'Zoom', text: 'Zooms in from a little bigger' },
  { id: 'sweep', name: 'Team sweep', text: 'A band of your colors wipes across' },
  { id: 'cut', name: 'Cut', text: 'Instant, no animation' },
  { id: 'mix', name: 'Mix it up', text: 'A different one each time' },
];

export function MotionSettings({ draft, set }: { draft: StyleFields; set: (patch: Partial<StyleFields>) => void }) {
  return (
    <Card title="Slide transitions">
      <div className="choice-grid wide">
        {TRANSITIONS.map((t) => (
          <button
            type="button"
            key={t.id}
            className={`choice text${draft.transition === t.id ? ' on' : ''}`}
            aria-pressed={draft.transition === t.id}
            onClick={() => set({ transition: t.id })}
          >
            <span className={`tr-demo ${t.id}`} aria-hidden>
              <i />
            </span>
            <strong>{t.name}</strong>
            <small>{t.text}</small>
          </button>
        ))}
      </div>
      <FieldGroup label="Speed">
        <Segmented
          label="Speed"
          value={draft.transition_speed}
          onChange={(v) => set({ transition_speed: v })}
          options={[
            { value: 'slow', label: 'Slow' },
            { value: 'normal', label: 'Normal' },
            { value: 'fast', label: 'Fast' },
          ]}
        />
      </FieldGroup>
      <Toggle checked={draft.photo_motion} onChange={(v) => set({ photo_motion: v })} label="Slow zoom on photos (gentle movement while a picture is up)" />
      <p className="muted small">Watch the preview: it plays your slideshow with these choices.</p>
    </Card>
  );
}
