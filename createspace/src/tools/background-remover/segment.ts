/**
 * Automatic subject detection, running entirely in the browser (the image is never uploaded).
 *
 * Two models, both bundled with CreateSpace (no downloads from other sites, no API keys) and
 * loaded only when used, run with ONNX Runtime Web (MIT) on WebAssembly:
 * - "best": ISNet general-use (Apache-2.0, from the DIS project), weights stored as 8-bit to cut
 *   its size from 178 MB to 46 MB. Much better at finding the main subject. Slower.
 * - "fast": U²-Net-p (Apache-2.0, from the U-2-Net project), 4.6 MB. Quick, less precise.
 */
export type Quality = 'best' | 'fast';

interface ModelSpec {
  size: number;
  mean: number[];
  std: number[];
  /** Load the model's bytes, reporting progress (0–1). */
  bytes: (progress: (p: number) => void) => Promise<Uint8Array>;
}

const decode = (b64: string): Uint8Array => {
  const bin = atob(b64.slice(b64.indexOf(',') + 1)); // tolerates a data: URL prefix
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const ISNET_PARTS = [
  () => import('virtual:model-part:src/tools/background-remover/models/isnet-general-use.q8.onnx:0:4'),
  () => import('virtual:model-part:src/tools/background-remover/models/isnet-general-use.q8.onnx:1:4'),
  () => import('virtual:model-part:src/tools/background-remover/models/isnet-general-use.q8.onnx:2:4'),
  () => import('virtual:model-part:src/tools/background-remover/models/isnet-general-use.q8.onnx:3:4'),
];

const MODELS: Record<Quality, ModelSpec> = {
  best: {
    size: 1024,
    mean: [0.5, 0.5, 0.5],
    std: [1, 1, 1],
    bytes: async (progress) => {
      const parts: Uint8Array[] = [];
      for (let i = 0; i < ISNET_PARTS.length; i++) {
        parts.push(decode((await ISNET_PARTS[i]()).default));
        progress((i + 1) / ISNET_PARTS.length);
      }
      const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of parts) all.set(p, at), (at += p.length);
      return all;
    },
  },
  fast: {
    size: 320,
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225],
    bytes: async (progress) => {
      const { default: dataUrl } = await import('./models/u2netp.onnx?inline');
      progress(1);
      return decode(dataUrl);
    },
  },
};

type Ort = typeof import('onnxruntime-web/wasm');
type Session = import('onnxruntime-web/wasm').InferenceSession;
let ortPromise: Promise<Ort> | null = null;
const sessions: Partial<Record<Quality, Promise<Session>>> = {};

function loadOrt() {
  ortPromise ??= (async () => {
    const [ort, wasmUrl] = await Promise.all([
      import('onnxruntime-web/wasm'),
      import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url').then((m) => m.default),
    ]);
    ort.env.wasm.numThreads = 1; // threads need special server headers that most hosts don't send
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = { wasm: wasmUrl };
    return ort;
  })().catch((e) => {
    ortPromise = null;
    throw e;
  });
  return ortPromise;
}

/** Load a model once. `progress` reports download progress (0–1). */
export function loadSegmenter(quality: Quality, progress: (p: number) => void = () => {}) {
  sessions[quality] ??= (async () => {
    const ort = await loadOrt();
    const bytes = await MODELS[quality].bytes(progress);
    return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  })().catch((e) => {
    delete sessions[quality];
    throw e;
  });
  return sessions[quality]!;
}

export const isLoaded = (quality: Quality) => quality in sessions;

/** Quarter turns clockwise applied to the image before analysis (the result is turned back). */
export type Turns = 0 | 1 | 3;

/** Draw `src` scaled into an S×S context, turned `turns` quarter-turns clockwise. */
function drawTurned(ctx: CanvasRenderingContext2D, src: CanvasImageSource, S: number, turns: number) {
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(src, -S / 2, -S / 2, S, S);
  ctx.restore();
}

/** Share of the map the model is unsure about (values neither clearly in nor clearly out). */
export function uncertainty(values: ArrayLike<number>, max = 255) {
  let n = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] / max;
    if (v > 0.15 && v < 0.85) n++;
  }
  return n / values.length;
}

