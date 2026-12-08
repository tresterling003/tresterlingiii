import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  GripVertical,
  ImagePlus,
  Images,
  Library,
  ListTodo,
  Pencil,
  Plus,
  Trash2,
  Type,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isActiveOn } from '../../shared/schedule';
import { zonedNow } from '../../shared/time';
import type { Fit, PlaylistItem } from '../../shared/types';
import {
  addSlides,
  createPlaylist,
  deletePlaylist,
  deleteSlide,
  listSlides,
  renamePlaylist,
  reorderSlides,
  updateSlide,
  type SlideWithMedia,
} from '../api';
import { go, useApp } from '../App';
import { MediaPicker } from '../components/MediaPicker';
import { dateState, formatLoop, slideKindLabel, slideSeconds, slideTitle, thumbUrl } from '../components/slideInfo';
import { TvPreview } from '../components/TvPreview';
import { fitHint, layoutsInUse } from '../sizes';
import { Button, Card, Empty, ErrorNote, Field, FieldGroup, IconButton, Loading, Modal, Segmented, Stepper, Toggle, useFeedback, useLoad } from '../ui';

export function SlidesPage({ playlistId }: { playlistId: string | null }) {
  const { playlists, screens } = useApp();
  // Default: the slideshow the first TV uses, else the first one.
  const fallback = screens.find((s) => s.playlist_id)?.playlist_id ?? playlists[0]?.id ?? null;
  const current = playlists.find((p) => p.id === playlistId) ?? playlists.find((p) => p.id === fallback) ?? null;
  const [manage, setManage] = useState(false);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Slideshow</h1>
          <p className="intro">What the TVs show, in order. Drag to rearrange. Pictures stay up for the time you choose; videos play to the end.</p>
        </div>
        <div className="page-actions">
          {playlists.length > 1 && current && (
            <select value={current.id} onChange={(e) => go('slides', e.target.value)} aria-label="Which slideshow">
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <Button variant="ghost" onClick={() => setManage(true)}>
            {playlists.length > 1 ? 'Manage slideshows' : 'More slideshows…'}
          </Button>
        </div>
      </header>
      {current ? (
        <SlideList key={current.id} playlistId={current.id} />
      ) : (
        <Empty icon={<Images size={36} />} title="No slideshow yet">
          <Button variant="primary" onClick={() => setManage(true)}>
            Create a slideshow
          </Button>
        </Empty>
      )}
      {manage && <ManagePlaylists onClose={() => setManage(false)} />}
    </div>
  );
}

function SlideList({ playlistId }: { playlistId: string }) {
  const { settings, screens, openUploader } = useApp();
  const { toast, fail } = useFeedback();
  const slides = useLoad(() => listSlides(playlistId), [playlistId]);
  const [editing, setEditing] = useState<SlideWithMedia | 'new-text' | null>(null);
  const [picking, setPicking] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const today = zonedNow(settings.timezone).date;
  const usedBy = screens.filter((s) => s.playlist_id === playlistId);
  const previewScreen = usedBy[0];

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const list = slides.data ?? [];
  const showing = list.filter((s) => s.enabled && isActiveOn(s, today));
  const loopSeconds = showing.reduce((sum, s) => sum + slideSeconds(s, settings.default_image_seconds), 0);

  const saveOrder = async (next: SlideWithMedia[]) => {
    slides.setData(next);
    try {
      await reorderSlides(next.map((s) => s.id));
    } catch (e) {
      fail(e);
      void slides.reload();
    }
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = list.findIndex((s) => s.id === active.id);
    const to = list.findIndex((s) => s.id === over.id);
    if (from < 0 || to < 0) return;
    void saveOrder(arrayMove(list, from, to));
  };

  const move = (index: number, delta: number) => {
    const to = index + delta;
    if (to < 0 || to >= list.length) return;
    void saveOrder(arrayMove(list, index, to));
  };

  const setEnabled = async (slide: SlideWithMedia, enabled: boolean) => {
    slides.setData(list.map((s) => (s.id === slide.id ? { ...s, enabled } : s)));
    try {
      await updateSlide(slide.id, { enabled });
      toast(enabled ? 'Slide turned on.' : 'Slide turned off. It stays here for later.');
    } catch (e) {
      fail(e);
      void slides.reload();
    }
  };

  const addSchedule = async () => {
    setAddOpen(false);
    try {
      await addSlides(playlistId, [{ kind: 'schedule', duration_seconds: 15, enabled: true, title: '' }]);
      toast('Schedule slide added at the end.');
      void slides.reload();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <div className="slides-layout">
      <div className="slides-main">
        <div className="toolbar">
          <Button variant="primary" big icon={<ImagePlus size={22} />} onClick={() => openUploader({ playlistId, onDone: () => void slides.reload() })}>
            Add photos & videos
          </Button>
          <div className="menu-wrap">
            <Button icon={<Plus size={20} />} onClick={() => setAddOpen((v) => !v)} aria-expanded={addOpen}>
              Add other slide
            </Button>
            {addOpen && (
              <div className="menu" role="menu">
                <button type="button" role="menuitem" onClick={() => (setAddOpen(false), setPicking(true))}>
                  <Library size={20} />
                  <span>
                    <strong>From Photos & Videos</strong>
                    <small>Something you uploaded before</small>
                  </span>
                </button>
                <button type="button" role="menuitem" onClick={() => (setAddOpen(false), setEditing('new-text'))}>
                  <Type size={20} />
                  <span>
                    <strong>Text slide</strong>
                    <small>A big headline and a short message</small>
                  </span>
                </button>
                <button type="button" role="menuitem" onClick={addSchedule}>
                  <CalendarClock size={20} />
                  <span>
                    <strong>Week schedule slide</strong>
                    <small>The next 7 days from the Calendar, full screen</small>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        <p className="muted loop-info">
          {showing.length === 0
            ? 'Nothing is showing right now.'
            : `${showing.length} slide${showing.length === 1 ? '' : 's'} showing · one full loop takes about ${formatLoop(loopSeconds)}.`}
          {usedBy.length > 0 ? ` On: ${usedBy.map((s) => s.name).join(', ')}.` : ''}
        </p>

        {slides.error ? (
          <ErrorNote error={slides.error} onRetry={slides.reload} />
        ) : !slides.data ? (
          <Loading />
        ) : list.length === 0 ? (
          <Empty icon={<Images size={36} />} title="No slides yet">
            <p>Tap “Add photos & videos” to put your first pictures on the TVs.</p>
          </Empty>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={list.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              <ol className="slide-list">
                {list.map((slide, index) => (
                  <SlideRow
                    key={slide.id}
                    slide={slide}
                    index={index}
                    count={list.length}
                    today={today}
                    defaultSeconds={settings.default_image_seconds}
                    onMove={(d) => move(index, d)}
                    onToggle={(v) => setEnabled(slide, v)}
                    onEdit={() => setEditing(slide)}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <aside className="slides-side">
        <Card title="Preview">
          {previewScreen ? (
            <>
              <TvPreview code={previewScreen.code} key={previewScreen.code} />
              <p className="muted small">Live view of “{previewScreen.name}”.</p>
            </>
          ) : (
            <p className="muted">
              No TV uses this slideshow yet. Pick it for a TV on the <a href="#/tvs">TVs page</a>.
            </p>
          )}
        </Card>
      </aside>

      {editing && (
        <SlideEditor
          slide={editing === 'new-text' ? null : editing}
          defaultSeconds={settings.default_image_seconds}
          onClose={() => setEditing(null)}
          onSave={async (patch) => {
            if (editing === 'new-text') {
              await addSlides(playlistId, [{ kind: 'text', enabled: true, ...patch }]);
              toast('Text slide added at the end.');
            } else {
              await updateSlide(editing.id, patch);
              toast('Saved. The TVs update in a few seconds.');
            }
            setEditing(null);
            void slides.reload();
          }}
          onDelete={async () => {
            if (editing === 'new-text') return;
            await deleteSlide(editing.id);
            toast('Slide removed.');
            setEditing(null);
            void slides.reload();
          }}
        />
      )}
      {picking && (
        <MediaPicker
          onClose={() => setPicking(false)}
          onPick={async (ids) => {
            try {
              await addSlides(
                playlistId,
                ids.map((id) => ({ kind: 'media' as const, media_id: id, enabled: true, fit: 'contain' as Fit })),
              );
              toast(`${ids.length} slide${ids.length === 1 ? '' : 's'} added at the end.`);
              setPicking(false);
              void slides.reload();
            } catch (e) {
              fail(e);
            }
          }}
        />
      )}
    </div>
  );
}

function SlideRow({
  slide,
  index,
  count,
  today,
  defaultSeconds,
  onMove,
  onToggle,
  onEdit,
}: {
  slide: SlideWithMedia;
  index: number;
  count: number;
  today: string;
  defaultSeconds: number;
  onMove: (delta: number) => void;
  onToggle: (v: boolean) => void;
  onEdit: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: slide.id });
  const thumb = thumbUrl(slide);
  const dates = dateState(slide, today);
  const hidden = !slide.enabled || dates.tone === 'ended' || dates.tone === 'waiting';
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`slide-row${hidden ? ' is-hidden' : ''}${isDragging ? ' dragging' : ''}`}
    >
      <button type="button" className="drag-handle" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Drag to move ${slideTitle(slide)}`}>
        <GripVertical size={22} />
      </button>
      <span className="slide-num">{index + 1}</span>
      <button type="button" className="slide-thumb" onClick={onEdit} aria-label={`Edit ${slideTitle(slide)}`}>
        {thumb ? (
          <img src={thumb} alt="" loading="lazy" />
        ) : slide.kind === 'schedule' ? (
          <ListTodo size={28} />
        ) : (
          <Type size={28} />
        )}
      </button>
      <div className="slide-text">
        <strong>{slideTitle(slide)}</strong>
        <span className="muted small">
          {slideKindLabel(slide, defaultSeconds)}
          {dates.label && <span className={`date-tag ${dates.tone}`}>{dates.label}</span>}
          {!slide.enabled && <span className="date-tag ended">Turned off</span>}
        </span>
      </div>
      <div className="slide-actions">
        <Toggle checked={slide.enabled} onChange={onToggle} label={<span className="sr-only">Show on TV</span>} />
        <IconButton label="Move up" onClick={() => onMove(-1)} disabled={index === 0}>
          <ChevronUp size={20} />
        </IconButton>
        <IconButton label="Move down" onClick={() => onMove(1)} disabled={index === count - 1}>
          <ChevronDown size={20} />
        </IconButton>
        <IconButton label="Edit" onClick={onEdit}>
          <Pencil size={20} />
        </IconButton>
      </div>
    </li>
  );
}

type SlidePatch = Partial<Pick<PlaylistItem, 'duration_seconds' | 'fit' | 'start_date' | 'end_date' | 'title' | 'body'>>;

function SlideEditor({
  slide,
  defaultSeconds,
  onClose,
  onSave,
  onDelete,
}: {
  slide: SlideWithMedia | null;
  defaultSeconds: number;
  onClose: () => void;
  onSave: (patch: SlidePatch) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const { fail, confirm } = useFeedback();
  const { settings, screens } = useApp();
  const kind = slide?.kind ?? 'text';
  const isVideo = slide?.media?.kind === 'video';
  const [seconds, setSeconds] = useState(slide ? slideSeconds(slide, defaultSeconds) : 10);
  const [fit, setFit] = useState<Fit>(slide?.fit ?? 'contain');
  const [title, setTitle] = useState(slide?.title ?? '');
  const [body, setBody] = useState(slide?.body ?? '');
  const [useDates, setUseDates] = useState(Boolean(slide?.start_date || slide?.end_date));
  const [start, setStart] = useState(slide?.start_date ?? '');
  const [end, setEnd] = useState(slide?.end_date ?? '');
  const [busy, setBusy] = useState(false);
  const thumb = slide ? thumbUrl(slide) : null;
  const badDates = useDates && start && end && end < start;

  const save = async () => {
    if (kind === 'text' && !title.trim()) return;
    setBusy(true);
    try {
      const patch: SlidePatch = {
        start_date: useDates && start ? start : null,
        end_date: useDates && end ? end : null,
      };
      if (!isVideo) patch.duration_seconds = kind === 'media' && seconds === defaultSeconds && !slide?.duration_seconds ? null : seconds;
      if (kind === 'media') patch.fit = fit;
      if (kind === 'text') {
        patch.title = title.trim();
        patch.body = body.trim();
      }
      if (kind === 'schedule') patch.title = title.trim();
      await onSave(patch);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Remove this slide?',
      message: kind === 'media' ? 'It comes off the slideshow. The file stays in Photos & Videos if you want it back later.' : 'It comes off the slideshow.',
      confirm: 'Remove slide',
      danger: true,
    });
    if (!ok) return;
    try {
      await onDelete();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Modal
      title={slide ? slideTitle(slide) : 'New text slide'}
      onClose={onClose}
      footer={
        <>
          {slide && (
            <Button variant="ghost" className="danger-text" icon={<Trash2 size={18} />} onClick={remove}>
              Remove
            </Button>
          )}
          <span className="spacer" />
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" big onClick={save} busy={busy} disabled={Boolean(badDates) || (kind === 'text' && !title.trim())}>
            {slide ? 'Save' : 'Add slide'}
          </Button>
        </>
      }
    >
      {thumb && <img className="editor-thumb" src={thumb} alt="" />}

      {kind === 'text' && (
        <>
          <Field label="Headline" hint={`${title.length}/120 · keep it short so it reads from across the room`}>
            <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Registration is open!" />
          </Field>
          <Field label="Message (optional)" hint={`${body.length}/400`}>
            <textarea rows={3} value={body} maxLength={400} onChange={(e) => setBody(e.target.value)} placeholder="e.g. Sign up at the front desk for spring leagues." />
          </Field>
        </>
      )}

      {kind === 'schedule' && (
        <>
          <p className="muted">Shows the next 7 days from the Calendar and Today's Schedule, filling the whole screen.</p>
          <Field label="Heading (optional)">
            <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="This Week" />
          </Field>
        </>
      )}

      {isVideo ? (
        <p className="note">This video plays from start to finish, then the next slide comes on. Sound is off on the TVs.</p>
      ) : (
        <Field label="How long to show it">
          <Stepper value={seconds} onChange={setSeconds} min={3} max={600} suffix="seconds" />
        </Field>
      )}

      {kind === 'media' && (
        <FieldGroup label="Picture size" hint={fitHint(slide?.media?.width ?? null, slide?.media?.height ?? null, layoutsInUse(settings, screens)) ?? undefined}>
          <Segmented
            label="Picture size"
            value={fit}
            onChange={setFit}
            options={[
              { value: 'contain', label: 'Show all of it' },
              { value: 'cover', label: 'Fill the screen (edges may be cut)' },
            ]}
          />
        </FieldGroup>
      )}

      <Toggle checked={useDates} onChange={setUseDates} label="Only show between certain dates" />
      {useDates && (
        <div className="row-2">
          <Field label="First day (optional)">
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Last day (optional)">
            <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
      )}
      {badDates && <p className="note note-error">The last day is before the first day.</p>}
      {useDates && <p className="muted small">After the last day the slide hides by itself. It stays in the list, so you can reuse it.</p>}
    </Modal>
  );
}

function ManagePlaylists({ onClose }: { onClose: () => void }) {
  const { playlists, screens, reloadPlaylists, reloadScreens } = useApp();
  const { toast, fail, confirm } = useFeedback();
  const [names, setNames] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => setNames(Object.fromEntries(playlists.map((p) => [p.id, p.name]))), [playlists]);
  const usage = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const s of screens) if (s.playlist_id) (map[s.playlist_id] ??= []).push(s.name);
    return map;
  }, [screens]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Slideshows" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <p className="muted">
        Most places need just one. Make another if a TV should show something different (for example, a hallway TV with only the
        schedule).
      </p>
      <ul className="plain-list">
        {playlists.map((p) => (
          <li key={p.id} className="playlist-row">
            <input
              value={names[p.id] ?? ''}
              aria-label="Slideshow name"
              onChange={(e) => setNames((n) => ({ ...n, [p.id]: e.target.value }))}
              onBlur={() => {
                const name = (names[p.id] ?? '').trim();
                if (name && name !== p.name)
                  void run(async () => {
                    await renamePlaylist(p.id, name);
                    await reloadPlaylists();
                    toast('Renamed.');
                  });
              }}
            />
            <span className="muted small">{usage[p.id] ? `On ${usage[p.id].join(', ')}` : 'Not on any TV'}</span>
            <IconButton
              label={`Delete ${p.name}`}
              disabled={busy}
              onClick={async () => {
                const ok = await confirm({
                  title: `Delete “${p.name}”?`,
                  message: usage[p.id]
                    ? `${usage[p.id].join(', ')} will have nothing to show until you pick another slideshow for ${usage[p.id].length === 1 ? 'it' : 'them'}. Your photos and videos are kept.`
                    : 'Its slides are removed. Your photos and videos are kept.',
                  confirm: 'Delete',
                  danger: true,
                });
                if (ok)
                  void run(async () => {
                    await deletePlaylist(p.id);
                    await Promise.all([reloadPlaylists(), reloadScreens()]);
                    toast('Slideshow deleted.');
                    go('slides');
                  });
              }}
            >
              <Trash2 size={20} />
            </IconButton>
          </li>
        ))}
      </ul>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          const name = newName.trim();
          if (!name) return;
          void run(async () => {
            const created = await createPlaylist(name);
            await reloadPlaylists();
            setNewName('');
            toast('Slideshow created.');
            onClose();
            go('slides', created.id);
          });
        }}
      >
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New slideshow name" maxLength={60} />
        <Button type="submit" icon={<Plus size={18} />} disabled={!newName.trim()} busy={busy}>
          Create
        </Button>
      </form>
    </Modal>
  );
}
