import { templateInfo, textSlideName } from '../../shared/design';
import { publicFileUrl } from '../../shared/env';
import { isActiveOn } from '../../shared/schedule';
import { formatMonthDay } from '../../shared/time';
import type { SlideWithMedia } from '../api';
import { formatDuration } from '../files';

export function slideTitle(slide: SlideWithMedia): string {
  if (slide.kind === 'schedule') return slide.title || "This week's schedule";
  if (slide.kind === 'text') return textSlideName(slide);
  return slide.media?.file_name.replace(/\.[a-z0-9]+$/i, '') || 'Picture';
}

/** Seconds the slide stays up (videos: their length). */
export function slideSeconds(slide: SlideWithMedia, defaultImageSeconds: number): number {
  if (slide.kind === 'media' && slide.media?.kind === 'video') return Math.round(slide.media.duration_seconds ?? 30);
  if (slide.duration_seconds) return slide.duration_seconds;
  if (slide.kind === 'schedule') return 15;
  if (slide.kind === 'text') return 10;
  return defaultImageSeconds || 10;
}

export function slideKindLabel(slide: SlideWithMedia, defaultImageSeconds: number): string {
  if (slide.kind === 'media' && slide.media?.kind === 'video') {
    return `Video · ${formatDuration(slide.media.duration_seconds) || 'plays'} to the end`;
  }
  const kind = slide.kind === 'schedule' ? 'Schedule' : slide.kind === 'text' ? `Text · ${templateInfo(slide.template).name}` : 'Picture';
  return `${kind} · ${slideSeconds(slide, defaultImageSeconds)} sec`;
}

export function thumbUrl(slide: SlideWithMedia): string | null {
  return slide.media?.thumb_path ? publicFileUrl(slide.media.thumb_path) : null;
}

export type DateState = { tone: 'none' | 'waiting' | 'active' | 'ended'; label: string };

export function dateState(item: { start_date: string | null; end_date: string | null }, today: string): DateState {
  const { start_date: start, end_date: end } = item;
  if (!start && !end) return { tone: 'none', label: '' };
  if (end && end < today) return { tone: 'ended', label: `Ended ${formatMonthDay(end)}` };
  if (start && start > today) return { tone: 'waiting', label: `Starts ${formatMonthDay(start)}` };
  if (isActiveOn(item, today) && end) return { tone: 'active', label: `Until ${formatMonthDay(end)}` };
  return { tone: 'active', label: start ? `Since ${formatMonthDay(start)}` : '' };
}

export function formatLoop(seconds: number): string {
  if (seconds < 60) return `${seconds} sec`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m} min ${s} sec` : `${m} min`;
}
