import { Copy, ExternalLink, Plus, RotateCw, Trash2, Tv, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { displayUrl } from '../../shared/env';
import { timeAgo } from '../../shared/time';
import type { Layout, Screen, ScreenStatus } from '../../shared/types';
import { createScreen, deleteScreen, restartScreen, updateScreen } from '../api';
import { useApp } from '../App';
import { isOnline, useScreenStatus } from '../components/useScreenStatus';
import { Button, Card, Empty, Field, Modal, Toggle, useFeedback } from '../ui';
import { designSize, sizeText } from '../sizes';

export function TvsPage() {
  const { screens, playlists, reloadScreens } = useApp();
  const { statuses, now, reload } = useScreenStatus(15_000);
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<Screen | null>(null);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>TVs</h1>
          <p className="intro">Each TV has its own 6-digit code. Type the code into the Lobby TV app on the Fire TV stick once, and it remembers it.</p>
        </div>
        <div className="page-actions">
          <Button variant="primary" big icon={<Plus size={22} />} onClick={() => setAdding(true)}>
            Add a TV
          </Button>
        </div>
      </header>

      {screens.length === 0 ? (
        <Empty icon={<Tv size={40} />} title="No TVs yet">
          <p>Add a TV to get its code.</p>
        </Empty>
      ) : (
        <div className="tv-grid">
          {screens.map((s) => (
            <TvCard key={s.id} screen={s} status={statuses[s.id]} now={now} onChanged={() => void Promise.all([reloadScreens(), reload()])} />
          ))}
        </div>
      )}

      {adding && (
        <AddTv
          onClose={() => setAdding(false)}
          onCreated={async (screen) => {
            setAdding(false);
            await reloadScreens();
            setCreated(screen);
          }}
          defaultPlaylist={playlists[0]?.id ?? null}
        />
      )}
      {created && <SetupSteps screen={created} onClose={() => setCreated(null)} />}
    </div>
  );
}

function TvCard({ screen, status, now, onChanged }: { screen: Screen; status: ScreenStatus | undefined; now: number; onChanged: () => void }) {
  const { playlists, settings } = useApp();
  const { toast, fail, confirm } = useFeedback();
  const [name, setName] = useState(screen.name);
  const [steps, setSteps] = useState(false);
  const online = isOnline(status, now);
  const info = (status?.info ?? {}) as Record<string, unknown>;
  const pendingRestart =
    screen.reload_requested_at && (!status || new Date(status.last_seen_at) < new Date(screen.reload_requested_at)) && online;

  const save = async (patch: Partial<Screen>, ok = 'Saved. The TV updates in a few seconds.') => {
    try {
      await updateScreen(screen.id, patch);
      toast(ok);
      onChanged();
    } catch (e) {
      fail(e);
    }
  };

  const layoutValue: 'default' | Layout = screen.layout ?? 'default';

  return (
    <Card className={`tv-card${online ? ' online' : ''}`}>
      <div className="tv-card-head">
        <input
          className="tv-name"
          value={name}
          maxLength={60}
          aria-label="TV name"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            const n = name.trim();
            if (n && n !== screen.name) void save({ name: n }, 'Renamed.');
            else setName(screen.name);
          }}
        />
        <span className={`status-pill ${online ? 'on' : 'off'}`}>
          {online ? 'On' : <><WifiOff size={14} /> Off</>}
        </span>
      </div>

      <div className="tv-code">
        <span className="muted small">TV code</span>
        <strong>{screen.code.slice(0, 3)} {screen.code.slice(3)}</strong>
      </div>

      <p className="muted small tv-seen">
        {status
          ? online
            ? `Checked in ${timeAgo(status.last_seen_at, now)}${info.showing ? ` · showing ${String(info.showing)}` : ''}`
            : `Last seen ${timeAgo(status.last_seen_at, now)}. Check that the TV is on and connected to Wi-Fi.`
          : 'Never connected yet.'}
        {status && info.shell ? ` · ${String(info.shell)}` : ''}
        {online && typeof info.files === 'string' && /^\d+\/[1-9]/.test(info.files) ? ` · files ready ${info.files}` : ''}
      </p>

      <Field label="Slideshow">
        <select value={screen.playlist_id ?? ''} onChange={(e) => void save({ playlist_id: e.target.value || null })}>
          <option value="">— Nothing (logo only) —</option>
          {playlists.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Layout" hint={`Best picture size for this TV: ${sizeText(designSize(screen.layout ?? settings.layout))}`}>
        <select value={layoutValue} onChange={(e) => void save({ layout: e.target.value === 'default' ? null : (e.target.value as Layout) })}>
          <option value="default">Usual ({settings.layout === 'dashboard' ? 'with sidebar' : 'full screen'})</option>
          <option value="dashboard">With sidebar</option>
          <option value="fullscreen">Full screen</option>
        </select>
      </Field>

      <Toggle checked={screen.show_ticker} onChange={(v) => void save({ show_ticker: v })} label="Show scrolling messages" />

      <div className="tv-actions">
        <a className="btn btn-ghost" href={`/tv/${screen.code}?preview=1`} target="_blank" rel="noreferrer">
          <ExternalLink size={18} />
          <span>Open preview</span>
        </a>
        <Button
          variant="ghost"
          icon={<RotateCw size={18} />}
          disabled={Boolean(pendingRestart)}
          onClick={async () => {
            try {
              await restartScreen(screen.id);
              toast(online ? 'Restarting — the TV reloads within a few seconds.' : 'The TV will restart when it comes back online.');
              onChanged();
            } catch (e) {
              fail(e);
            }
          }}
        >
          {pendingRestart ? 'Restarting…' : 'Restart TV'}
        </Button>
        <Button variant="ghost" onClick={() => setSteps(true)}>
          Setup steps
        </Button>
        <Button
          variant="ghost"
          className="danger-text"
          icon={<Trash2 size={18} />}
          onClick={async () => {
            const ok = await confirm({
              title: `Remove “${screen.name}”?`,
              message: 'That TV will show “Screen not found” until it gets a new code. Your slides are kept.',
              confirm: 'Remove TV',
              danger: true,
            });
            if (!ok) return;
            try {
              await deleteScreen(screen.id);
              toast('TV removed.');
              onChanged();
            } catch (e) {
              fail(e);
            }
          }}
        >
          Remove
        </Button>
      </div>
      {steps && <SetupSteps screen={screen} onClose={() => setSteps(false)} />}
    </Card>
  );
}

