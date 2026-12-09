/*
 * Editors for the two templates that hold more than a headline: Scrolling Text (a block of
 * words that scrolls) and Records Board (a table of rows). Both are saved in the slide's design.
 */
import { ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { COLUMN_COUNT, MAX_CELL, MAX_ROWS, MAX_SCROLL_TEXT, parseTable, readDesign, SCROLL_SPEEDS } from '../../shared/design';
import type { SlideDesign } from '../../shared/types';
import { Button, Field, FieldGroup, IconButton, Segmented, Toggle } from '../ui';

type SetDesign = (patch: Partial<SlideDesign>) => void;

export function ScrollTextFields({ design, setDesign }: { design: SlideDesign; setDesign: SetDesign }) {
  const d = readDesign(design, 'scroll');
  const value = design.scroll_text ?? '';
  return (
    <>
      <Field
        label="The words that scroll"
        hint={
          d.scrollDir === 'up'
            ? `One line each. End a line with “:” to make it a heading, and leave a line empty for a gap. ${value.length}/${MAX_SCROLL_TEXT}`
            : `Lines are joined with “·” and run across the screen. ${value.length}/${MAX_SCROLL_TEXT}`
        }
      >
        <textarea
          rows={9}
          value={value}
          maxLength={MAX_SCROLL_TEXT}
          placeholder={'Academic All-District:\nJordan Smith\nAlex Johnson\n\nState Qualifiers:\nChris Lee'}
          onChange={(e) => setDesign({ scroll_text: e.target.value })}
        />
      </Field>
      <FieldGroup label="Which way">
        <Segmented
          label="Which way"
          value={d.scrollDir}
          onChange={(scroll_dir) => setDesign({ scroll_dir })}
          options={[
            { value: 'up', label: 'Up, like movie credits' },
            { value: 'across', label: 'Across, like a news crawl' },
          ]}
        />
      </FieldGroup>
      <FieldGroup label="Speed" hint="The words keep scrolling for as long as the slide is on. Give a long list more seconds.">
        <Segmented
          label="Speed"
          value={d.scrollSpeed}
          onChange={(scroll_speed) => setDesign({ scroll_speed })}
          options={SCROLL_SPEEDS.map((s) => ({ value: s.id, label: s.name }))}
        />
      </FieldGroup>
    </>
  );
}

const EMPTY_ROW = () => Array.from({ length: COLUMN_COUNT }, () => '');

export function RecordsFields({ design, setDesign }: { design: SlideDesign; setDesign: SetDesign }) {
  const d = readDesign(design, 'records');
  // Editing keeps empty rows (so a new row can be typed into); the TV skips them.
  const rows: string[][] = Array.isArray(design.rows) ? design.rows.map((r) => (Array.isArray(r) ? r.slice(0, COLUMN_COUNT) : EMPTY_ROW())) : [];
  const columns = d.columns;
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState('');
  const [firstIsHeadings, setFirstIsHeadings] = useState(true);

  const setRows = (next: string[][]) => setDesign({ rows: next });
  const setCell = (r: number, c: number, value: string) =>
    setRows(rows.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? value : cell)) : row)));
  const setColumn = (c: number, value: string) => setDesign({ columns: columns.map((col, i) => (i === c ? value : col)) });

  const usePaste = () => {
    const table = parseTable(paste).map((r) => {
      const row = r.slice(0, COLUMN_COUNT).map((cell) => cell.slice(0, MAX_CELL));
      while (row.length < COLUMN_COUNT) row.push('');
      return row;
    });
    if (!table.length) return;
    const patch: Partial<SlideDesign> = {};
    let body = table;
    if (firstIsHeadings && table.length > 1) {
      patch.columns = table[0].map((cell) => cell.slice(0, 24));
      body = table.slice(1);
    }
    patch.rows = body.slice(0, MAX_ROWS);
    setDesign(patch);
    setPaste('');
    setPasting(false);
  };

  return (
    <>
      <FieldGroup label="Column headings" hint="Leave one empty to drop that column. For a roster, try # · Name · Position · Class.">
        <div className="records-cols">
          {columns.map((col, c) => (
            <input key={c} value={col} maxLength={24} aria-label={`Column ${c + 1} heading`} onChange={(e) => setColumn(c, e.target.value)} />
          ))}
        </div>
      </FieldGroup>

      <div className="records-rows" role="group" aria-label="Rows">
        {rows.map((row, r) => (
          <div className="records-row" key={r}>
            {row.map((cell, c) => (
              <input
                key={c}
                value={cell}
                maxLength={MAX_CELL}
                aria-label={`Row ${r + 1}, ${columns[c] || `column ${c + 1}`}`}
                placeholder={columns[c]}
                onChange={(e) => setCell(r, c, e.target.value)}
              />
            ))}
            <IconButton label={`Remove row ${r + 1}`} className="danger-text" onClick={() => setRows(rows.filter((_, i) => i !== r))}>
              <Trash2 size={17} />
            </IconButton>
          </div>
        ))}
        {rows.length === 0 && <p className="muted small">No rows yet. Add them one by one, or paste a whole list from a spreadsheet.</p>}
      </div>
      <div className="records-actions">
        <Button icon={<Plus size={18} />} onClick={() => setRows([...rows, EMPTY_ROW()])} disabled={rows.length >= MAX_ROWS}>
          Add a row
        </Button>
        <Button variant="ghost" icon={<ClipboardPaste size={18} />} onClick={() => setPasting((v) => !v)} aria-expanded={pasting}>
          Paste from a spreadsheet
        </Button>
      </div>
      {pasting && (
        <div className="records-paste">
          <Field
            label="Copy the cells in Excel or Google Sheets, then paste them here"
            hint={`Up to ${COLUMN_COUNT} columns and ${MAX_ROWS} rows. This replaces the rows above.`}
          >
            <textarea
              rows={6}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={'Event\tRecord\tName\tYear\n100m\t10.41\tJ. Smith\t2019'}
            />
          </Field>
          <Toggle checked={firstIsHeadings} onChange={setFirstIsHeadings} label="The first row is the column headings" />
          <Button variant="primary" onClick={usePaste} disabled={!paste.trim()}>
            Use these rows
          </Button>
        </div>
      )}
      <FieldGroup label="Scroll speed" hint="A long list scrolls down by itself, then back up.">
        <Segmented
          label="Scroll speed"
          value={d.scrollSpeed}
          onChange={(scroll_speed) => setDesign({ scroll_speed })}
          options={SCROLL_SPEEDS.map((s) => ({ value: s.id, label: s.name }))}
        />
      </FieldGroup>
    </>
  );
}
