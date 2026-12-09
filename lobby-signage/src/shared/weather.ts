/*
 * Weather from the US National Weather Service (api.weather.gov). It is free, needs no key,
 * allows any use, and answers browsers directly. It covers the United States only.
 *
 *   1. /points/{lat},{lon}  → the hourly forecast address for that spot, and the town's name.
 *   2. that address         → hour-by-hour forecast; the TV shows the hour it is now.
 */

const API = 'https://api.weather.gov';
const HEADERS = { Accept: 'application/geo+json' };

export type WeatherIcon = 'sun' | 'moon' | 'partly-day' | 'partly-night' | 'cloud' | 'rain' | 'storm' | 'snow' | 'fog' | 'wind';

export interface WeatherReading {
  /** Degrees Fahrenheit (what the weather service sends for US locations). */
  tempF: number;
  /** "Mostly Sunny" */
  text: string;
  icon: WeatherIcon;
  /** When it was fetched (ms). */
  at: number;
}

export interface WeatherPoint {
  forecastUrl: string;
  /** "Dallas, TX" */
  place: string;
}

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), timeoutMs);
  try {
    const response = await fetch(url, { headers: HEADERS, signal: controller?.signal, cache: 'no-store' });
    if (!response.ok) throw new WeatherError(response.status, `weather service answered ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export class WeatherError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Rounds to 4 decimals, as the weather service asks. */
const coord = (n: number) => String(Math.round(n * 10_000) / 10_000);

/** Finds the forecast for a spot. Throws a WeatherError with status 404 outside the US. */
export async function lookupPoint(lat: number, lon: number, timeoutMs = 15_000): Promise<WeatherPoint> {
  const data = (await getJson(`${API}/points/${coord(lat)},${coord(lon)}`, timeoutMs)) as {
    properties?: { forecastHourly?: string; relativeLocation?: { properties?: { city?: string; state?: string } } };
  };
  const props = data.properties ?? {};
  if (!props.forecastHourly || props.forecastHourly.indexOf(API + '/') !== 0) throw new WeatherError(404, 'no forecast for this place');
  const where = props.relativeLocation?.properties ?? {};
  const place = [where.city, where.state].filter(Boolean).join(', ');
  return { forecastUrl: props.forecastHourly, place };
}

interface Period {
  startTime: string;
  endTime: string;
  isDaytime: boolean;
  temperature: number;
  temperatureUnit: string;
  shortForecast: string;
}

/** The forecast for the hour that contains `now`. */
export async function fetchReading(forecastUrl: string, now: number, timeoutMs = 15_000): Promise<WeatherReading> {
  if (forecastUrl.indexOf(API + '/') !== 0) throw new WeatherError(400, 'not a weather service address');
  const data = (await getJson(forecastUrl, timeoutMs)) as { properties?: { periods?: Period[] } };
  const periods = data.properties?.periods ?? [];
  if (!periods.length) throw new WeatherError(503, 'no forecast yet');
  const period =
    periods.find((p) => Date.parse(p.startTime) <= now && now < Date.parse(p.endTime)) ??
    periods.find((p) => Date.parse(p.endTime) > now) ??
    periods[0];
  const temp = Number(period.temperature);
  if (!Number.isFinite(temp)) throw new WeatherError(503, 'no temperature');
  const tempF = period.temperatureUnit === 'C' ? temp * 1.8 + 32 : temp;
  return { tempF, text: period.shortForecast || '', icon: iconFor(period.shortForecast || '', period.isDaytime !== false), at: Date.now() };
}

export function iconFor(text: string, day: boolean): WeatherIcon {
  const t = text.toLowerCase();
  if (/thunder|t-storm|tstorm/.test(t)) return 'storm';
  if (/snow|sleet|flurr|blizzard|ice|freezing/.test(t)) return 'snow';
  if (/rain|shower|drizzle/.test(t)) return 'rain';
  if (/fog|haze|smoke|mist|dust/.test(t)) return 'fog';
  if (/partly|mostly cloudy|increasing clouds|decreasing clouds/.test(t)) return day ? 'partly-day' : 'partly-night';
  if (/cloud|overcast/.test(t)) return 'cloud';
  if (/wind|breezy|blustery/.test(t)) return 'wind';
  return day ? 'sun' : 'moon';
}

/** "72°" in the chosen unit. */
export function formatTemp(tempF: number, unit: 'F' | 'C'): string {
  const value = unit === 'C' ? ((tempF - 32) * 5) / 9 : tempF;
  return `${Math.round(value)}°`;
}

/** Looks up a 5-digit US ZIP code (zippopotam.us: free, no key). */
export async function lookupZip(zip: string, timeoutMs = 15_000): Promise<{ lat: number; lon: number; place: string }> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), timeoutMs);
  try {
    const response = await fetch(`https://api.zippopotam.us/us/${encodeURIComponent(zip)}`, { signal: controller?.signal });
    if (response.status === 404) throw new WeatherError(404, 'unknown ZIP code');
    if (!response.ok) throw new WeatherError(response.status, `ZIP lookup answered ${response.status}`);
    const data = (await response.json()) as { places?: { latitude: string; longitude: string; 'place name': string; 'state abbreviation': string }[] };
    const place = data.places?.[0];
    if (!place) throw new WeatherError(404, 'unknown ZIP code');
    return { lat: Number(place.latitude), lon: Number(place.longitude), place: `${place['place name']}, ${place['state abbreviation']}` };
  } finally {
    clearTimeout(timer);
  }
}

/** Active alerts (warnings, watches, advisories) for a spot, exactly as the weather service sends them. */
export async function fetchActiveAlerts(lat: number, lon: number, timeoutMs = 15_000): Promise<unknown> {
  return getJson(`${API}/alerts/active?point=${coord(lat)},${coord(lon)}`, timeoutMs);
}