function AddTv({ onClose, onCreated, defaultPlaylist }: { onClose: () => void; onCreated: (s: Screen) => void; defaultPlaylist: string | null }) {
  const { playlists } = useApp();
  const { fail } = useFeedback();
  const [name, setName] = useState('');
  const [playlistId, setPlaylistId] = useState(defaultPlaylist ?? '');
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title="Add a TV"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            big
            busy={busy}
            disabled={!name.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                onCreated(await createScreen(name.trim(), playlistId || null));
              } catch (e) {
                fail(e);
                setBusy(false);
              }
            }}
          >
            Get code
          </Button>
        </>
      }
    >
      <Field label="Where is this TV?" hint="Just a name for you, like “Front Lobby” or “Gym Hallway”.">
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Front Lobby" />
      </Field>
      {playlists.length > 1 && (
        <Field label="Slideshow">
          <select value={playlistId} onChange={(e) => setPlaylistId(e.target.value)}>
            {playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      )}
    </Modal>
  );
}

function SetupSteps({ screen, onClose }: { screen: Screen; onClose: () => void }) {
  const { toast } = useFeedback();
  const url = displayUrl(screen.code);
  return (
    <Modal title={`Set up “${screen.name}”`} onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="big-code" aria-label={`Code ${screen.code.split('').join(' ')}`}>
        {screen.code.slice(0, 3)} {screen.code.slice(3)}
      </div>
      <ol className="steps">
        <li>Turn on the TV and open the <strong>Lobby TV</strong> app on the Fire TV stick.</li>
        <li>
          Type the code <strong>{screen.code}</strong> with the remote, then press <strong>OK</strong>.
        </li>
        <li>That's it. The TV remembers the code, and starts by itself after a power cut.</li>
      </ol>
      <p className="muted small">
        Lobby TV app not on the stick yet? Install the free <strong>Downloader</strong> app from the Fire TV store, open it
        and type <strong>{window.location.host}/lobbytv.apk</strong> (full steps: SETUP.md, “Put the app on a Fire TV”).
      </p>
      <p className="muted small">
        No Fire TV stick? Any computer or smart TV browser can show it: open{' '}
        <a href={url} target="_blank" rel="noreferrer">
          {url}
        </a>{' '}
        and press F for full screen.
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            void navigator.clipboard?.writeText(url).then(() => toast('Link copied.'));
          }}
        >
          <Copy size={14} /> Copy link
        </button>
      </p>
    </Modal>
  );
}
