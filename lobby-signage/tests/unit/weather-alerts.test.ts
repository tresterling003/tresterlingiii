import { describe, expect, it } from 'vitest';
import { alertLevel, readAlerts, shortArea, stillActive, untilLabel } from '../../src/shared/weather-alerts';

const NOW = Date.parse('2026-05-01T22:00:00Z'); // 5:00 PM in Texas
const at = (min: number) => new Date(NOW + min * 60_000).toISOString();
const feature = (event: string, min: number, extra: Record<string, unknown> = {}) => ({
  properties: {
    id: `${event}-${min}`,
    event,
    status: 'Actual',
    messageType: 'Alert',
    severity: 'Severe',
    areaDesc: 'Dallas, TX',
    expires: at(min),
    ends: at(min),
    ...extra,
  },
});

describe('weather warnings', () => {
  it('sorts the levels', () => {
    expect(alertLevel('Tornado Warning')).toBe('takeover');
    expect(alertLevel('Blizzard Warning', 'Extreme')).toBe('takeover');
    expect(alertLevel('Severe Thunderstorm Warning', 'Severe')).toBe('warning');
    expect(alertLevel('Flood Watch', 'Moderate')).toBe('watch');
    expect(alertLevel('Heat Advisory')).toBe('watch');
  });

  it('keeps warnings only by default, most serious first, one per kind', () => {
    const data = {
      features: [
        feature('Flood Watch', 300),
        feature('Severe Thunderstorm Warning', 30),
        feature('Severe Thunderstorm Warning', 50),
        feature('Tornado Warning', 20, {
          instruction:
            'TAKE COVER NOW! Move to a basement or an interior room on the lowest floor. Avoid windows. If you are outdoors, in a mobile home, or in a vehicle, move to the closest substantial shelter.',
        }),
        feature('Hazardous Weather Outlook', 600),
        feature('Severe Thunderstorm Warning', -5),
        feature('Tornado Warning', 40, { status: 'Test' }),
      ],
    };
    const list = readAlerts(data, 'warnings', NOW);
    expect(list.map((a) => [a.event, a.level])).toEqual([
      ['Tornado Warning', 'takeover'],
      ['Severe Thunderstorm Warning', 'warning'],
    ]);
    expect(list[1].ends).toBe(NOW + 50 * 60_000);
    expect(list[0].advice).toBe('TAKE COVER NOW! Move to a basement or an interior room on the lowest floor. Avoid windows.');
    expect(readAlerts(data, 'all', NOW).map((a) => a.event)).toContain('Flood Watch');
    expect(readAlerts(data, 'off', NOW)).toEqual([]);
    expect(readAlerts({ nope: true }, 'warnings', NOW)).toEqual([]);
    expect(readAlerts(null, 'warnings', NOW)).toEqual([]);
  });

  it('drops alerts once they end', () => {
    const list = readAlerts({ features: [feature('Severe Thunderstorm Warning', 10)] }, 'warnings', NOW);
    expect(stillActive(list, NOW + 5 * 60_000)).toHaveLength(1);
    expect(stillActive(list, NOW + 11 * 60_000)).toHaveLength(0);
  });

  it('writes short areas and end times', () => {
    expect(shortArea('Dallas, TX; Kaufman, TX; Rockwall, TX; Ellis, TX; Collin, TX')).toBe('Dallas, Kaufman, Rockwall and 2 more');
    expect(shortArea('Dallas, TX')).toBe('Dallas');
    expect(untilLabel(NOW + 45 * 60_000, 'America/Chicago', NOW)).toBe('until 5:45 PM');
    expect(untilLabel(NOW + 14 * 60 * 60_000, 'America/Chicago', NOW)).toBe('until Sat 7:00 AM');
    expect(untilLabel(null, 'America/Chicago', NOW)).toBe('');
  });
});
