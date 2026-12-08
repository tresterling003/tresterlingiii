import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitHint, layoutsInUse, shapeAdvice } from '../../src/admin/sizes';
import { clockConfig, effectivePosition, fillsArea, pictureArea, rgba, shapeName } from '../../src/shared/clock';
import type { Screen, Settings } from '../../src/shared/types';
import { fetchReading, formatTemp, iconFor, lookupPoint } from '../../src/shared/weather';

describe('clock box settings', () => {
  it('fills in defaults for content saved before the box existed', () => {
    const cfg = clockConfig({});
    expect(cfg).toMatchObject({
      showTime: true,
      showDate: true,
      showWeather: true,
      position: 'panel',
      size: 'medium',
      arrangement: 'row',
      bgColor: '#000000',
      bgOpacity: 60,
      textColor: '#FFFFFF',
      shape: 'rounded',
      panelSide: 'right',
      weatherLat: null,
      tempUnit: 'F',
    });
  });

  it('ignores bad values instead of breaking the TV', () => {
    const cfg = clockConfig({
      clock_position: 'middle' as never,
      clock_bg_color: 'red',
      clock_bg_opacity: 250,
      temp_unit: 'K' as never,
    });
    expect(cfg.position).toBe('panel');
    expect(cfg.bgColor).toBe('#000000');
    expect(cfg.bgOpacity).toBe(100);
    expect(cfg.tempUnit).toBe('F');
  });

  it('puts "in the side panel" at the top right on full-screen TVs', () => {
    const cfg = clockConfig({ clock_position: 'panel' });
    expect(effectivePosition(cfg, 'dashboard')).toBe('panel');
    expect(effectivePosition(cfg, 'fullscreen')).toBe('top-right');
    expect(effectivePosition(cfg, 'frame')).toBe('panel');
    expect(effectivePosition(clockConfig({ clock_position: 'bottom-left' }), 'dashboard')).toBe('bottom-left');
  });

  it('turns a color and strength into rgba', () => {
    expect(rgba('#FF8000', 60)).toBe('rgba(255, 128, 0, 0.6)');
  });
});

describe('picture sizes', () => {
  it('knows the picture space for each layout', () => {
    expect(pictureArea('dashboard', false)).toEqual({ width: 1392, height: 1080 });
    expect(pictureArea('dashboard', true)).toEqual({ width: 1392, height: 1008 });
    expect(pictureArea('fullscreen', false)).toEqual({ width: 1920, height: 1080 });
    // The frame layout keeps a 16:9 window whether or not the messages scroll.
    expect(pictureArea('frame', false)).toEqual({ width: 1536, height: 864 });
    expect(pictureArea('frame', true)).toEqual({ width: 1536, height: 864 });
  });

  it('fills the space when the shape is close, with or without the scrolling messages', () => {
    for (const ticker of [false, true]) {
      expect(fillsArea(1392, 1080, pictureArea('dashboard', ticker))).toBe(true);
      expect(fillsArea(1920, 1080, pictureArea('fullscreen', ticker))).toBe(true);
    }
    expect(fillsArea(1920, 1080, pictureArea('dashboard', false))).toBe(false); // the old "squished" case
    expect(fillsArea(1080, 1920, pictureArea('fullscreen', false))).toBe(false);
    expect(fillsArea(1920, 1080, pictureArea('frame', true))).toBe(true);
  });

  it('names common shapes', () => {
    expect(shapeName(1920, 1080)).toBe('16:9 (wide)');
    expect(shapeName(3024, 4032)).toBe('3:4 (tall)');
    expect(shapeName(1392, 1080)).toBe('1.29:1');
  });

  it('explains a wide picture on a sidebar TV, and says nothing when it fits', () => {
    const advice = shapeAdvice(1920, 1080, ['dashboard']);
    expect(advice).toContain('1392 × 1080 px');
    expect(advice).toContain('above and below');
    expect(shapeAdvice(1392, 1080, ['dashboard'])).toBeNull();
    expect(shapeAdvice(810, 1080, ['fullscreen'])).toContain('on the sides');
    expect(fitHint(1392, 1080, ['dashboard'])).toContain('right shape');
    expect(fitHint(1920, 1080, ['dashboard'])).toContain('trims the left and right');
  });

  it('works out which layouts the TVs use', () => {
    const settings = { layout: 'dashboard' } as Settings;
    const tv = (layout: Screen['layout']) => ({ layout }) as Screen;
    expect(layoutsInUse(settings, [])).toEqual(['dashboard']);
    expect(layoutsInUse(settings, [tv(null), tv('fullscreen')])).toEqual(['dashboard', 'fullscreen']);
    expect(layoutsInUse(settings, [tv('fullscreen')])).toEqual(['fullscreen']);
    expect(layoutsInUse(settings, [tv('frame'), tv(null)])).toEqual(['dashboard', 'frame']);
  });
});

describe('weather', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('picks an icon from the forecast words', () => {
    expect(iconFor('Sunny', true)).toBe('sun');
    expect(iconFor('Mostly Clear', false)).toBe('moon');
    expect(iconFor('Partly Cloudy', true)).toBe('partly-day');
    expect(iconFor('Mostly Cloudy', false)).toBe('partly-night');
    expect(iconFor('Cloudy', true)).toBe('cloud');
    expect(iconFor('Chance Rain Showers', true)).toBe('rain');
    expect(iconFor('Slight Chance Showers And Thunderstorms', true)).toBe('storm');
    expect(iconFor('Light Snow Likely', false)).toBe('snow');
    expect(iconFor('Patchy Fog', true)).toBe('fog');
    expect(iconFor('Breezy', true)).toBe('wind');
  });

  it('shows whole degrees in F or C', () => {
    expect(formatTemp(72.4, 'F')).toBe('72°');
    expect(formatTemp(32, 'C')).toBe('0°');
    expect(formatTemp(98.6, 'C')).toBe('37°');
  });

  it('reads the forecast for the hour it is now', async () => {
    const pointJson = {
      properties: {
        forecastHourly: 'https://api.weather.gov/gridpoints/FWD/89,104/forecast/hourly',
        relativeLocation: { properties: { city: 'Dallas', state: 'TX' } },
      },
    };
    const hourlyJson = {
      properties: {
        periods: [
          { startTime: '2026-12-07T19:00:00-06:00', endTime: '2026-12-07T20:00:00-06:00', isDaytime: false, temperature: 48, temperatureUnit: 'F', shortForecast: 'Mostly Clear' },
          { startTime: '2026-12-07T20:00:00-06:00', endTime: '2026-12-07T21:00:00-06:00', isDaytime: false, temperature: 46, temperatureUnit: 'F', shortForecast: 'Cloudy' },
        ],
      },
    };
    const fetchMock = vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (url.includes('/points/') ? pointJson : hourlyJson) }));
    vi.stubGlobal('fetch', fetchMock);

    const point = await lookupPoint(32.77671234, -96.797);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.weather.gov/points/32.7767,-96.797');
    expect(point).toEqual({ forecastUrl: pointJson.properties.forecastHourly, place: 'Dallas, TX' });

    const reading = await fetchReading(point.forecastUrl, Date.parse('2026-12-07T20:30:00-06:00'));
    expect(reading).toMatchObject({ tempF: 46, text: 'Cloudy', icon: 'cloud' });
  });

  it('refuses forecast addresses that are not the weather service', async () => {
    await expect(fetchReading('https://example.com/forecast', Date.now())).rejects.toThrow('not a weather service address');
  });
});
