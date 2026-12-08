/* "Add photos & videos": choose or drop files, shrink pictures, upload with progress. */
import { CircleAlert, CircleCheck, ImagePlus, TriangleAlert, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { addSlides, friendly, insertMedia, removeFiles } from '../api';
import { useApp } from '../App';
import { formatBytes, newId, prepareFile, uploadWithProgress } from '../files';
import { layoutsInUse, shapeAdvice } from '../sizes';
import { SizeGuide } from './SizeGuide';
import { Button, Modal, Toggle, useFeedback } from '../ui';

type Status = 'waiting' | 'preparing' | 'uploading' | 'done' | 'error';

interface Job {
  id: string;
  file: File;
  status: Status;
  progress: number;
  preview?: string;
  warnings: string[];
  error?: { message: string; tip?: string };
}

export function Uploader({ initialPlaylistId, onClose }: { initialPlaylistId?: string | null; onClose: () => void }) {
  const { playlists, settings, screens } = useApp();
  const { toast } = useFeedback();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [addToSlideshow, setAddToSlideshow] = useState(true);
  const [playlistId, setPlaylistId] = useState<string>(initialPlaylistId ?? playlists[0]?.id ?? '');
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const running = useRef(false);
  const queue = useRef<Job[]>([]);
  const target = useRef({ addToSlideshow, playlistId, layouts: layoutsInUse(settings, screens) });
  target.current = { addToSlideshow, playlistId, layouts: layoutsInUse(settings, screens) };

  const patch = useCallback((id: string, change: Partial<Job>) => {
    setJobs((list) => list.map((j) => (j.id === id ? { ...j, ...change } : j)));
  }, []);

  useEffect(
    () => () => {
      for (const j of queue.current) if (j.preview) URL.revokeObjectURL(j.preview);
    },
    [],
  );

  const runQueue = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      let job: Job | undefined;
      while ((job = queue.current.find((j) => j.status === 'waiting'))) {
        job.status = 'preparing';
        patch(job.id, { status: 'preparing' });
        const uploaded: string[] = [];
        try {
          const prepared = await prepareFile(job.file);
          const shape = shapeAdvice(prepared.width, prepared.height, target.current.layouts, prepared.kind === 'video' ? 'video' : 'picture');
          patch(job.id, { status: 'uploading', warnings: shape ? [...prepared.warnings, shape] : prepared.warnings, progress: 0 });
          const id = newId();
          const path = `media/${id}.${prepared.ext}`;
          const thumbPath = `thumbs/${id}.jpg`;
          const thumbShare = 0.04;
          const jobId = job.id;
          await uploadWithProgress(thumbPath, prepared.thumb, 'image/jpeg', (f) => patch(jobId, { progress: f * thumbShare }));
          uploaded.push(thumbPath);
          await uploadWithProgress(path, prepared.blob, prepared.mime, (f) => patch(jobId, { progress: thumbShare + f * (1 - thumbShare) }));
          uploaded.push(path);
          const media = await insertMedia({
            kind: prepared.kind,
            storage_path: path,
            thumb_path: thumbPath,
            file_name: job.file.name.slice(0, 200),
            mime_type: prepared.mime,
            size_bytes: prepared.blob.size,
            width: prepared.width,
            height: prepared.height,
            duration_seconds: prepared.duration,
            blur: prepared.blur,
          });
          const { addToSlideshow: add, playlistId: pid } = target.current;
          if (add && pid) {
            await addSlides(pid, [{ kind: 'media', media_id: media.id, enabled: true, fit: 'contain' }]);
          }
          job.status = 'done';
          patch(job.id, { status: 'done', progress: 1 });
        } catch (error) {
          const e = friendly(error);
          job.status = 'error';
          patch(job.id, { status: 'error', error: { message: e.message, tip: e.tip } });
          if (uploaded.length) void removeFiles(uploaded).catch(() => undefined);
        }
      }
    } finally {
      running.current = false;
    }
  }, [patch]);

  const addFiles = (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const added: Job[] = Array.from(files).map((file) => ({
      id: newId(),
      file,
      status: 'waiting',
      progress: 0,
      warnings: [],
      preview: file.type.startsWith('image/') && file.size < 25_000_000 ? URL.createObjectURL(file) : undefined,
    }));
    queue.current.push(...added);
    setJobs((list) => [...list, ...added]);
    void runQueue();
  };

  const busy = jobs.some((j) => j.status === 'waiting' || j.status === 'preparing' || j.status === 'uploading');
  const done = jobs.filter((j) => j.status === 'done').length;
  const failed = jobs.filter((j) => j.status === 'error').length;

  const close = () => {
    if (busy) {
      toast('Please wait — still uploading.', 'info', 'Closing now would stop the upload.');
      return;
    }
    onClose();
  };

  return (
    <Modal
      title="Add photos & videos"
      onClose={close}
      wide
      footer={
        <>
          <span className="upload-summary">
            {jobs.length > 0 &&
              (busy
                ? `Uploading ${done + failed + 1} of ${jobs.length}…`
                : `${done} added${failed ? `, ${failed} couldn't be used` : ''}.`)}
          </span>
          <Button variant="primary" big onClick={close} disabled={busy}>
            {busy ? 'Uploading…' : 'Done'}
          </Button>
        </>
      }
    >
      <div
        className={`drop-zone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      >
        <ImagePlus size={44} />
        <strong>Tap to choose photos or videos</strong>
        <span className="muted">or drag them here from your computer</span>
        <span className="drop-hint">Pictures: JPG or PNG · Videos: MP4, up to 50 MB (about 1 minute)</span>
        <input
          ref={input}
          type="file"
          accept="image/*,video/*,.heic,.mov,.mp4,.m4v,.webm"
          multiple
          hidden
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <div className="upload-options">
        <Toggle checked={addToSlideshow} onChange={setAddToSlideshow} label="Add them to the slideshow right away" />
        {addToSlideshow && playlists.length > 1 && (
          <select value={playlistId} onChange={(e) => setPlaylistId(e.target.value)} aria-label="Which slideshow">
            {playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {jobs.length > 0 && (
        <ul className="upload-list">
          {jobs.map((job) => (
            <li key={job.id} className={`upload-item ${job.status}`}>
              <div className="upload-thumb">{job.preview ? <img src={job.preview} alt="" /> : <Upload size={22} />}</div>
              <div className="upload-info">
                <div className="upload-name">
                  <span>{job.file.name}</span>
                  <small>{formatBytes(job.file.size)}</small>
                </div>
                {job.status === 'waiting' && <span className="muted">Waiting…</span>}
                {job.status === 'preparing' && <span className="muted">Getting it ready for the TV…</span>}
                {job.status === 'uploading' && (
                  <div className="progress" aria-label="Upload progress">
                    <div className="progress-bar" style={{ width: `${Math.round(job.progress * 100)}%` }} />
                    <span>{Math.round(job.progress * 100)}%</span>
                  </div>
                )}
                {job.status === 'done' && (
                  <span className="ok-text">
                    <CircleCheck size={18} /> Added{target.current.addToSlideshow ? ' to the slideshow' : ' to Photos & Videos'}
                  </span>
                )}
                {job.status === 'error' && job.error && (
                  <div className="upload-error">
                    <CircleAlert size={18} />
                    <div>
                      <strong>{job.error.message}</strong>
                      {job.error.tip && <p>{job.error.tip}</p>}
                    </div>
                  </div>
                )}
                {job.warnings.map((w) => (
                  <div className="upload-warning" key={w}>
                    <TriangleAlert size={16} /> <span>{w}</span>
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      <details className="help-details">
        <summary>Tips for great-looking slides</summary>
        <ul>
          <li>
            Design slides at the size for your TVs:
            <SizeGuide compact />
          </li>
          <li>
            Videos from Canva or PowerPoint: export as <strong>MP4, 1080p</strong>. PowerPoint: File → Export → MP4.
          </li>
          <li>Keep videos short (10–60 seconds). Sound is muted on the TVs.</li>
          <li>Big phone photos are shrunk automatically, so they upload faster and fit more.</li>
        </ul>
      </details>
    </Modal>
  );
}
