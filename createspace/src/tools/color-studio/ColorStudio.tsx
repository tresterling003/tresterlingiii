import { ArrowLeftRight, Copy, Download, FolderUp, ImagePlus, Lock, Minus, Plus, Save, Shuffle, Trash2, Unlock, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { useCloud } from '@/cloud/CloudProvider';
import { newId } from '@/cloud/projectModel';
import { SaveToProjectDialog } from '@/components/cloud/SaveToProjectDialog';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { saveFile } from '@/lib/saveFile';
import { readJSON, writeJSON } from '@/lib/storage';
import {
  colorAt,
  colorName,
  contrastRatio,
  extractPalette,
  fixContrast,
  formats,
  gradientCss,
  HARMONIES,
  harmony,
  normalizeHex,
  paletteExports,
  randomColor,
  readableOn,
  scale,
  simulate,
  VISION,
  wcag,
  type GradientKind,
  type GradientStop,
  type Harmony,
  type Vision,
} from './color';
import { useSavedPalettes } from './useSavedPalettes';

type Tab = 'palette' | 'gradient' | 'contrast' | 'image' | 'saved';
interface Swatch {
  hex: string;
  locked: boolean;
}
const TABS: { id: Tab; label: string }[] = [
  { id: 'palette', label: 'Palette' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'contrast', label: 'Contrast' },
  { id: 'image', label: 'From image' },
  { id: 'saved', label: 'Saved' },
];
const isSwatches = (v: unknown): v is Swatch[] => Array.isArray(v) && v.length >= 2 && v.every((s) => s && typeof s.hex === 'string' && normalizeHex(s.hex));
const START: Swatch[] = harmony('#e4572e', 'analogous', () => 0.5).map((hex) => ({ hex, locked: false }));

/** Copy text; returns whether it worked. */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand?.('copy') ?? false;
    ta.remove();
    return ok;
  }
}

