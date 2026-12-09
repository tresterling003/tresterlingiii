/* My Account: phone notifications when a TV goes offline or comes back, and for weather warnings. */
import { Bell, BellOff, Send, Smartphone, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { timeAgo } from '../../shared/time';
import type { PushDevice } from '../../shared/types';
import { FriendlyError, listMyDevices, pushPublicKey, removeDevice, savePushDevice, sendTestNotification, updateDevice } from '../api';
import { Button, IconButton, Toggle, useFeedback } from '../ui';

type Support = 'ok' | 'ios-install' | 'unsupported';

function support(): Support {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  if (ios && !standalone) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

/** "iPhone", "Android phone", "Mac (Chrome)"… so people can tell their devices apart. */
function deviceName(): string {
  const ua = navigator.userAgent;
  const device = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
      ? 'iPad'
      : /Android/.test(ua)
        ? /Mobile/.test(ua)
          ? 'Android phone'
          : 'Android tablet'
        : /CrOS/.test(ua)
          ? 'Chromebook'
          : /Windows/.test(ua)
            ? 'Windows computer'
            : /Macintosh/.test(ua)
              ? 'Mac'
              : 'Computer';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return browser && !/iPhone|iPad/.test(device) ? `${device} (${browser})` : device;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + '==='.slice((base64url.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
  return navigator.serviceWorker.ready;
}

/** The browser's own part (its push service), with a message people can act on when it says no. */
async function browserSubscription(key: string): Promise<PushSubscription> {
  try {
    const reg = await registration();
    return (
      (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }))
    );
  } catch (e) {
    throw new FriendlyError(
      'This browser couldn’t set up notifications.',
      'Private or incognito windows can’t get notifications. Open Lobby TV in a normal window (on iPhone, from the Home Screen icon) and try again.' +
        (e instanceof Error && e.message ? ` (${e.message})` : ''),
    );
  }
}

export function Notifications() {
  const { toast, fail, confirm } = useFeedback();
  const [devices, setDevices] = useState<PushDevice[] | null>(null);
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(() => 'Notification' in window && Notification.permission === 'denied');
  const can = support();

  const load = useCallback(async () => {
    try {
      setDevices(await listMyDevices());
      if (can === 'ok') {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        setThisEndpoint(sub?.endpoint ?? null);
      }
    } catch (e) {
      fail(e);
    }
  }, [can, fail]);

  useEffect(() => {
    void load();
  }, [load]);

  const here = devices?.find((d) => d.endpoint === thisEndpoint) ?? null;

  const turnOn = async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setDenied(permission === 'denied');
        toast(
          'Notifications were not allowed.',
          'error',
          permission === 'denied' ? 'Allow them in this browser’s settings for this website, then try again.' : undefined,
        );
        return;
      }
      setDenied(false);
      const sub = await browserSubscription(await pushPublicKey());
      await savePushDevice(sub.toJSON(), deviceName());
      setThisEndpoint(sub.endpoint);
      await load();
      try {
        await sendTestNotification();
        toast('Notifications are on. A test notification is on its way.');
      } catch {
        toast('Notifications are on.');
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (device: PushDevice) => {
    const ok = await confirm({
      title: `Stop notifications on “${device.device || 'this device'}”?`,
      message: 'You can turn them on again any time.',
      confirm: 'Stop notifications',
    });
    if (!ok) return;
    try {
      await removeDevice(device.id);
      if (device.endpoint === thisEndpoint) {
        const reg = await navigator.serviceWorker.getRegistration('/');
        await (await reg?.pushManager.getSubscription())?.unsubscribe();
        setThisEndpoint(null);
      }
      toast('Notifications stopped.');
      void load();
    } catch (e) {
      fail(e);
    }
  };

  const change = async (device: PushDevice, patch: Partial<Pick<PushDevice, 'notify_screens' | 'notify_weather'>>) => {
    setDevices((list) => list?.map((d) => (d.id === device.id ? { ...d, ...patch } : d)) ?? null);
    try {
      await updateDevice(device.id, patch);
    } catch (e) {
      fail(e);
      void load();
    }
  };

  const test = async () => {
    try {
      const sent = await sendTestNotification();
      toast(sent ? 'Test sent. It should arrive in a few seconds.' : 'No devices to send to yet.');
    } catch (e) {
      fail(e);
    }
  };

  return (
    <>
      <p className="muted">
        Get a notification on your phone when a TV goes offline (no check-in for 5 minutes) or comes back, and when a weather warning starts. Between
        10 PM and 6 AM nobody is woken up: a TV that is still offline at 6 AM is reported then.
      </p>

      {can === 'ios-install' ? (
        <div className="note">
          <Smartphone size={20} aria-hidden />
          <span>
            <strong>On iPhone and iPad, add Lobby TV to your Home Screen first.</strong> In Safari, tap the Share button, then{' '}
            <em>Add to Home Screen</em>. Open Lobby TV from the new icon, come back to My Account and turn notifications on there.
          </span>
        </div>
      ) : can === 'unsupported' ? (
        <p className="note">This browser can’t show notifications. Try Chrome, Edge, Firefox or Safari on a phone or computer.</p>
      ) : here ? (
        <div className="push-here on">
          <Bell size={20} aria-hidden />
          <span>
            <strong>Notifications are on for this {/phone|iPhone|Android/.test(here.device) ? 'phone' : 'device'}.</strong>
          </span>
          <Button icon={<Send size={18} />} onClick={test}>
            Send a test
          </Button>
        </div>
      ) : (
        <div className="push-here">
          <BellOff size={20} aria-hidden />
          <span>
            {denied
              ? 'Notifications are blocked in this browser’s settings for this website. Allow them there, then tap the button.'
              : 'Notifications are off on this device.'}
          </span>
          <Button variant="primary" icon={<Bell size={18} />} busy={busy} onClick={turnOn}>
            Turn on notifications
          </Button>
        </div>
      )}

      {devices && devices.length > 0 && (
        <ul className="plain-list push-devices">
          {devices.map((d) => (
            <li key={d.id}>
              <div className="push-device-head">
                <strong>
                  {d.device || 'Device'}
                  {d.endpoint === thisEndpoint ? ' · this one' : ''}
                </strong>
                <small className="muted">{d.last_sent_at ? `Last notification ${timeAgo(d.last_sent_at)}` : `Added ${timeAgo(d.created_at)}`}</small>
                <IconButton label={`Stop notifications on ${d.device || 'this device'}`} onClick={() => void remove(d)}>
                  <Trash2 size={18} />
                </IconButton>
              </div>
              <div className="push-device-toggles">
                <Toggle checked={d.notify_screens} onChange={(v) => void change(d, { notify_screens: v })} label="TV offline / back online" />
                <Toggle checked={d.notify_weather} onChange={(v) => void change(d, { notify_weather: v })} label="Weather warnings" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
