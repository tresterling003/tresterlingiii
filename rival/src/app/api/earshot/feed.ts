// Earshot (the audiobook app served at /earshot) reads free podcast novels,
// audio dramas and story podcasts. Browsers can't fetch most podcast feeds
// directly (no CORS), so /api/earshot/show looks a show up on Apple Podcasts by id,
// fetch its public RSS feed and return the episodes as JSON. No database.

export type Episode = { title: string; url: string; dur: number; date: number };
export type Show = {
  id: string;
  title: string;
  author: string;
  description: string;
  image: string;
  genre: string;
  episodes: Episode[];
};

const UA = "Earshot/1.0 (+https://tresterlingiii.vercel.app/earshot)";
const MAX_FEED_BYTES = 30_000_000;
const MAX_EPISODES = 500;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
}

const esc = (n: string) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${esc(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc(name)}>`, "i"));
  return m ? decode(m[1]).trim() : "";
}
function attr(xml: string, name: string, a: string): string {
  const m = xml.match(new RegExp(`<${esc(name)}\\s[^>]*?\\b${esc(a)}\\s*=\\s*["']([^"']*)["']`, "i"));
  return m ? decode(m[1]).trim() : "";
}
export function stripHtml(s: string): string {
  return decode(
    s
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h\d)>/gi, "\n\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** "1:02:03", "62:03" or "3723" -> seconds */
export function seconds(v: string): number {
  if (!v) return 0;
  if (!v.includes(":")) return Math.round(parseFloat(v)) || 0;
  return Math.round(v.split(":").reduce((acc, p) => acc * 60 + (parseFloat(p) || 0), 0));
}

/** Parses a podcast RSS feed. Episodes come back oldest first, so chapter numbers stay put as new ones arrive. */
export function parseFeed(xml: string) {
  const firstItem = xml.search(/<item[\s>]/i);
  const channel = firstItem >= 0 ? xml.slice(0, firstItem) : xml;
  const episodes: Episode[] = [];
  for (const m of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)) {
    const it = m[1];
    if (/<itunes:episodeType>\s*trailer\s*</i.test(it)) continue;
    const url = attr(it, "enclosure", "url");
    const type = attr(it, "enclosure", "type");
    if (!/^https?:\/\//i.test(url)) continue;
    if (type && !/^audio\//i.test(type) && !/\.(mp3|m4a|aac|ogg|opus)(\?|$)/i.test(url)) continue;
    episodes.push({
      title: tag(it, "title") || "Untitled episode",
      url: url.replace(/^http:\/\//i, "https://"),
      dur: seconds(tag(it, "itunes:duration")),
      date: Date.parse(tag(it, "pubDate")) || 0,
    });
  }
  episodes.sort((a, b) => a.date - b.date);
  return {
    title: tag(channel, "title"),
    author: tag(channel, "itunes:author"),
    description: stripHtml(tag(channel, "description") || tag(channel, "itunes:summary")),
    image: attr(channel, "itunes:image", "href"),
    episodes: episodes.slice(-MAX_EPISODES),
  };
}

type ItunesPodcast = {
  collectionId: number;
  collectionName: string;
  artistName: string;
  feedUrl?: string;
  artworkUrl600?: string;
  primaryGenreName?: string;
};

async function itunes(path: string): Promise<ItunesPodcast[]> {
  const r = await fetch(`https://itunes.apple.com/${path}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: 86_400 },
  });
  if (!r.ok) throw new Error(`Apple Podcasts lookup failed (${r.status})`);
  const d = (await r.json()) as { results?: ItunesPodcast[] };
  return (d.results ?? []).filter((x) => x.collectionId && x.feedUrl);
}

export async function getShow(id: string): Promise<Show> {
  const [p] = await itunes(`lookup?id=${encodeURIComponent(id)}&entity=podcast`);
  if (!p?.feedUrl || !/^https?:\/\//i.test(p.feedUrl)) throw new Error("Show not found");
  const r = await fetch(p.feedUrl, {
    headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(15_000),
    redirect: "follow",
    next: { revalidate: 3_600 },
  });
  if (!r.ok) throw new Error(`Feed unavailable (${r.status})`);
  if (Number(r.headers.get("content-length") ?? 0) > MAX_FEED_BYTES) throw new Error("Feed too large");
  const xml = await r.text();
  if (xml.length > MAX_FEED_BYTES) throw new Error("Feed too large");
  const f = parseFeed(xml);
  return {
    id,
    title: f.title || p.collectionName,
    author: f.author || p.artistName,
    description: f.description,
    image: p.artworkUrl600 || f.image,
    genre: p.primaryGenreName ?? "",
    episodes: f.episodes,
  };
}

export function cached(body: unknown, status = 200, maxAge = 3_600) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": status === 200 ? `public, s-maxage=${maxAge}, stale-while-revalidate=86400` : "no-store",
    },
  });
}
