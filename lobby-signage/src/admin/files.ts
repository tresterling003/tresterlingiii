/*
 * Getting a picture or video ready for the TVs, in the browser, before uploading:
 *  - Pictures are resized to fit 1920x1080 (what the TV shows) and saved as JPEG, so a
 *    12 MB phone photo becomes ~300 KB. Smaller files = more fit in the free 1 GB, and
 *    Fire TV sticks don't run out of memory decoding huge photos.
 *  - Videos are checked (type, size, can it play?) and get a preview picture.
 *  - Every file gets a small thumbnail (for the library) and a tiny blurred copy that the
 *    TV stretches behind pictures that don't fill the screen.
 * Problems come back as FriendlyError with a plain-English fix.
 */
import { MAX_UPLOAD_BYTES, SUPABASE_KEY, SUPABASE_URL } from '../shared/env';
import type { MediaKind } from '../shared/types';
import { FriendlyError, sb } from './api';

export interface PreparedFile {
  kind: MediaKind;
  blob: Blob;
  mime: string;
  ext: string;
  width: number;
  height: number;
  duration: number | null;
  thumb: Blob;
  blur: string;
  warnings: string[];
}

const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'bmp'];
const VIDEO_EXT = ['mp4', 'm4v', 'mov', 'webm'];
const MAX_IMAGE_W = 1920;
const MAX_IMAGE_H = 1080;

export function extensionOf(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : '';
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(bytes >= 10_000_000 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds)) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Classify a chosen file, or explain why it can't be used. */
export function classify(file: File): MediaKind {
  const ext = extensionOf(file.name);
  const type = file.type.toLowerCase();
  if (type.startsWith('image/') || IMAGE_EXT.includes(ext)) return 'image';
  if (type.startsWith('video/') || VIDEO_EXT.includes(ext)) return 'video';
  if (ext === 'pdf' || type === 'application/pdf') {
    throw new FriendlyError(
      "PDF files can't be shown on the TVs.",
      'Save it as a picture instead. In Canva: Share → Download → PNG or JPG. From a PDF viewer: export or screenshot the page.',
    );
  }
  if (['ppt', 'pptx', 'key', 'odp'].includes(ext)) {
    throw new FriendlyError(
      "Slideshow files (PowerPoint/Keynote) can't be shown directly.",
      'In PowerPoint: File → Export → choose "MP4" (1080p) for a video, or save each slide as a JPEG picture.',
    );
  }
  if (['doc', 'docx', 'pages', 'txt'].includes(ext)) {
    throw new FriendlyError("Documents can't be shown on the TVs.", 'Make a picture of it instead (for example, design it in Canva and download as PNG).');
  }
  if (['avi', 'wmv', 'mkv', 'flv', 'mpg', 'mpeg', '3gp'].includes(ext)) {
    throw new FriendlyError(
      `This video type (.${ext.toUpperCase()}) won't play on the TVs.`,
      'Convert it to MP4: in Canva choose Download → MP4 → 1080p, or use the free HandBrake app (preset "Fast 1080p30").',
    );
  }
  throw new FriendlyError("This kind of file can't be shown on the TVs.", 'Use a picture (JPG or PNG) or a video (MP4).');
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('decode failed'));
    img.src = src;
  });
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [c, ctx];
}

function toBlob(c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('could not save the picture'))), type, quality),
  );
}

type Drawable = HTMLImageElement | HTMLVideoElement;

function sizeOf(source: Drawable): [number, number] {
  return source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : [source.naturalWidth, source.naturalHeight];
}

/** Halve repeatedly for smooth downscaling (single big jumps look jagged in some browsers). */
function drawScaled(source: Drawable, width: number, height: number): HTMLCanvasElement {
  let [sw, sh] = sizeOf(source);
  let current: CanvasImageSource = source;
  while (sw / 2 > width && sh / 2 > height) {
    const [step, ctx] = canvas(sw / 2, sh / 2);
    ctx.drawImage(current, 0, 0, step.width, step.height);
    current = step;
    sw = step.width;
    sh = step.height;
  }
  const [out, ctx] = canvas(width, height);
  ctx.drawImage(current, 0, 0, out.width, out.height);
  return out;
}

function fitWithin(w: number, h: number, maxW: number, maxH: number): [number, number] {
  const scale = Math.min(1, maxW / w, maxH / h);
  return [Math.round(w * scale), Math.round(h * scale)];
}

