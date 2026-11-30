/**
 * Release notes shown in "What's New" (dashboard and /whats-new).
 * Newest first. Keep in step with CHANGELOG.md.
 */
export interface Update {
  version: string;
  title: string;
  date: string; // ISO date, YYYY-MM-DD
  highlights: string[];
}

export const APP_VERSION = '0.7.0';

export const UPDATES: Update[] = [
  {
    version: '0.7.0',
    title: 'Your snapshot',
    date: '2026-11-30',
    highlights: [
      'Home is now a snapshot of everything you’ve filled in. Tap any card to open it',
      'Settings tab with Contact, What’s New and About',
      'Contact: suggest a tool, send feedback or report a problem',
    ],
  },
  {
    version: '0.6.0',
    title: 'Color Studio',
    date: '2026-11-29',
    highlights: [
      'Color Studio: palettes from color harmonies, with locks and tints & shades',
      'Gradient Maker with CSS and PNG export at social-media sizes',
      'Contrast checker (WCAG) with one-click readable fixes',
      'Pull a palette from any image; save palettes to your account',
    ],
  },
  {
    version: '0.5.0',
    title: 'Content Calendar',
    date: '2026-11-28',
    highlights: [
      'Content Calendar: plan posts, videos, deadlines, shoots and meetings',
      'Month and list views, statuses, platforms, drag to reschedule',
      'New “Coming up” on Home shows what’s due and overdue',
      'Business payment and contract dates appear on the calendar',
    ],
  },
  {
    version: '0.4.2',
    title: 'Background Remover handles sideways photos',
    date: '2026-11-28',
    highlights: [
      'Sideways photos are detected and analyzed upright automatically',
      'New Rotate left/right buttons turn the picture itself',
      'Gaps like inside a bracelet are no longer filled in by mistake',
    ],
  },
  {
    version: '0.4.1',
    title: 'Sharper Background Remover',
    date: '2026-11-28',
    highlights: [
      'New “Best” detector that’s much better at finding the main subject',
      'Focus on the main subject: stray bits removed, small gaps filled',
      'Edges now follow the real outline of hair, clothes and hands',
      'Choose Best or Fast before you start',
    ],
  },
  {
    version: '0.4.0',
    title: 'Background Remover',
    date: '2026-11-25',
    highlights: [
      'Background Remover: automatic subject detection, right in your browser',
      'Erase and restore brushes, color picker removal, undo and compare',
      'Transparent, white, black or any color background; download as PNG',
      'Save cut-outs straight into My Projects',
    ],
  },
  {
    version: '0.3.0',
    title: 'Business Dashboard',
    date: '2026-11-25',
    highlights: [
      'Business Dashboard: track income, expenses, contracts and clients',
      'See what you’ve earned, what’s owed and what’s overdue at a glance',
      'Attach contract files and export income or expenses as CSV',
      'Favorites now sit at the top of Home (no separate tab)',
    ],
  },
  {
    version: '0.2.0',
    title: 'Cloud Projects & Suggestions',
    date: '2026-11-25',
    highlights: [
      'My Projects: cloud folders for your files, saved to your account',
      'Start projects from templates like Animation, Brand Identity and Film',
      'Upload, download and keep up to 10 versions of each file',
      'Suggest a Tool: send ideas for new tools',
    ],
  },
  {
    version: '0.1.0',
    title: 'Foundation',
    date: '2026-11-24',
    highlights: [
      'The CreateSpace dashboard, navigation and brand',
      'Search and category filters for all 14 planned tools',
      'Bookmark tools to Favorites. They’re saved in this browser',
      'Light and dark mode',
    ],
  },
];

export const formatDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
