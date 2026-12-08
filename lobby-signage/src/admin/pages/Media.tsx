import { ImagePlus, Library, Plus, Trash2, Video } from 'lucide-react';
import { useMemo, useState } from 'react';
import { publicFileUrl } from '../../shared/env';
import type { Media } from '../../shared/types';
import { addSlides, deleteMedia, listMedia, mediaUsage } from '../api';
import { useApp } from '../App';
import { SizeGuide } from '../components/SizeGuide';
import { formatBytes, formatDuration } from '../files';
import { layoutsInUse, shapeAdvice } from '../sizes';
import { Button, Empty, ErrorNote, Loading, Modal, Segmented, useFeedback, useLoad } from '../ui';

/** Supabase free plan: 1 GB of file storage. */
const STORAGE_LIMIT = 1_000_000_000;

export function MediaPage() {
  const { openUploader } = useApp();
  const media = useLoad(async () => {
    const [items, usage] = await Promise.all([listMedia(), mediaUsage()]);
    return { items, usage };
  });
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'unused'>('all');
  const [open, setOpen] = useState<Media | null>(null);

  const items = media.data?.items ?? [];
  const usage = media.data?.usage ?? {};
  const used = items.reduce((sum, m) => sum + m.size_bytes, 0);
  const shown = useMemo(
    () =>
      items.filter((m) =>
        filter === 'all' ? true : filter === 'unused' ? !usage[m.id] : m.kind === filter,
      ),
    [items, usage, filter],
  );

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Photos & Videos</h1>
          <p className="intro">Everything you've uploaded. Tap one to see it, add it to a slideshow, or delete it.</p>
        </div>
        <div className="page-actions">
          <Button variant="primary" big icon={<ImagePlus size={22} />} onClick={() => openUploader({ onDone: () => void media.reload() })}>
            Add photos & videos
          </Button>
        </div>
      </header>

      {media.data && <StorageMeter used={used} />}

      <details className="help-details size-details" open>
        <summary>Best picture sizes, so nothing gets squished or cut off</summary>
        <SizeGuide />
      </details>

      <Segmented
        label="Show"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: `All (${items.length})` },
          { value: 'image', label: 'Pictures' },
          { value: 'video', label: 'Videos' },
          { value: 'unused', label: 'Not in a slideshow' },
        ]}
      />

      {media.error ? (
        <ErrorNote error={media.error} onRetry={media.reload} />
      ) : !media.data ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty icon={<Library size={36} />} title={items.length ? 'Nothing here' : 'Nothing uploaded yet'}>
          {!items.length && <p>Tap “Add photos & videos” to upload from this phone or computer.</p>}
        </Empty>
      ) : (
        <div className="media-grid">
          {shown.map((m) => (
            <button type="button" key={m.id} className="media-tile" onClick={() => setOpen(m)}>
              <div className="media-thumb">
                {m.thumb_path ? <img src={publicFileUrl(m.thumb_path)} alt="" loading="lazy" /> : null}
                {m.kind === 'video' && (
                  <span className="media-badge">
                    <Video size={14} /> {formatDuration(m.duration_seconds)}
                  </span>
                )}
              </div>
              <span className="media-name">{m.file_name}</span>
              <span className="muted small">
                {formatBytes(m.size_bytes)} · {usage[m.id] ? `in ${usage[m.id]} slide${usage[m.id] === 1 ? '' : 's'}` : 'not used'}
              </span>
            </button>
          ))}
        </div>
      )}

      {open && (
        <MediaDetails
          media={open}
          usedIn={usage[open.id] ?? 0}
          onClose={() => setOpen(null)}
          onChanged={() => {
            setOpen(null);
            void media.reload();
          }}
        />
      )}
    </div>
  );
}

function StorageMeter({ used }: { used: number }) {
  const fraction = Math.min(1, used / STORAGE_LIMIT);
  const left = Math.max(0, STORAGE_LIMIT - used);
  // ~5 Mbps 1080p video = 37.5 MB per minute; a resized photo is ~0.4 MB.
  const minutes = Math.floor(left / 37_500_000);
  const pictures = Math.floor(left / 400_000);
  return (
    <div className={`storage-meter${fraction > 0.85 ? ' warn' : ''}`}>
      <div className="storage-bar">
        <div style={{ width: `${Math.max(1, fraction * 100)}%` }} />
      </div>
      <p className="small">
        <strong>{formatBytes(used)}</strong> of 1 GB free space used. Room for about {pictures.toLocaleString()} more pictures or{' '}
        {minutes} minutes of video.
        {fraction > 0.85 && ' Delete old videos you no longer need to make room.'}
      </p>
    </div>
  );
}

function MediaDetails({ media, usedIn, onClose, onChanged }: { media: Media; usedIn: number; onClose: () => void; onChanged: () => void }) {
  const { playlists, settings, screens } = useApp();
  const { toast, fail, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [playlistId, setPlaylistId] = useState(playlists[0]?.id ?? '');
  const url = publicFileUrl(media.storage_path);
  const advice = shapeAdvice(media.width, media.height, layoutsInUse(settings, screens), media.kind === 'video' ? 'video' : 'picture');

  const add = async () => {
    if (!playlistId) return;
    setBusy(true);
    try {
      await addSlides(playlistId, [{ kind: 'media', media_id: media.id, enabled: true, fit: 'contain' }]);
      toast('Added to the end of the slideshow.');
      onChanged();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this file for good?',
      message: usedIn
        ? `It's used in ${usedIn} slide${usedIn === 1 ? '' : 's'} and will disappear from the TVs too. This can't be undone.`
        : "This can't be undone.",
      confirm: 'Delete',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteMedia(media);
      toast('Deleted.');
      onChanged();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={media.file_name}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="ghost" className="danger-text" icon={<Trash2 size={18} />} onClick={remove} disabled={busy}>
            Delete
          </Button>
          <span className="spacer" />
          {playlists.length > 1 && (
            <select value={playlistId} onChange={(e) => setPlaylistId(e.target.value)} aria-label="Which slideshow">
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <Button variant="primary" icon={<Plus size={18} />} onClick={add} busy={busy} disabled={!playlistId}>
            Add to slideshow
          </Button>
        </>
      }
    >
      <div className="media-view">
        {media.kind === 'video' ? (
          <video src={url} controls muted playsInline poster={media.thumb_path ? publicFileUrl(media.thumb_path) : undefined} />
        ) : (
          <img src={url} alt="" />
        )}
      </div>
      <p className="muted small">
        {media.kind === 'video' ? 'Video' : 'Picture'}
        {media.width && media.height ? ` · ${media.width}×${media.height}` : ''}
        {media.duration_seconds ? ` · ${formatDuration(media.duration_seconds)}` : ''} · {formatBytes(media.size_bytes)} · uploaded{' '}
        {new Date(media.created_at).toLocaleDateString()}
        {usedIn ? ` · used in ${usedIn} slide${usedIn === 1 ? '' : 's'}` : ' · not in any slideshow'}
      </p>
      {advice ? <p className="note">{advice}</p> : media.width ? <p className="ok-text small">This one is the right shape. It fills your TVs.</p> : null}
    </Modal>
  );
}
