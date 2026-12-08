/*
 * Keeps the TV's weather reading fresh: every 20 minutes, or every 5 after a failure.
 * The last good reading is saved on the TV and shown for up to 3 hours, so a weather-service
 * hiccup or a short internet outage doesn't blank it. After that the weather just hides.
 */
import { fetchReading, lookupPoint, WeatherError, type WeatherReading } from '../shared/weather';

const STORE_KEY = 'lobbytv.weather';
const REFRESH_MS = 20 * 60_000;
const RETRY_MS = 5 * 60_000;
const KEEP_READING_MS = 3 * 60 * 60_000;
const KEEP_POINT_MS = 7 * 24 * 60 * 60_000;

interface Saved {
  key: string;
  forecastUrl?: string;
  pointAt?: number;
  reading?: WeatherReading;
}

export class WeatherFeed {
  private key = '';
  private saved: Saved | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busy = false;

  constructor(
    private readonly onChange: () => void,
    private readonly persist: boolean,
  ) {}

  /** Call whenever the settings arrive. No location = no weather. */
  configure(lat: number | null, lon: number | null): void {
    const key = lat !== null && lon !== null ? `${lat.toFixed(4)},${lon.toFixed(4)}` : '';
    if (key === this.key) return;
    this.key = key;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.saved = key ? this.load(key) : null;
    this.onChange();
    if (key) void this.refresh();
  }

  current(): WeatherReading | null {
    const reading = this.saved?.reading;
    return reading && Math.abs(Date.now() - reading.at) < KEEP_READING_MS ? reading : null;
  }

  private async refresh(): Promise<void> {
    if (!this.key || this.busy) return;
    const key = this.key;
    this.busy = true;
    let delay = REFRESH_MS;
    try {
      const saved: Saved = this.saved && this.saved.key === key ? { ...this.saved } : { key };
      if (!saved.forecastUrl || !saved.pointAt || Date.now() - saved.pointAt > KEEP_POINT_MS) {
        const [lat, lon] = key.split(',').map(Number);
        const point = await lookupPoint(lat, lon);
        saved.forecastUrl = point.forecastUrl;
        saved.pointAt = Date.now();
      }
      try {
        saved.reading = await fetchReading(saved.forecastUrl, Date.now());
      } catch (error) {
        // The forecast address can move; look it up again next time.
        if (error instanceof WeatherError && error.status === 404 && this.saved) this.saved.pointAt = 0;
        throw error;
      }
      if (key === this.key) {
        this.saved = saved;
        this.store(saved);
        this.onChange();
      }
    } catch (error) {
      console.warn('[lobbytv] weather is not available right now', error);
      delay = RETRY_MS;
    } finally {
      this.busy = false;
      if (key === this.key) this.timer = setTimeout(() => void this.refresh(), delay);
    }
  }

  private load(key: string): Saved | null {
    if (!this.persist) return null;
    try {
      const value = JSON.parse(localStorage.getItem(STORE_KEY) || 'null') as Saved | null;
      return value && value.key === key ? value : null;
    } catch {
      return null;
    }
  }

  private store(saved: Saved): void {
    if (!this.persist) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(saved));
    } catch {
      /* storage full: the weather still shows, it just isn't kept for offline use */
    }
  }
}