async function thumbAndBlur(source: Drawable): Promise<{ thumb: Blob; blur: string }> {
  const [w, h] = sizeOf(source);
  const [tw, th] = fitWithin(w, h, 480, 480);
  const thumb = await toBlob(drawScaled(source, tw, th), 'image/jpeg', 0.78);
  // Tiny copy, scaled back up: a soft blur without any heavy work on the TV.
  const [bw, bh] = fitWithin(w, h, 24, 24);
  const tiny = drawScaled(source, bw, bh);
  const [big, ctx] = canvas(bw * 5, bh * 5);
  ctx.drawImage(tiny, 0, 0, big.width, big.height);
  const blur = big.toDataURL('image/jpeg', 0.7);
  return { thumb, blur };
}

function hasTransparency(c: HTMLCanvasElement): boolean {
  const [small, ctx] = canvas(Math.min(c.width, 200), Math.min(c.height, 200));
  ctx.drawImage(c, 0, 0, small.width, small.height);
  const pixels = ctx.getImageData(0, 0, small.width, small.height).data;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 250) return true;
  return false;
}

export async function prepareImage(file: File, opts: { maxW?: number; maxH?: number; keepTransparency?: boolean } = {}): Promise<PreparedFile> {
  const url = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await loadImage(url);
  } catch {
    URL.revokeObjectURL(url);
    const ext = extensionOf(file.name);
    if (ext === 'heic' || ext === 'heif' || /heic|heif/i.test(file.type)) {
      throw new FriendlyError(
        "This is an iPhone HEIC photo, which this browser can't open.",
        'Upload it from the iPhone itself (it converts automatically), or on the iPhone go to Settings → Camera → Formats → "Most Compatible".',
      );
    }
    throw new FriendlyError("This picture couldn't be opened.", 'It may be damaged. Try saving it again as JPG or PNG.');
  }
  try {
    const warnings: string[] = [];
    const ext = extensionOf(file.name);
    const isGif = file.type === 'image/gif' || ext === 'gif';
    const { thumb, blur } = await thumbAndBlur(img);

    if (isGif) {
      // Keep GIFs as they are so animations still move.
      if (file.size > 15_000_000) {
        throw new FriendlyError(
          `This GIF is ${formatBytes(file.size)}, too big for the TVs.`,
          'Animated GIFs this large are slow on Fire TV sticks. Save the animation as an MP4 video instead (Canva: Download → MP4).',
        );
      }
      if (file.size > 5_000_000) warnings.push('Big animated GIFs can stutter on TV sticks. A short MP4 video looks smoother.');
      return { kind: 'image', blob: file, mime: 'image/gif', ext: 'gif', width: img.naturalWidth, height: img.naturalHeight, duration: null, thumb, blur, warnings };
    }

    const [w, h] = fitWithin(img.naturalWidth, img.naturalHeight, opts.maxW ?? MAX_IMAGE_W, opts.maxH ?? MAX_IMAGE_H);
    if (img.naturalWidth < 800 && img.naturalHeight < 600) {
      warnings.push('This picture is small, so it may look blurry on a big TV. A larger version (1920×1080) looks best.');
    }
    const out = drawScaled(img, w, h);
    const keepAlpha = (opts.keepTransparency || /png|webp/i.test(file.type)) && hasTransparency(out);
    const blob = keepAlpha ? await toBlob(out, 'image/png') : await toBlob(out, 'image/jpeg', 0.86);
    return {
      kind: 'image',
      blob,
      mime: keepAlpha ? 'image/png' : 'image/jpeg',
      ext: keepAlpha ? 'png' : 'jpg',
      width: w,
      height: h,
      duration: null,
      thumb,
      blur,
      warnings,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function once(target: EventTarget, ok: string, fail: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error('timeout')), timeoutMs);
    const onOk = () => done();
    const onFail = () => done(new Error('error'));
    function done(error?: Error) {
      clearTimeout(timer);
      target.removeEventListener(ok, onOk);
      target.removeEventListener(fail, onFail);
      if (error) reject(error);
      else resolve();
    }
    target.addEventListener(ok, onOk);
    target.addEventListener(fail, onFail);
  });
}

