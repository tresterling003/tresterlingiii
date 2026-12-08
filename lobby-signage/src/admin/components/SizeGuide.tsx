/* "Best picture sizes": what size to design slides at so they fill the TVs without squishing or cutting. */
import type { Layout } from '../../shared/types';
import { useApp } from '../App';
import { designSize, LAYOUTS, layoutsInUse, sizeText } from '../sizes';

export function SizeGuide({ compact }: { compact?: boolean }) {
  const { settings, screens } = useApp();
  const used = layoutsInUse(settings, screens);
  const titles: Record<Layout, string> = { dashboard: 'TVs with the side panel', frame: 'TVs with the frame', fullscreen: 'Full-screen TVs' };
  const rows: { layout: Layout; title: string; tvs: string[] }[] = LAYOUTS.map((layout) => ({
    layout,
    title: titles[layout],
    tvs: screens.filter((s) => (s.layout ?? settings.layout) === layout).map((s) => s.name),
  }));

  return (
    <div className={`size-guide${compact ? ' compact' : ''}`}>
      <table>
        <thead>
          <tr>
            <th>TV layout</th>
            <th>Design your slides at</th>
            {!compact && <th>Your TVs</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const size = designSize(row.layout);
            return (
              <tr key={row.layout} className={used.includes(row.layout) ? 'in-use' : ''}>
                <td>
                  <span className={`size-pic ${row.layout}`} aria-hidden>
                    <span />
                  </span>
                  {row.title}
                </td>
                <td>
                  <strong>{sizeText(size)}</strong>
                </td>
                {!compact && <td className="muted">{row.tvs.length ? row.tvs.join(', ') : 'none'}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="size-tips">
        <li>
          <strong>In Canva:</strong> Create a design → <em>Custom size</em> → type the size above → Download as PNG or JPG.
        </li>
        <li>The frame layout shows slides in a 16:9 window, so a 1920 × 1080 design fits it exactly too.</li>
        <li>Keep words and logos about 60 px in from every edge. A thin sliver can be trimmed when the scrolling messages are on.</li>
        <li>Leave the corner where the clock box sits free of words (Look &amp; Logo → Clock, date &amp; weather).</li>
        <li>
          Pictures that are a different shape are never stretched. They show a bit smaller with blurred edges, or choose{' '}
          <em>Fill the screen</em> on the slide to fill it and trim the edges.
        </li>
        <li>Phone photos taken upright are tall, so they show in the middle with blurred sides. Hold the phone sideways for photos that fill the screen.</li>
      </ul>
    </div>
  );
}
