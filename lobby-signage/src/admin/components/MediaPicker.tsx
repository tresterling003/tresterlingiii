/* Pick pictures/videos that are already uploaded, to add them as slides. */
import { Check, Library, Video } from 'lucide-react';
import { useState } from 'react';
import { publicFileUrl } from '../../shared/env';
import { listMedia } from '../api';
import { formatDuration } from '../files';
import { Button, Empty, ErrorNote, Loading, Modal, useLoad } from '../ui';

export function MediaPicker({ onPick, onClose }: { onPick: (ids: string[]) => Promise<void>; onClose: () => void }) {
  const media = useLoad(listMedia);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <Modal
      title="Add from Photos & Videos"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            big
            disabled={selected.length === 0}
            busy={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onPick(selected);
              } finally {
                setBusy(false);
              }
            }}
          >
            {selected.length ? `Add ${selected.length} slide${selected.length === 1 ? '' : 's'}` : 'Choose some'}
          </Button>
        </>
      }
    >
      {media.error ? (
        <ErrorNote error={media.error} onRetry={media.reload} />
      ) : !media.data ? (
        <Loading />
      ) : media.data.length === 0 ? (
        <Empty icon={<Library size={36} />} title="Nothing uploaded yet">
          <p>Use “Add photos & videos” first.</p>
        </Empty>
      ) : (
        <div className="media-grid picker">
          {media.data.map((m) => {
            const on = selected.includes(m.id);
            return (
              <button type="button" key={m.id} className={`media-tile${on ? ' selected' : ''}`} onClick={() => toggle(m.id)} aria-pressed={on}>
                <div className="media-thumb">
                  {m.thumb_path ? <img src={publicFileUrl(m.thumb_path)} alt="" loading="lazy" /> : null}
                  {m.kind === 'video' && (
                    <span className="media-badge">
                      <Video size={14} /> {formatDuration(m.duration_seconds)}
                    </span>
                  )}
                  {on && (
                    <span className="media-check">
                      <Check size={20} />
                    </span>
                  )}
                </div>
                <span className="media-name">{m.file_name}</span>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