export async function prepareVideo(file: File): Promise<PreparedFile> {
  const ext = extensionOf(file.name) || 'mp4';
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new FriendlyError(
      `This video is ${formatBytes(file.size)}. The limit is 50 MB per file.`,
      'Make it smaller: in Canva choose Download → MP4 → 1080p; on a phone, trim it shorter first; or use the free HandBrake app (preset "Fast 1080p30"). About 1 minute of 1080p video fits in 50 MB.',
    );
  }
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    video.src = url;
    try {
      await once(video, 'loadeddata', 'error', 20_000);
    } catch {
      throw new FriendlyError(
        "This video won't play, so the TVs can't show it.",
        'Save it as an MP4 (H.264) video. In Canva: Download → MP4. On a computer, the free HandBrake app can convert it (preset "Fast 1080p30").',
      );
    }
    if (!video.videoWidth || !video.videoHeight) {
      throw new FriendlyError('This file has no picture (it may be audio only).', 'Choose a video file with picture, saved as MP4.');
    }
    const duration = Number.isFinite(video.duration) ? video.duration : null;
    try {
      video.currentTime = Math.min(1, (duration ?? 2) / 2);
      await once(video, 'seeked', 'error', 8_000);
    } catch {
      /* use the first frame */
    }
    const { thumb, blur } = await thumbAndBlur(video);

    const warnings: string[] = [];
    if (ext === 'mov' || file.type === 'video/quicktime') {
      warnings.push('iPhone videos (.MOV) usually play fine. If this one stays off the TV, save it as MP4 and upload again.');
    }
    if (video.videoWidth > 1920 || video.videoHeight > 1920) {
      warnings.push('This is a 4K video. Older Fire TV sticks only play up to 1080p. If it doesn\'t show, export it at 1080p.');
    }
    if (duration && duration > 180) warnings.push(`This video is ${formatDuration(duration)} long. Short clips (under a minute) work best in a lobby.`);
    const allowed = ['video/mp4', 'video/webm', 'video/quicktime'];
    const mime = allowed.includes(file.type) ? file.type : ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4';
    return {
      kind: 'video',
      blob: file,
      mime,
      ext: ext === 'm4v' ? 'mp4' : ext,
      width: video.videoWidth,
      height: video.videoHeight,
      duration,
      thumb,
      blur,
      warnings,
    };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function prepareFile(file: File): Promise<PreparedFile> {
  const kind = classify(file);
  const prepared = kind === 'image' ? await prepareImage(file) : await prepareVideo(file);
  if (prepared.blob.size > MAX_UPLOAD_BYTES) {
    throw new FriendlyError(`This file is ${formatBytes(prepared.blob.size)}. The limit is 50 MB per file.`, 'Make it smaller and try again.');
  }
  return prepared;
}

/**
 * Upload with a progress bar. (The Supabase library doesn't report progress, so this
 * talks to the Storage API directly with the signed-in user's token.)
 */
export async function uploadWithProgress(
  path: string,
  blob: Blob,
  contentType: string,
  onProgress: (fraction: number) => void,
): Promise<void> {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new FriendlyError('Your sign-in has expired.', 'Please sign out and sign in again.');
  const target = `${SUPABASE_URL}/storage/v1/object/media/${path.split('/').map(encodeURIComponent).join('/')}`;

  const attempt = () =>
    new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', target);
      xhr.setRequestHeader('authorization', `Bearer ${token}`);
      xhr.setRequestHeader('apikey', SUPABASE_KEY);
      xhr.setRequestHeader('x-upsert', 'true');
      xhr.setRequestHeader('cache-control', 'max-age=31536000');
      xhr.setRequestHeader('content-type', contentType);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(event.loaded / event.total);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(1);
          resolve();
          return;
        }
        let message = xhr.responseText;
        try {
          message = JSON.parse(xhr.responseText).message ?? message;
        } catch {
          /* plain text */
        }
        if (xhr.status === 413 || /maximum allowed size|too large/i.test(message)) {
          reject(new FriendlyError('This file is bigger than the 50 MB limit.', 'Make it smaller and try again.'));
        } else if (/mime type|not supported/i.test(message)) {
          reject(new FriendlyError("This file type isn't allowed.", 'Use JPG, PNG or MP4.'));
        } else if (xhr.status === 401 || xhr.status === 403) {
          reject(new FriendlyError("This account isn't allowed to upload.", 'Sign out and in again, or ask the owner to add your email.'));
        } else {
          reject(new FriendlyError('The upload failed.', message || `Error ${xhr.status}`));
        }
      };
      xhr.onerror = () => reject(new FriendlyError('The upload was interrupted.', 'Check the Wi-Fi and try again.'));
      xhr.send(blob);
    });

  try {
    await attempt();
  } catch (error) {
    // One automatic retry for a dropped connection.
    if (error instanceof FriendlyError && error.message.startsWith('The upload was interrupted')) {
      await new Promise((r) => setTimeout(r, 1500));
      await attempt();
    } else {
      throw error;
    }
  }
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