/**
 * "Probability of subject" map (0–255) at the image's own size, plus how unsure the model was.
 * `turns` analyses the photo rotated (e.g. a sideways selfie analysed upright), then turns the
 * answer back so it lines up with the original.
 */
export async function detectSubject(source: HTMLCanvasElement, quality: Quality, turns: Turns = 0): Promise<{ prob: Uint8Array; uncertainty: number }> {
  const ort = await loadOrt();
  const session = await loadSegmenter(quality);
  const { size: S, mean, std } = MODELS[quality];
  const { width: w, height: h } = source;

  const small = document.createElement('canvas');
  small.width = S;
  small.height = S;
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  sctx.imageSmoothingQuality = 'high';
  drawTurned(sctx, source, S, turns);
  const px = sctx.getImageData(0, 0, S, S).data;

  let max = 1;
  for (let i = 0; i < px.length; i += 4) max = Math.max(max, px[i], px[i + 1], px[i + 2]);
  const input = new Float32Array(3 * S * S);
  for (let i = 0, p = 0; p < S * S; i += 4, p++) for (let c = 0; c < 3; c++) input[c * S * S + p] = (px[i + c] / max - mean[c]) / std[c];

  const result = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, S, S]) });
  const out = result[session.outputNames[0]].data as Float32Array;

  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < S * S; i++) (lo = Math.min(lo, out[i])), (hi = Math.max(hi, out[i]));
  const range = hi - lo || 1;
  const maskImg = sctx.createImageData(S, S);
  for (let p = 0; p < S * S; p++) {
    const v = Math.round(((out[p] - lo) / range) * 255);
    maskImg.data[p * 4] = maskImg.data[p * 4 + 1] = maskImg.data[p * 4 + 2] = v;
    maskImg.data[p * 4 + 3] = 255;
  }
  sctx.putImageData(maskImg, 0, 0);
  // Turn the answer back to the original orientation (still S×S), then scale up.
  const back = document.createElement('canvas');
  back.width = S;
  back.height = S;
  drawTurned(back.getContext('2d')!, small, S, (4 - turns) % 4);
  const big = document.createElement('canvas');
  big.width = w;
  big.height = h;
  const bctx = big.getContext('2d', { willReadFrequently: true })!;
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(back, 0, 0, w, h);
  const up = bctx.getImageData(0, 0, w, h).data;
  const prob = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) prob[p] = up[p * 4];
  let unsure = 0;
  for (let p = 0; p < S * S; p++) {
    const v = (out[p] - lo) / range;
    if (v > 0.15 && v < 0.85) unsure++;
  }
  return { prob, uncertainty: unsure / (S * S) };
}

/**
 * Detect the subject, checking whether the photo is sideways first when the model is unsure.
 * Measured on test photos: a sideways selfie was 3× more certain when analysed upright, while
 * upright photos were already most certain as they were, so they cost no extra time.
 */
export async function detectBestOrientation(
  source: HTMLCanvasElement,
  quality: Quality,
  onChecking: () => void = () => {},
): Promise<{ prob: Uint8Array; turns: Turns }> {
  const first = await detectSubject(source, quality, 0);
  // Only the larger model judges orientation reliably; skip when it's already confident.
  if (quality !== 'best' || first.uncertainty <= 0.03) return { prob: first.prob, turns: 0 };
  onChecking();
  let best = { ...first, turns: 0 as Turns };
  for (const turns of [1, 3] as const) {
    const r = await detectSubject(source, quality, turns);
    if (r.uncertainty < best.uncertainty) best = { ...r, turns };
  }
  // Switch only for a clear improvement.
  return best.turns !== 0 && best.uncertainty < first.uncertainty * 0.7 ? { prob: best.prob, turns: best.turns } : { prob: first.prob, turns: 0 };
}

/** Guided-filter radius for edge refinement: roughly how blurry the upscaled mask is. */
export const refineRadius = (quality: Quality, w: number, h: number) =>
  Math.min(16, Math.max(2, Math.round((Math.max(w, h) / MODELS[quality].size) * 2)));
