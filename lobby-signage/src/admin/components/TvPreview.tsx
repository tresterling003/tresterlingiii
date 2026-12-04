/* A live, scaled-down copy of what a TV shows: the real TV page in a frame. */
import { useEffect, useRef, useState } from 'react';
import type { Layout, Settings } from '../../shared/types';

export function TvPreview({
  code,
  draft,
  title = 'TV preview',
}: {
  code: string;
  /** Unsaved look-and-feel changes to show before saving. */
  draft?: { settings?: Partial<Settings>; layout?: Layout };
  title?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0.3);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / 1920);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const draftJson = draft ? JSON.stringify(draft) : '';
  useEffect(() => {
    if (!loaded || !draftJson) return;
    const send = () =>
      frame.current?.contentWindow?.postMessage({ type: 'lobbytv:draft', ...JSON.parse(draftJson) }, window.location.origin);
    send();
    // The TV page may still be fetching its first data; send again shortly.
    const t = setTimeout(send, 1200);
    return () => clearTimeout(t);
  }, [draftJson, loaded]);

  return (
    <div className="tv-preview" ref={box}>
      <div className="tv-preview-inner" style={{ transform: `scale(${scale})` }}>
        <iframe
          ref={frame}
          title={title}
          src={`/tv/${code}?preview=1`}
          width={1920}
          height={1080}
          onLoad={() => setLoaded(true)}
          tabIndex={-1}
        />
      </div>
    </div>
  );
}
