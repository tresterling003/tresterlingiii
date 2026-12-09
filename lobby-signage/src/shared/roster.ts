/*
 * Slides from a roster: reads a pasted or uploaded roster (any column order, with or
 * without a heading row) and matches athletes to uploaded photos by name or number.
 */

export interface Athlete {
  number: string;
  name: string;
  position: string;
  grade: string;
  height: string;
}

type Key = keyof Athlete | 'first' | 'last';

const HEADINGS: [Key, RegExp][] = [
  ['number', /^(#|no\.?|nbr|num(ber)?|jersey( ?(no\.?|#|number))?|uniform( ?(no\.?|#|number))?)$/],
  ['first', /^first( ?name)?$/],
  ['last', /^(last( ?name)?|surname)$/],
  ['name', /^((full |player |athlete )?name|player|athlete|student)$/],
  ['position', /^(pos\.?|position(s)?|event(s)?)$/],
  ['grade', /^(gr\.?|grade|class|cl\.?|yr\.?|year)$/],
  ['height', /^(ht\.?|height)$/],
];

const NUMBER = /^#?\d{1,3}$/;
const GRADE = /^(9|10|11|12|fr|so|jr|sr|freshman|sophomore|junior|senior)\.?$/i;
const HEIGHT = /^\d\s?['’-]\s?\d{1,2}\s?("|”|'')?$/;

const GRADE_NAMES: Record<string, string> = { '9': 'Fr.', '10': 'So.', '11': 'Jr.', '12': 'Sr.' };

/** "12" -> "Sr.", "jr" -> "Jr.", anything else stays as typed. */
export function gradeLabel(raw: string): string {
  const v = raw.trim();
  if (GRADE_NAMES[v]) return GRADE_NAMES[v];
  const short = /^(fr|so|jr|sr)\.?$/i.exec(v);
  if (short) return `${short[1][0].toUpperCase()}${short[1][1].toLowerCase()}.`;
  return v;
}

function headingKey(cell: string): Key | null {
  const v = cell.trim().toLowerCase().replace(/\s+/g, ' ');
  for (const [key, re] of HEADINGS) if (re.test(v)) return key;
  return null;
}

function share(values: string[], test: (v: string) => boolean): number {
  const filled = values.filter((v) => v.trim());
  return filled.length ? filled.filter((v) => test(v.trim())).length / filled.length : 0;
}

/** Guess the columns when there is no heading row. */
function guessColumns(rows: string[][]): Partial<Record<Key, number>> {
  const width = Math.max(...rows.map((r) => r.length));
  const cols = Array.from({ length: width }, (_, c) => rows.map((r) => r[c] ?? ''));
  const map: Partial<Record<Key, number>> = {};
  const taken = new Set<number>();
  const pick = (key: Key, test: (v: string) => boolean, min = 0.8) => {
    let best = -1;
    let bestShare = min;
    cols.forEach((values, c) => {
      if (taken.has(c)) return;
      const s = share(values, test);
      if (s >= bestShare) {
        best = c;
        bestShare = s;
      }
    });
    if (best >= 0) {
      map[key] = best;
      taken.add(best);
    }
  };
  pick('number', (v) => NUMBER.test(v));
  pick('grade', (v) => GRADE.test(v));
  pick('height', (v) => HEIGHT.test(v));
  // The name: the column with the most two-word, letters-only entries.
  pick('name', (v) => /^[\p{L}.'’-]+(\s+[\p{L}.'’-]+)+$/u.test(v), 0.5);
  if (map.name === undefined) pick('name', (v) => /\p{L}/u.test(v), 0.5);
  // Whatever short text column is left is most likely the position.
  pick('position', (v) => /\p{L}/u.test(v) && v.length <= 24, 0.5);
  return map;
}

/** Turns spreadsheet rows into athletes. Rows without a name are skipped. */
export function readRoster(table: string[][]): { athletes: Athlete[]; hadHeadings: boolean; found: (keyof Athlete)[] } {
  const rows = table.filter((r) => r.some((c) => c.trim()));
  if (!rows.length) return { athletes: [], hadHeadings: false, found: [] };

  const fromHeadings: Partial<Record<Key, number>> = {};
  rows[0].forEach((cell, c) => {
    const key = headingKey(cell);
    if (key && fromHeadings[key] === undefined) fromHeadings[key] = c;
  });
  const hadHeadings = Object.keys(fromHeadings).length >= 2 || fromHeadings.name !== undefined || fromHeadings.first !== undefined;
  const body = hadHeadings ? rows.slice(1) : rows;
  const map = hadHeadings ? fromHeadings : guessColumns(rows);

  const cell = (r: string[], key: Key) => (map[key] === undefined ? '' : (r[map[key]!] ?? '').trim());
  const athletes: Athlete[] = [];
  for (const r of body) {
    let name = cell(r, 'name');
    if (!name) name = [cell(r, 'first'), cell(r, 'last')].filter(Boolean).join(' ');
    // "Smith, Jordan" -> "Jordan Smith"
    const comma = /^([^,]+),\s*([^,]+)$/.exec(name);
    if (comma) name = `${comma[2]} ${comma[1]}`;
    name = name.replace(/\s+/g, ' ').slice(0, 60);
    if (!name) continue;
    athletes.push({
      number: cell(r, 'number').replace(/^#/, '').slice(0, 4),
      name,
      position: cell(r, 'position').slice(0, 40),
      grade: gradeLabel(cell(r, 'grade')).slice(0, 20),
      height: cell(r, 'height').slice(0, 12),
    });
  }
  const found = (['number', 'name', 'position', 'grade', 'height'] as const).filter((k) => athletes.some((a) => a[k]));
  return { athletes, hadHeadings, found };
}

/** "Sr. · Point Guard · 6'2\"" for a Spotlight slide. */
export function athleteLine(a: Athlete): string {
  return [a.grade, a.position, a.height].filter(Boolean).join(' · ');
}

const CAMERA = /^(img|dsc|dscn|dscf|pxl|mvimg|photo|image|screenshot|screen|scan)$/;

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\.[a-z0-9]{2,5}$/, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** The uploaded photo for this athlete: by full name first, then by jersey number. */
export function matchPhoto<T extends { id: string; file_name: string }>(athlete: Athlete, photos: T[]): T | null {
  const nameWords = words(athlete.name).filter((w) => w.length > 1);
  if (nameWords.length) {
    const byName = photos.find((p) => {
      const fw = words(p.file_name);
      return nameWords.every((w) => fw.includes(w));
    });
    if (byName) return byName;
  }
  if (athlete.number) {
    const n = String(Number(athlete.number));
    const byNumber = photos.find((p) => {
      const fw = words(p.file_name);
      // Camera names like IMG_0012 or DSC_12 are not jersey numbers.
      if (fw.some((w) => CAMERA.test(w))) return false;
      const numbers = fw.filter((w) => /^\d+$/.test(w));
      return numbers.length === 1 && numbers[0].length <= 3 && String(Number(numbers[0])) === n;
    });
    if (byNumber) return byNumber;
  }
  return null;
}
