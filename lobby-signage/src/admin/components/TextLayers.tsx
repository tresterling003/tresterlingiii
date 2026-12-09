/*
 * "Text on top": add words over any slide (a photo, a video, a designed slide), each with
 * its own look and animation. Saved in the slide's design.layers (see shared/layers.ts).
 */
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Copy, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { HEADING_FONTS, headingFont } from '../../shared/fonts';
import {
  editLayers,
  LAYER_ANIMS,
  LAYER_BOXES,
  LAYER_POSITIONS,
  LAYER_PRESETS,
  LAYER_SPEEDS,
  LAYER_STYLES,
  MAX_LAYER_TEXT,
  MAX_LAYERS,
  newLayerId,
  qrAnim,
  qrParts,
  type LayerAnim,
  type LayerBox,
  type LayerStyle,
  type TextLayer,
} from '../../shared/layers';
import type { HeadingFont, Settings, SlideDesign } from '../../shared/types';
import { ColorField, Field, FieldGroup, IconButton, Segmented, Stepper, Toggle } from '../ui';

const COLORED_BOXES: LayerBox[] = ['solid', 'bar', 'marker'];

function snippet(text: string): string {
  const line = text.trim().split('\n')[0] || '';
  return line.length > 38 ? `${line.slice(0, 36)}…` : line || 'Empty text';
}

