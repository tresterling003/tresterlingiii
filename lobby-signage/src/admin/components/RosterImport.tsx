/* Slides from a roster: paste it or pick a spreadsheet file, then make one list slide or a slide per athlete. */
import { FileUp } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { parseTable } from '../../shared/design';
import { athleteLine, matchPhoto, readRoster, type Athlete } from '../../shared/roster';
import type { PlaylistItem } from '../../shared/types';
import { addSlides, listMedia } from '../api';
import { Button, Field, Modal, Segmented, Toggle, useFeedback, useLoad } from '../ui';

type Style = 'list' | 'each';

const MAX_EACH = 40;
const COLUMN_NAMES: Record<keyof Athlete, string> = { number: 'number', name: 'name', position: 'position', grade: 'class', height: 'height' };

export function RosterImport({ playlistId, onClose, onDone }: { playlistId: string; onClose: () => void; onDone: (count: number) => void }) {
  const { fail } = useFeedback();
  const media = useLoad(listMedia);
  const [text, setText] = useState('');
  const [team, setTeam] = useState('');
  const [style, setStyle] = useState<Style>('list');
  const [kicker, setKicker] = useState('');
  const [usePhotos, setUsePhotos] = useState(true);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const roster = useMemo(() => readRoster(parseTable(text)), [text]);
  const athletes = roster.athletes;
  const photos = useMemo(() => (media.data ?? []).filter((m) => m.kind === 'image'), [media.data]);
  const matched = useMemo(() => athletes.map((a) => matchPhoto(a, photos)), [athletes, photos]);
  const photoCount = matched.filter(Boolean).length;
  const tooMany = style === 'each' && athletes.length > MAX_EACH;

  const readFile = async (file: File) => {
    if (/\.(xlsx?|numbers)$/i.test(file.name)) {
      fail(new Error('Save the spreadsheet as CSV first (File → Download/Save as → CSV), or copy the rows and paste them here.'));
      return;
    }
    setText(await file.text());
  };

  const add = async () => {
    if (!athletes.length || tooMany) return;
    setBusy(true);
    try {
      const heading = team.trim();
      let slides: Partial<PlaylistItem>[];
      if (style === 'list') {
        const hasPosition = athletes.some((a) => a.position);
        const third = hasPosition ? 'Position' : 'Height';
        slides = [
          {
            kind: 'text',
            enabled: true,
            template: 'records',
            title: heading ? `${heading} Roster` : 'Roster',
            body: '',
            design: {
              kicker: kicker.trim(),
              background: 'dark',
              align: 'left',
              logo: true,
              columns: ['#', 'Name', third, 'Class'],
              rows: athletes.map((a) => [a.number, a.name, hasPosition ? a.position : a.height, a.grade]),
              scroll_speed: 'normal',
            },
          },
        ];
      } else {
        slides = athletes.map((a, i) => {
          const photo = usePhotos ? matched[i] : null;
          return {
            kind: 'text' as const,
            enabled: true,
            template: 'spotlight' as const,
            title: a.name,
            body: athleteLine(a),
            design: {
              kicker: kicker.trim() || heading || 'Meet the team',
              number: a.number,
              background: 'team',
              align: 'left',
              pattern: 'none',
              ...(photo ? { bg: photo.id } : {}),
            },
          };
        });
      }
      await addSlides(playlistId, slides);
      onDone(slides.length);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const label = style === 'list' ? 'Add the roster slide' : `Add ${athletes.length || ''} slide${athletes.length === 1 ? '' : 's'}`;

  return (
    <Modal
      title="Slides from a roster"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={busy} disabled={!athletes.length || tooMany} onClick={add}>
            {label}
          </Button>
        </>
      }
    >
      <p className="muted">
        Copy the roster from a spreadsheet or website and paste it below (one athlete per row), or pick a CSV file. The columns can be in any order:
        number, name, position, class, height.
      </p>
      <Field label="Paste the roster">
        <textarea
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'#\tName\tPosition\tClass\n3\tJordan Smith\tGuard\tSr.\n12\tAlex Johnson\tForward\tJr.'}
          spellCheck={false}
        />
      </Field>
      <div className="roster-file">
        <Button icon={<FileUp size={18} />} onClick={() => fileInput.current?.click()}>
          Pick a CSV file
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void readFile(file);
            e.target.value = '';
          }}
        />
      </div>

      {text.trim() && (
        <div className="roster-preview" aria-live="polite">
          {athletes.length ? (
            <>
              <strong>
                Found {athletes.length} athlete{athletes.length === 1 ? '' : 's'}
              </strong>
              <span className="muted"> · with {roster.found.map((k) => COLUMN_NAMES[k]).join(', ')}</span>
              <table>
                <tbody>
                  {athletes.slice(0, 6).map((a, i) => (
                    <tr key={i}>
                      <td>{a.number && `#${a.number}`}</td>
                      <td>
                        <strong>{a.name}</strong>
                      </td>
                      <td>{athleteLine(a)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {athletes.length > 6 && <span className="muted small">…and {athletes.length - 6} more</span>}
            </>
          ) : (
            <span>No names found yet. Make sure there is one athlete per row.</span>
          )}
        </div>
      )}

      <div className="row-2">
        <Field label="Team" hint="Used for the heading.">
          <input value={team} maxLength={60} onChange={(e) => setTeam(e.target.value)} placeholder="e.g. Varsity Girls Basketball" />
        </Field>
        <Field label="Small label (optional)">
          <input
            value={kicker}
            maxLength={40}
            onChange={(e) => setKicker(e.target.value)}
            placeholder={style === 'list' ? 'e.g. 2026–27 Season' : 'e.g. Meet the Raiders'}
          />
        </Field>
      </div>

      <Field label="Make">
        <Segmented<Style>
          label="What to make"
          value={style}
          onChange={setStyle}
          options={[
            { value: 'list', label: 'One roster slide' },
            { value: 'each', label: 'A slide for each athlete' },
          ]}
        />
      </Field>
      {style === 'list' ? (
        <p className="muted small">A Records Board slide with the whole team. Long rosters scroll slowly on the TV.</p>
      ) : (
        <>
          <p className="muted small">
            A Spotlight slide for every athlete: name, number, class and position.
            {tooMany ? ` That's a lot of slides: pick up to ${MAX_EACH}, or use one roster slide.` : ''}
          </p>
          <Toggle
            checked={usePhotos}
            onChange={setUsePhotos}
            label={
              <>
                Use their photos from Photos & Videos
                <small className="toggle-hint">
                  {athletes.length ? `Found photos for ${photoCount} of ${athletes.length}.` : 'Photos are matched by file name.'} Name the files with
                  the athlete's name or number, like jordan-smith.jpg or 23.jpg, and upload them first.
                </small>
              </>
            }
          />
        </>
      )}
    </Modal>
  );
}