export default function ColorStudio() {
  const { status, downloads } = useCloud();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as Tab) : 'palette'));
  const [palette, setPalette] = useState<Swatch[]>(() => readJSON('color-current', START, isSwatches));
  const [selected, setSelected] = useState(0);
  const [mode, setMode] = useState<Harmony>('analogous');
  const [vision, setVision] = useState<Vision>('normal');
  const [toast, setToast] = useState('');
  const [saveBlob, setSaveBlob] = useState<{ blob: Blob; name: string } | null>(null);
  const saved = useSavedPalettes();

  useEffect(() => void writeJSON('color-current', palette), [palette]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const copy = async (text: string, what = text) => setToast((await copyText(text)) ? `Copied ${what}` : 'Couldn’t copy. Select the text and copy it instead.');
  const colors = palette.map((s) => s.hex);
  const sel = palette[Math.min(selected, palette.length - 1)];

  const generate = (base?: string) => {
    const anchor = base ?? palette.find((s) => s.locked)?.hex ?? randomColor();
    const fresh = harmony(anchor, mode);
    setPalette((p) => p.map((s, i) => (s.locked && !base ? s : { hex: fresh[i % fresh.length] === anchor && i > 0 ? randomColor() : fresh[i % fresh.length], locked: s.locked && !base })));
  };

  // Space bar = new palette (when not typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (tab !== 'palette' || e.code !== 'Space' || (e.target as HTMLElement).closest('input,textarea,select,button')) return;
      e.preventDefault();
      generate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const setHex = (i: number, hex: string) => setPalette((p) => p.map((s, j) => (j === i ? { ...s, hex } : s)));
  const usePalette = (list: string[]) => {
    setPalette(list.slice(0, 8).map((hex) => ({ hex, locked: false })));
    setSelected(0);
    setTab('palette');
    setToast('Palette loaded');
  };

  const paletteImage = async () => {
    const W = 1200, H = 630;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const w = W / colors.length;
    colors.forEach((hex, i) => {
      ctx.fillStyle = hex;
      ctx.fillRect(Math.round(i * w), 0, Math.ceil(w), H);
      ctx.fillStyle = readableOn(hex);
      ctx.font = '700 28px system-ui, sans-serif';
      ctx.fillText(hex.toUpperCase(), i * w + 24, H - 60);
      ctx.font = '500 20px system-ui, sans-serif';
      ctx.fillText(colorName(hex), i * w + 24, H - 28);
    });
    return new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  };
  const downloadBlob = async (blob: Blob | null, name: string) => {
    if (!blob) return;
    try {
      await saveFile(blob, name, downloads);
      setToast(`Downloaded ${name}`);
    } catch (e) {
      if ((e as { code?: string })?.code !== 'declined') setToast('The download didn’t start.');
    }
  };

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Color Studio sections" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn('h-10 shrink-0 rounded-full px-4 text-sm font-bold shadow-card', tab === t.id ? 'bg-ink text-ink-contrast' : 'bg-surface text-muted hover:text-fg')}
          >
            {t.label}
            {t.id === 'saved' && saved.palettes.length > 0 && <span className="ml-1 opacity-60">{saved.palettes.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'palette' && (
        <>
          {/* Swatches */}
          <section aria-label="Palette" className="panel overflow-hidden p-2 sm:p-3">
            <ul className="flex h-56 gap-1.5 sm:h-72" aria-label="Palette colors">
              {palette.map((s, i) => {
                const shown = simulate(s.hex, vision);
                const ink = readableOn(shown);
                return (
                  <li key={i} className="relative min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setSelected(i)}
                      aria-label={`Color ${i + 1}: ${s.hex.toUpperCase()}, ${colorName(s.hex)}${s.locked ? ', locked' : ''}`}
                      aria-pressed={i === selected}
                      className={cn('flex size-full flex-col justify-end rounded-2xl p-2 text-left transition-transform sm:p-3', i === selected && 'ring-[3px] ring-ink ring-offset-2 ring-offset-panel')}
                      style={{ background: shown, color: ink }}
                    >
                      <span className="block truncate text-xs font-extrabold sm:text-base">{s.hex.toUpperCase()}</span>
                      <span className="hidden truncate text-xs font-semibold opacity-80 sm:block">{colorName(s.hex)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPalette((p) => p.map((x, j) => (j === i ? { ...x, locked: !x.locked } : x)))}
                      aria-label={s.locked ? `Unlock color ${i + 1}` : `Lock color ${i + 1}`}
                      aria-pressed={s.locked}
                      title={s.locked ? 'Unlock' : 'Lock (keep when generating)'}
                      className={cn('absolute top-2 left-1/2 grid size-8 -translate-x-1/2 place-items-center rounded-full', s.locked ? 'bg-black/30' : 'bg-black/10 opacity-70 hover:opacity-100')}
                      style={{ color: ink }}
                    >
                      {s.locked ? <Lock className="size-4" aria-hidden="true" /> : <Unlock className="size-4" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => generate()}>
              <Shuffle aria-hidden="true" /> Generate
            </Button>
            <span className="hidden text-xs font-bold text-muted sm:inline">or press Space</span>
            <label className="flex items-center gap-2 text-sm font-bold text-muted">
              Harmony
              <select value={mode} onChange={(e) => setMode(e.target.value as Harmony)} className="h-10 rounded-full border border-line bg-surface px-3 font-bold text-fg shadow-card">
                {HARMONIES.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="ml-auto flex items-center gap-1.5">
              <IconBtn label="Remove a color" onClick={() => palette.length > 2 && (setPalette((p) => p.filter((_, i) => i !== selected)), setSelected(0))} disabled={palette.length <= 2}>
                <Minus />
              </IconBtn>
              <IconBtn label="Add a color" onClick={() => palette.length < 8 && setPalette((p) => [...p, { hex: randomColor(), locked: false }])} disabled={palette.length >= 8}>
                <Plus />
              </IconBtn>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Selected color */}
            <section aria-label="Selected color" className="panel space-y-4 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <label className="relative size-14 shrink-0 cursor-pointer overflow-hidden rounded-2xl shadow-card" style={{ background: sel.hex }} title="Pick a color">
                  <span className="sr-only">Pick color {selected + 1}</span>
                  <input type="color" value={sel.hex} onChange={(e) => setHex(selected, e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
                </label>
                <div className="min-w-0 flex-1">
                  <HexInput value={sel.hex} onChange={(h) => setHex(selected, h)} label={`Hex for color ${selected + 1}`} />
                  <p className="mt-1 px-1 text-xs font-bold text-muted">{colorName(sel.hex)}</p>
                </div>
                <Button size="sm" onClick={() => generate(sel.hex)} title="Build a new palette around this color">
                  <Wand2 aria-hidden="true" /> Build around
                </Button>
              </div>
              <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2" aria-label="Color codes">
                {Object.entries(formats(sel.hex)).map(([k, v]) => (
                  <li key={k}>
                    <button type="button" onClick={() => copy(v)} className="flex w-full items-center gap-2 rounded-xl bg-surface px-3 py-2 text-left shadow-card hover:bg-surface-2">
                      <span className="w-12 text-xs font-extrabold text-muted">{k}</span>
                      <code className="min-w-0 flex-1 truncate text-sm font-semibold">{v}</code>
                      <Copy className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <div>
                <h3 className="mb-1.5 px-1 text-sm font-extrabold">Tints & shades</h3>
                <ul className="grid grid-cols-10 overflow-hidden rounded-xl" aria-label="Tints and shades">
                  {scale(sel.hex).map((s) => (
                    <li key={s.name}>
                      <button type="button" onClick={() => copy(s.hex)} title={`${s.name}: ${s.hex}`} aria-label={`Copy ${s.name} ${s.hex}`} className="flex h-12 w-full items-end justify-center pb-1 text-[0.625rem] font-extrabold" style={{ background: s.hex, color: readableOn(s.hex) }}>
                        {s.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Export */}
            <section aria-label="Export palette" className="panel space-y-3 p-4 sm:p-5">
              <h3 className="text-sm font-extrabold">Export</h3>
              <ExportCode colors={colors} onCopy={copy} />
              <label className="flex items-center gap-2 text-sm font-bold text-muted">
                Preview as
                <select value={vision} onChange={(e) => setVision(e.target.value as Vision)} className="h-9 min-w-0 flex-1 rounded-full border border-line bg-surface px-3 text-sm font-bold text-fg">
                  {VISION.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <SavePalette colors={colors} where={saved.where} onSave={(name) => saved.save((l) => [{ id: newId('pal'), name, colors, createdAt: new Date().toISOString() }, ...l]).then(() => setToast(`Saved to ${saved.where}`))} />
                <Button size="sm" onClick={async () => downloadBlob(await paletteImage(), 'palette.png')}>
                  <Download aria-hidden="true" /> PNG
                </Button>
                {status === 'ready' && (
                  <Button size="sm" onClick={async () => { const b = await paletteImage(); if (b) setSaveBlob({ blob: b, name: 'palette.png' }); }}>
                    <FolderUp aria-hidden="true" /> To project
                  </Button>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {tab === 'gradient' && <GradientMaker colors={colors} onCopy={copy} onDownload={downloadBlob} onSaveToProject={status === 'ready' ? (blob, name) => setSaveBlob({ blob, name }) : undefined} />}
      {tab === 'contrast' && <ContrastChecker colors={colors} />}
      {tab === 'image' && <FromImage onUse={usePalette} onCopy={copy} />}
      {tab === 'saved' && (
        <section aria-label="Saved palettes" className="panel p-4 sm:p-5">
          <p className="mb-3 px-1 text-sm text-muted">Saved in {saved.where}.</p>
          {saved.palettes.length === 0 ? (
            <p className="px-1 text-sm font-semibold text-muted">No saved palettes yet. Use “Save” on the Palette tab.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2" aria-label="Saved palette list">
              {saved.palettes.map((p) => (
                <li key={p.id} className="rounded-2xl bg-surface p-3 shadow-card">
                  <button type="button" onClick={() => usePalette(p.colors)} className="flex h-14 w-full overflow-hidden rounded-xl" aria-label={`Open ${p.name}`}>
                    {p.colors.map((c, i) => (
                      <span key={i} className="flex-1" style={{ background: c }} />
                    ))}
                  </button>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-extrabold">{p.name}</span>
                    <IconBtn label={`Delete ${p.name}`} onClick={() => saved.save((l) => l.filter((x) => x.id !== p.id))}>
                      <Trash2 />
                    </IconBtn>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {toast && (
        <p role="status" className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 animate-fade-up rounded-full bg-ink px-4 py-2 text-sm font-bold text-ink-contrast shadow-lift">
          {toast}
        </p>
      )}
      {saveBlob && <SaveToProjectDialog blob={saveBlob.blob} filename={saveBlob.name} onClose={() => setSaveBlob(null)} onSaved={setToast} />}
    </div>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid size-9 place-items-center rounded-full bg-surface shadow-card hover:bg-surface-2 disabled:opacity-40 [&_svg]:size-4">
      {children}
    </button>
  );
}

function HexInput({ value, onChange, label }: { value: string; onChange: (hex: string) => void; label: string }) {
  const [text, setText] = useState(value.toUpperCase());
  useEffect(() => setText(value.toUpperCase()), [value]);
  const bad = !normalizeHex(text);
  return (
    <input
      aria-label={label}
      aria-invalid={bad}
      value={text}
      spellCheck={false}
      onChange={(e) => {
        setText(e.target.value);
        const h = normalizeHex(e.target.value);
        if (h) onChange(h);
      }}
      onBlur={() => setText(value.toUpperCase())}
      className={cn('h-10 w-full rounded-xl border bg-surface px-3 font-mono text-base font-bold uppercase shadow-card outline-none focus:ring-4 focus:ring-brand/15', bad ? 'border-red-500' : 'border-line')}
    />
  );
}

function ExportCode({ colors, onCopy }: { colors: string[]; onCopy: (t: string, what?: string) => void }) {
  const exports = paletteExports(colors);
  const [fmt, setFmt] = useState<keyof typeof exports>('CSS variables');
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1">
        {(Object.keys(exports) as (keyof typeof exports)[]).map((k) => (
          <button key={k} type="button" aria-pressed={fmt === k} onClick={() => setFmt(k)} className={cn('h-8 rounded-full px-3 text-xs font-bold', fmt === k ? 'bg-ink text-ink-contrast' : 'bg-surface text-muted shadow-card hover:text-fg')}>
            {k}
          </button>
        ))}
      </div>
      <div className="relative">
        <pre className="max-h-40 overflow-auto rounded-xl bg-surface p-3 text-xs font-semibold shadow-card" aria-label={`${fmt} code`}>
          {exports[fmt]}
        </pre>
        <button type="button" onClick={() => onCopy(exports[fmt], fmt)} className="absolute top-2 right-2 inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3 text-xs font-bold hover:bg-line">
          <Copy className="size-3.5" aria-hidden="true" /> Copy
        </button>
      </div>
    </div>
  );
}

function SavePalette({ onSave, where }: { colors: string[]; where: string; onSave: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  if (!open)
    return (
      <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
        <Save aria-hidden="true" /> Save
      </Button>
    );
  return (
    <form
      className="flex w-full items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(name.trim() || 'Untitled palette');
        setOpen(false);
        setName('');
      }}
    >
      <input autoFocus aria-label="Palette name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={`Name (saved to ${where})`} className="h-9 min-w-0 flex-1 rounded-full border border-line bg-surface px-3 text-sm font-semibold" />
      <Button size="sm" type="submit" variant="primary">
        Save
      </Button>
      <IconBtn label="Cancel" onClick={() => setOpen(false)}>
        <X />
      </IconBtn>
    </form>
  );
}

// ---------------- Gradient Maker ----------------
const SIZES = [
  { label: 'Desktop 1920×1080', w: 1920, h: 1080 },
  { label: 'Square 1080×1080', w: 1080, h: 1080 },
  { label: 'Story 1080×1920', w: 1080, h: 1920 },
  { label: 'Thumbnail 1280×720', w: 1280, h: 720 },
  { label: 'Phone 1170×2532', w: 1170, h: 2532 },
];

function GradientMaker({
  colors,
  onCopy,
  onDownload,
  onSaveToProject,
}: {
  colors: string[];
  onCopy: (t: string, what?: string) => void;
  onDownload: (b: Blob | null, name: string) => void;
  onSaveToProject?: (b: Blob, name: string) => void;
}) {
  const [kind, setKind] = useState<GradientKind>('linear');
  const [angle, setAngle] = useState(135);
  const [stops, setStops] = useState<GradientStop[]>(() => [
    { id: 'a', color: colors[0], pos: 0 },
    { id: 'b', color: colors[Math.min(2, colors.length - 1)], pos: 100 },
  ]);
  const [size, setSize] = useState(0);
  const css = gradientCss(kind, angle, stops);
  const update = (id: string, patch: Partial<GradientStop>) => setStops((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const render = async () => {
    const { w, h } = SIZES[size];
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const rad = (angle * Math.PI) / 180;
    let g: CanvasGradient;
    if (kind === 'linear') {
      const len = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
      const dx = (Math.sin(rad) * len) / 2, dy = (-Math.cos(rad) * len) / 2;
      g = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
    } else if (kind === 'radial') g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w / 2, h / 2));
    else g = ctx.createConicGradient(rad - Math.PI / 2, w / 2, h / 2);
    for (const s of [...stops].sort((a, b) => a.pos - b.pos)) g.addColorStop(s.pos / 100, s.color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  };
  const fileName = () => `gradient-${SIZES[size].w}x${SIZES[size].h}.png`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-label="Gradient preview" className="panel p-3 sm:p-4">
        <div data-testid="gradient-preview" className="aspect-video w-full rounded-2xl shadow-card" style={{ background: css }} />
        <div className="relative mt-3">
          <pre className="overflow-x-auto rounded-xl bg-surface p-3 pr-20 text-xs font-semibold shadow-card" aria-label="Gradient CSS">
            background: {css};
          </pre>
          <button type="button" onClick={() => onCopy(`background: ${css};`, 'CSS')} className="absolute top-2 right-2 inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3 text-xs font-bold hover:bg-line">
            <Copy className="size-3.5" aria-hidden="true" /> Copy
          </button>
        </div>
      </section>
      <aside aria-label="Gradient controls" className="panel space-y-4 p-4">
        <div role="radiogroup" aria-label="Gradient type" className="grid grid-cols-3 gap-1 rounded-full bg-surface-2 p-1">
          {(['linear', 'radial', 'conic'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cn('h-9 rounded-full text-sm font-bold capitalize', kind === k ? 'bg-surface shadow-card' : 'text-muted')}>
              {k}
            </button>
          ))}
        </div>
        {kind !== 'radial' && (
          <label className="block px-1">
            <span className="flex justify-between text-sm font-bold">
              Angle <span className="text-muted tabular-nums">{angle}°</span>
            </span>
            <input type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full accent-[var(--color-ink)]" />
          </label>
        )}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-1">
            <h3 className="text-sm font-extrabold">Color stops</h3>
            <div className="flex gap-1.5">
              <IconBtn
                label="Use palette colors"
                onClick={() => setStops(colors.map((c, i) => ({ id: newId('s'), color: c, pos: Math.round((i / (colors.length - 1)) * 100) })))}
              >
                <Wand2 />
              </IconBtn>
              <IconBtn label="Random gradient" onClick={() => setStops([{ id: newId('s'), color: randomColor(), pos: 0 }, { id: newId('s'), color: randomColor(), pos: 100 }])}>
                <Shuffle />
              </IconBtn>
              <IconBtn
                label="Add a stop"
                disabled={stops.length >= 8}
                onClick={() => {
                  const sorted = [...stops].sort((a, b) => a.pos - b.pos);
                  let gap = 0, pos = 50;
                  for (let i = 0; i < sorted.length - 1; i++) if (sorted[i + 1].pos - sorted[i].pos > gap) (gap = sorted[i + 1].pos - sorted[i].pos), (pos = Math.round((sorted[i].pos + sorted[i + 1].pos) / 2));
                  setStops((s) => [...s, { id: newId('s'), color: colorAt(s, pos), pos }]);
                }}
              >
                <Plus />
              </IconBtn>
            </div>
          </div>
          <ul className="space-y-2" aria-label="Stops">
            {[...stops].sort((a, b) => a.pos - b.pos).map((s, i) => (
              <li key={s.id} className="flex items-center gap-2">
                <label className="relative size-9 shrink-0 cursor-pointer rounded-full shadow-card" style={{ background: s.color }}>
                  <span className="sr-only">Stop {i + 1} color</span>
                  <input type="color" value={s.color} onChange={(e) => update(s.id, { color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
                <input type="range" aria-label={`Stop ${i + 1} position`} min={0} max={100} value={s.pos} onChange={(e) => update(s.id, { pos: Number(e.target.value) })} className="min-w-0 flex-1 accent-[var(--color-ink)]" />
                <span className="w-9 text-right text-xs font-bold text-muted tabular-nums">{s.pos}%</span>
                <IconBtn label={`Remove stop ${i + 1}`} disabled={stops.length <= 2} onClick={() => setStops((l) => l.filter((x) => x.id !== s.id))}>
                  <X />
                </IconBtn>
              </li>
            ))}
          </ul>
        </div>
        <label className="block px-1 text-sm font-bold">
          Image size
          <select value={size} onChange={(e) => setSize(Number(e.target.value))} className="mt-1 h-10 w-full rounded-full border border-line bg-surface px-3 font-bold">
            {SIZES.map((s, i) => (
              <option key={s.label} value={i}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-2">
          <Button variant="primary" onClick={async () => onDownload(await render(), fileName())}>
            <Download aria-hidden="true" /> Download PNG
          </Button>
          {onSaveToProject && (
            <Button onClick={async () => { const b = await render(); if (b) onSaveToProject(b, fileName()); }}>
              <FolderUp aria-hidden="true" /> Save to My Projects
            </Button>
          )}
        </div>
      </aside>
    </div>
  );
}

// ---------------- Contrast ----------------
function ContrastChecker({ colors }: { colors: string[] }) {
  const [fg, setFg] = useState(colors.length > 1 ? colors[colors.length - 1] : '#1c1b18');
  const [bg, setBg] = useState('#ffffff');
  const ratio = contrastRatio(fg, bg);
  const w = wcag(ratio);
  const fix = useMemo(() => (w.aaNormal ? null : fixContrast(fg, bg, 4.5)), [fg, bg, w.aaNormal]);
  const Pick = ({ label, value, onChange }: { label: string; value: string; onChange: (h: string) => void }) => (
    <div className="space-y-2">
      <span className="block px-1 text-sm font-extrabold">{label}</span>
      <div className="flex items-center gap-2">
        <label className="relative size-10 shrink-0 cursor-pointer rounded-xl shadow-card" style={{ background: value }}>
          <span className="sr-only">Pick {label.toLowerCase()}</span>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
        <HexInput value={value} onChange={onChange} label={`${label} hex`} />
      </div>
      <div className="flex flex-wrap gap-1">
        {[...colors, '#ffffff', '#000000'].map((c, i) => (
          <button key={i} type="button" aria-label={`Use ${c} for ${label.toLowerCase()}`} onClick={() => onChange(c)} className="size-7 rounded-full border border-line shadow-card" style={{ background: c }} />
        ))}
      </div>
    </div>
  );
  const Check = ({ ok, label }: { ok: boolean; label: string }) => (
    <li className={cn('rounded-xl px-3 py-2 text-sm font-bold', ok ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200' : 'bg-red-100 text-red-900 dark:bg-red-400/15 dark:text-red-200')}>
      {ok ? '✓ Pass' : '✗ Fail'} · {label}
    </li>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-label="Contrast preview" className="panel p-3 sm:p-4">
        <div className="rounded-2xl p-6 shadow-card sm:p-10" style={{ background: bg, color: fg }}>
          <p className="text-3xl font-extrabold">Large heading text</p>
          <p className="mt-3 text-base font-medium">Body text at a normal size. Is it comfortable to read on this background?</p>
          <p className="mt-2 text-sm">Small caption text.</p>
        </div>
        <p className="mt-4 text-center">
          <span className="text-5xl font-extrabold tabular-nums" data-testid="contrast-ratio">
            {ratio.toFixed(2)}
          </span>
          <span className="ml-1 text-lg font-bold text-muted">: 1</span>
        </p>
        <ul className="mt-3 grid grid-cols-2 gap-2" aria-label="WCAG results">
          <Check ok={w.aaNormal} label="AA normal text" />
          <Check ok={w.aaLarge} label="AA large text" />
          <Check ok={w.aaaNormal} label="AAA normal text" />
          <Check ok={w.aaaLarge} label="AAA large text" />
        </ul>
      </section>
      <aside aria-label="Contrast colors" className="panel space-y-4 p-4">
        <Pick label="Text" value={fg} onChange={setFg} />
        <Pick label="Background" value={bg} onChange={setBg} />
        <Button size="sm" onClick={() => (setFg(bg), setBg(fg))}>
          <ArrowLeftRight aria-hidden="true" /> Swap
        </Button>
        {fix && (
          <div className="rounded-2xl bg-surface p-3 shadow-card">
            <p className="text-sm font-bold">Closest readable text color:</p>
            <button type="button" onClick={() => setFg(fix)} className="mt-2 inline-flex h-9 items-center gap-2 rounded-full bg-surface-2 px-3 text-sm font-bold hover:bg-line">
              <span className="size-5 rounded-full border border-line" style={{ background: fix }} /> Use {fix.toUpperCase()}
            </button>
          </div>
        )}
        <p className="text-xs text-muted">WCAG asks for 4.5:1 for normal text and 3:1 for large text (AA), or 7:1 and 4.5:1 for AAA.</p>
      </aside>
    </div>
  );
}

// ---------------- From image ----------------
function FromImage({ onUse, onCopy }: { onUse: (c: string[]) => void; onCopy: (t: string) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [found, setFound] = useState<string[]>([]);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const load = async (file: File) => {
    setError('');
    if (!file.type.startsWith('image/')) return setError('Choose an image file.');
    try {
      const bmp = await createImageBitmap(file);
      const s = Math.min(1, 200 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * s));
      c.height = Math.max(1, Math.round(bmp.height * s));
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      setFound(extractPalette(ctx.getImageData(0, 0, c.width, c.height).data, 6));
      setUrl(URL.createObjectURL(file));
    } catch {
      setError('That image couldn’t be opened.');
    }
  };

  return (
    <section
      aria-label="Palette from image"
      className="panel p-4 sm:p-5"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]);
      }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => input.current?.click()}>
          <ImagePlus aria-hidden="true" /> {url ? 'Choose another image' : 'Choose an image'}
        </Button>
        <p className="text-sm text-muted">Or drop one here. It stays on your device.</p>
      </div>
      <input ref={input} type="file" accept="image/*" className="hidden" data-testid="palette-image-input" onChange={(e) => (e.target.files?.[0] && load(e.target.files[0]), (e.target.value = ''))} />
      {error && <p className="mt-3 text-sm font-bold text-red-600">{error}</p>}
      {url && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <img src={url} alt="Your image" className="max-h-80 w-full rounded-2xl object-contain shadow-card" />
          <div>
            <ul className="grid grid-cols-3 gap-2" aria-label="Colors found">
              {found.map((c) => (
                <li key={c}>
                  <button type="button" onClick={() => onCopy(c)} className="flex h-20 w-full items-end rounded-2xl p-2 text-xs font-extrabold shadow-card" style={{ background: c, color: readableOn(c) }}>
                    {c.toUpperCase()}
                  </button>
                </li>
              ))}
            </ul>
            {found.length > 0 && (
              <Button className="mt-3" onClick={() => onUse(found)}>
                <Wand2 aria-hidden="true" /> Use as palette
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
