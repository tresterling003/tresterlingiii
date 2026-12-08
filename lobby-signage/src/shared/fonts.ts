/* The fonts you can choose for headlines and for other text (see fonts.css). */
import type { BodyFont, HeadingFont } from './types';

export interface FontChoice<T extends string> {
  id: T;
  name: string;
  note: string;
  /** CSS font-family value, with fallbacks. */
  family: string;
}

const CONDENSED_FALLBACK = "'Arial Narrow', 'Roboto Condensed', Arial, sans-serif";
const SANS_FALLBACK = "'Segoe UI', Roboto, Arial, sans-serif";

export const HEADING_FONTS: FontChoice<HeadingFont>[] = [
  { id: 'barlow-condensed', name: 'Barlow Condensed', note: 'Classic athletic (the original)', family: `'Barlow Condensed', ${CONDENSED_FALLBACK}` },
  { id: 'big-shoulders', name: 'Big Shoulders', note: 'Tall stadium lettering', family: `'Big Shoulders Display', ${CONDENSED_FALLBACK}` },
  { id: 'sofia-condensed', name: 'Sofia Sans Condensed', note: 'Sleek and modern', family: `'Sofia Sans Extra Condensed', ${CONDENSED_FALLBACK}` },
  { id: 'saira-condensed', name: 'Saira Condensed', note: 'Sharp and squared-off', family: `'Saira Condensed', ${CONDENSED_FALLBACK}` },
  { id: 'archivo-black', name: 'Archivo Black', note: 'Heavy poster type (wide)', family: `'Archivo Black', 'Arial Black', Arial, sans-serif` },
  { id: 'graduate', name: 'Graduate', note: 'Varsity block letters', family: `'Graduate', 'Rockwell', Georgia, serif` },
  { id: 'zilla-slab', name: 'Zilla Slab', note: 'Strong slab serif', family: `'Zilla Slab', 'Rockwell', Georgia, serif` },
];

export const BODY_FONTS: FontChoice<BodyFont>[] = [
  { id: 'barlow', name: 'Barlow', note: 'The original', family: `'Barlow', ${SANS_FALLBACK}` },
  { id: 'archivo', name: 'Archivo', note: 'Solid and plain', family: `'Archivo', ${SANS_FALLBACK}` },
  { id: 'sofia-sans', name: 'Sofia Sans', note: 'Friendly and modern', family: `'Sofia Sans', ${SANS_FALLBACK}` },
  { id: 'saira', name: 'Saira', note: 'Squared-off, techy', family: `'Saira', ${SANS_FALLBACK}` },
  { id: 'source-sans', name: 'Source Sans', note: 'Very easy to read', family: `'Source Sans 3', ${SANS_FALLBACK}` },
];

export function headingFont(id: unknown): FontChoice<HeadingFont> {
  return HEADING_FONTS.find((f) => f.id === id) ?? HEADING_FONTS[0];
}

export function bodyFont(id: unknown): FontChoice<BodyFont> {
  return BODY_FONTS.find((f) => f.id === id) ?? BODY_FONTS[0];
}
