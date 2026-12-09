/* Messages & Alerts: automatic weather warnings from the National Weather Service. */
import { CloudLightning } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { fetchActiveAlerts } from '../../shared/weather';
import { readAlerts, untilLabel, type WeatherAlert } from '../../shared/weather-alerts';
import type { WeatherAlertMode } from '../../shared/types';
import { saveSettings } from '../api';
import { useApp } from '../App';
import { Segmented, useFeedback } from '../ui';

export function WeatherAlertSettings() {
  const { settings, setSettings } = useApp();
  const { toast, fail } = useFeedback();
  const mode: WeatherAlertMode = settings.weather_alerts ?? 'warnings';
  const hasPlace = settings.weather_lat !== null && settings.weather_lon !== null;
  const [now, setNow] = useState<{ alerts: WeatherAlert[] } | { error: true } | null>(null);

  const check = useCallback(async () => {
    if (!hasPlace || mode === 'off') return setNow(null);
    try {
      const data = await fetchActiveAlerts(settings.weather_lat!, settings.weather_lon!);
      setNow({ alerts: readAlerts(data, mode, Date.now()) });
    } catch {
      setNow({ error: true });
    }
  }, [hasPlace, mode, settings.weather_lat, settings.weather_lon]);

  useEffect(() => {
    void check();
  }, [check]);

  const change = async (value: WeatherAlertMode) => {
    try {
      setSettings(await saveSettings({ weather_alerts: value }));
      toast(value === 'off' ? 'Weather warnings are off.' : 'Saved. The TVs check every few minutes.');
    } catch (e) {
      fail(e);
    }
  };

  return (
    <>
      <p className="muted">
        The TVs check the National Weather Service every few minutes. A warning shows as a red bar over the slides. A tornado warning fills every
        screen until it ends. Nobody has to be here to turn it on.
      </p>
      <Segmented<WeatherAlertMode>
        label="Weather warnings on the TVs"
        value={mode}
        onChange={(v) => void change(v)}
        options={[
          { value: 'warnings', label: 'Warnings' },
          { value: 'all', label: 'Warnings, watches & advisories' },
          { value: 'off', label: 'Off' },
        ]}
      />
      {!hasPlace ? (
        <p className="note">
          Set your town under <a href="#/look">Look & Logo → Clock, date & weather</a> first. The warnings are for that place.
        </p>
      ) : mode === 'off' ? null : (
        <div className="wx-now">
          <CloudLightning size={20} aria-hidden />
          <div>
            <strong>{settings.weather_place || 'Your weather place'}</strong>
            {!now ? (
              <span className="muted"> · checking…</span>
            ) : 'error' in now ? (
              <span className="muted"> · couldn't reach the weather service just now.</span>
            ) : now.alerts.length === 0 ? (
              <span className="muted"> · nothing in effect right now.</span>
            ) : (
              <ul className="plain-list">
                {now.alerts.map((a) => (
                  <li key={a.id} className={`wx-item ${a.level}`}>
                    <strong>{a.event}</strong> {untilLabel(a.ends, settings.timezone, Date.now())}
                    {a.level === 'takeover' ? ' · filling the TVs' : ' · showing on the TVs'}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