export function TextLayersEditor({
  design,
  onChange,
  settings,
}: {
  design: SlideDesign;
  onChange: (design: SlideDesign) => void;
  settings: Settings;
}) {
  const layers = editLayers(design);
  const [open, setOpen] = useState<string | null>(layers.length === 1 ? layers[0].id : null);
  const save = (next: TextLayer[]) => onChange({ ...design, layers: next });
  const update = (id: string, patch: Partial<TextLayer>) => save(layers.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const move = (index: number, by: number) => {
    const next = layers.slice();
    const [l] = next.splice(index, 1);
    next.splice(index + by, 0, l);
    save(next);
  };
  const add = (layer: Omit<TextLayer, 'id'>) => {
    const id = newLayerId();
    save([...layers, { ...layer, id }]);
    setOpen(id);
  };

  return (
    <div className="text-layers">
      {layers.length === 0 && (
        <p className="muted small">
          Put words over this slide: a big headline, a caption, a name tag, a scrolling ticker or end credits. Each one can animate in.
        </p>
      )}
      {layers.map((layer, index) => (
        <LayerCard
          key={layer.id}
          layer={layer}
          index={index}
          count={layers.length}
          open={open === layer.id}
          settings={settings}
          onToggle={() => setOpen(open === layer.id ? null : layer.id)}
          onChange={(patch) => update(layer.id, patch)}
          onMove={(by) => move(index, by)}
          onCopy={layers.length < MAX_LAYERS ? () => add({ ...layer, delay: layer.delay }) : undefined}
          onRemove={() => save(layers.filter((l) => l.id !== layer.id))}
        />
      ))}
      {layers.length < MAX_LAYERS ? (
        <div className="layer-add">
          <span className="field-label">{layers.length ? 'Add more text' : 'Add text'}</span>
          <div className="preset-chips">
            {LAYER_PRESETS.map((p) => (
              <button type="button" key={p.id} className="preset-chip" onClick={() => add({ ...p.layer })} title={p.hint}>
                <Plus size={15} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="muted small">That's the most text boxes one slide can have ({MAX_LAYERS}).</p>
      )}
    </div>
  );
}

function LayerCard({
  layer,
  index,
  count,
  open,
  settings,
  onToggle,
  onChange,
  onMove,
  onCopy,
  onRemove,
}: {
  layer: TextLayer;
  index: number;
  count: number;
  open: boolean;
  settings: Settings;
  onToggle: () => void;
  onChange: (patch: Partial<TextLayer>) => void;
  onMove: (by: number) => void;
  onCopy?: () => void;
  onRemove: () => void;
}) {
  const [ownColors, setOwnColors] = useState(Boolean(layer.color || layer.box_color));
  const anim = LAYER_ANIMS.find((a) => a.id === layer.anim)!;
  const style = LAYER_STYLES.find((s) => s.id === layer.style)!;
  const themeFont = headingFont(settings.font_heading);
  const isQr = layer.style === 'qr';
  const qr = isQr ? qrParts(layer.text) : null;
  const anims = isQr ? LAYER_ANIMS.filter((a) => qrAnim(a.id) === a.id) : LAYER_ANIMS;
  const textHint = isQr
    ? qr && /^https?:\/\/\S+\.\S+/i.test(qr.url)
      ? 'First line: the web address the code opens. Second line: a short caption (optional).'
      : 'Put the full web address on the first line, starting with https://'
    : layer.anim === 'credits' || layer.style === 'credits'
      ? 'One name per line. End a line with “:” to make it a heading, and leave a line empty for a gap.'
      : layer.anim === 'ticker'
        ? 'Scrolls across the screen again and again. New lines become “·”.'
        : 'Press Enter for a new line.';
  const placeHint =
    layer.anim === 'ticker'
      ? 'A ticker runs the full width: top, middle or bottom row.'
      : layer.anim === 'credits'
        ? 'Credits roll up the whole screen: left, middle or right column.'
        : '';
  const boxColorUsed = COLORED_BOXES.indexOf(layer.box) >= 0 || layer.anim === 'wipe' || layer.anim === 'credits';
  return (
    <div className={`layer-card${open ? ' open' : ''}`}>
      <div className="layer-head">
        <button type="button" className="layer-toggle" onClick={onToggle} aria-expanded={open}>
          <span className="layer-num">{index + 1}</span>
          <span className="layer-name">
            <strong>{snippet(layer.text)}</strong>
            <small>
              {style.name} · {anim.name}
              {layer.delay ? ` · after ${layer.delay} s` : ''}
            </small>
          </span>
          {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        <IconButton label="Move up" onClick={() => onMove(-1)} disabled={index === 0}>
          <ArrowUp size={17} />
        </IconButton>
        <IconButton label="Move down" onClick={() => onMove(1)} disabled={index === count - 1}>
          <ArrowDown size={17} />
        </IconButton>
        {onCopy && (
          <IconButton label="Make a copy of this text" onClick={onCopy}>
            <Copy size={17} />
          </IconButton>
        )}
        <IconButton label="Remove this text" className="danger-text" onClick={onRemove}>
          <Trash2 size={17} />
        </IconButton>
      </div>
      {open && (
        <div className="layer-body">
          <Field label="Text" hint={textHint}>
            <textarea
              rows={layer.anim === 'credits' ? 7 : 3}
              value={layer.text}
              maxLength={MAX_LAYER_TEXT}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder="Type the words"
            />
          </Field>
          <div className="row-2">
            <Field label="Style" hint={style.hint}>
              <select value={layer.style} onChange={(e) => onChange({ style: e.target.value as LayerStyle })}>
                {LAYER_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Animation" hint={anim.hint}>
              <select value={isQr ? qrAnim(layer.anim) : layer.anim} onChange={(e) => onChange({ anim: e.target.value as LayerAnim })}>
                {anims.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="layer-place">
            <FieldGroup label="Where">
              <div className="pos-grid" role="radiogroup" aria-label="Where">
                {LAYER_POSITIONS.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    role="radio"
                    aria-checked={layer.pos === p.id}
                    aria-label={p.name}
                    title={p.name}
                    className={layer.pos === p.id ? 'on' : ''}
                    onClick={() => onChange({ pos: p.id })}
                  >
                    <span />
                  </button>
                ))}
              </div>
            </FieldGroup>
            <div className="layer-numbers">
              <label className="range-field">
                <span>Size</span>
                <input type="range" min={50} max={250} step={5} value={layer.size} onChange={(e) => onChange({ size: Number(e.target.value) })} />
                <span className="muted small">{layer.size}%</span>
              </label>
              <Field label="Starts" hint="Seconds after the slide comes on.">
                <Stepper
                  value={layer.delay}
                  onChange={(delay) => onChange({ delay: Math.round(delay * 10) / 10 })}
                  min={0}
                  max={60}
                  step={0.5}
                  suffix="sec"
                />
              </Field>
            </div>
          </div>
          {placeHint && <p className="muted small layer-hint">{placeHint}</p>}
          {layer.anim === 'ticker' && !isQr && (
            <FieldGroup label="Scroll speed">
              <Segmented
                label="Scroll speed"
                value={layer.speed}
                onChange={(speed) => onChange({ speed })}
                options={LAYER_SPEEDS.map((sp) => ({ value: sp.id, label: sp.name }))}
              />
            </FieldGroup>
          )}
          {isQr ? (
            <p className="muted small">
              QR codes are always black on white, so every phone can read them. Make it at least 100% size, and test it with your phone on the TV.
            </p>
          ) : (
            <>
              <FieldGroup label="Behind the text">
                <Segmented
                  label="Behind the text"
                  value={layer.box}
                  onChange={(box) => onChange({ box })}
                  options={LAYER_BOXES.map((b) => ({ value: b.id, label: b.name }))}
                />
              </FieldGroup>
              <Field label="Font">
                <select value={layer.font} onChange={(e) => onChange({ font: e.target.value as HeadingFont | '' })}>
                  <option value="">Theme font ({themeFont.name})</option>
                  {HEADING_FONTS.map((font) => (
                    <option key={font.id} value={font.id}>
                      {font.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Toggle
                checked={ownColors}
                onChange={(on) => {
                  setOwnColors(on);
                  if (!on) onChange({ color: '', box_color: '' });
                }}
                label="Pick my own colors"
              />
              {ownColors && (
                <div className="row-2">
                  <ColorField label="Text color" value={layer.color || '#FFFFFF'} onChange={(color) => onChange({ color })} />
                  {boxColorUsed && (
                    <ColorField
                      label="Box, bar or marker color"
                      value={layer.box_color || settings.accent_color}
                      onChange={(box_color) => onChange({ box_color })}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
