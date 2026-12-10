import { CalendarDays, ClipboardList, ImagePlus, Images, Megaphone, Tv } from 'lucide-react';
import { useState } from 'react';
import { timeAgo, zonedNow } from '../../shared/time';
import { go, useApp } from '../App';
import { AlertControl } from '../components/AlertControl';
import { GettingStarted } from '../components/GettingStarted';
import { PowerNow } from '../components/TvPower';
import { TvPreview } from '../components/TvPreview';
import { isOnline, useScreenStatus } from '../components/useScreenStatus';
import { Button, Card, Empty } from '../ui';

function greeting(minutes: number) {
  if (minutes < 12 * 60) return 'Good morning';
  if (minutes < 17 * 60) return 'Good afternoon';
  return 'Good evening';
}

export function HomePage() {
  const { settings, screens, openUploader } = useApp();
  const { statuses, now } = useScreenStatus();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = screens.find((s) => s.id === previewId) ?? screens[0];
  const online = screens.filter((s) => isOnline(statuses[s.id], now)).length;

  return (
    <div className="page home">
      <header className="page-header">
        <div>
          <h1>{greeting(zonedNow(settings.timezone).minutes)}!</h1>
          <p className="intro">What would you like to change on the TVs?</p>
        </div>
      </header>

      <GettingStarted statuses={statuses} />

      <div className="home-alert">
        <AlertControl />
      </div>

      <div className="quick-actions">
        <button type="button" className="quick" onClick={() => openUploader()}>
          <ImagePlus size={30} />
          <strong>Add photos & videos</strong>
          <span>Put new pictures or videos on the TVs</span>
        </button>
        <button type="button" className="quick" onClick={() => go('slides')}>
          <Images size={30} />
          <strong>Arrange the slideshow</strong>
          <span>Change the order, timing or turn slides off</span>
        </button>
        <button type="button" className="quick" onClick={() => go('today')}>
          <ClipboardList size={30} />
          <strong>Today's schedule</strong>
          <span>What's happening today, hour by hour</span>
        </button>
        <button type="button" className="quick" onClick={() => go('calendar')}>
          <CalendarDays size={30} />
          <strong>Calendar events</strong>
          <span>Games, practices, camps and more</span>
        </button>
        <button type="button" className="quick" onClick={() => go('messages')}>
          <Megaphone size={30} />
          <strong>Scrolling messages</strong>
          <span>The line of text along the bottom</span>
        </button>
      </div>

      <div className="home-grid">
        <Card
          title="Right now on the TV"
          className="preview-card"
          actions={
            screens.length > 1 && preview ? (
              <select value={preview.id} onChange={(e) => setPreviewId(e.target.value)} aria-label="Which TV">
                {screens.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : undefined
          }
        >
          {preview ? (
            <>
              <TvPreview code={preview.code} key={preview.code} />
              <p className="muted small">This is live: changes show here and on the TV within a few seconds.</p>
            </>
          ) : (
            <Empty icon={<Tv size={36} />} title="No TVs yet">
              <p>Add your first TV to see a preview here.</p>
              <Button variant="primary" onClick={() => go('tvs')}>
                Add a TV
              </Button>
            </Empty>
          )}
        </Card>

        <Card
          title={
            <>
              TVs <span className="badge">{screens.length ? `${online} of ${screens.length} on` : 'none yet'}</span>
            </>
          }
          actions={
            <Button variant="ghost" onClick={() => go('tvs')}>
              Manage
            </Button>
          }
        >
          {screens.length === 0 ? (
            <p className="muted">No TVs set up yet.</p>
          ) : (
            <>
              <PowerNow compact />
              <ul className="status-list">
                {screens.map((s) => {
                  const st = statuses[s.id];
                  const on = isOnline(st, now);
                  return (
                    <li key={s.id}>
                      <span className={`dot ${on ? 'on' : 'off'}`} aria-hidden />
                      <span className="status-name">{s.name}</span>
                      <span className="muted small">{on ? 'On' : st ? `Last seen ${timeAgo(st.last_seen_at, now)}` : 'Never connected'}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
