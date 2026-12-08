/*
 * Icons for slides and the admin site. Most come from Lucide (ISC license); a few sports
 * balls are drawn here in the same style (24x24, 2px round strokes).
 * The markup is built only from this fixed list, never from typed-in text.
 */
import {
  AlarmClock,
  Award,
  Ban,
  Bell,
  BicepsFlexed,
  BookOpen,
  Bus,
  Cake,
  CalendarDays,
  Camera,
  ClipboardList,
  Clock,
  CloudLightning,
  CloudRain,
  Crown,
  DoorOpen,
  Drama,
  Dumbbell,
  Flag,
  Flame,
  Footprints,
  Gift,
  Goal,
  GraduationCap,
  Handshake,
  Heart,
  HeartPulse,
  Hourglass,
  Info,
  LandPlot,
  Lightbulb,
  ListChecks,
  Mail,
  MapPin,
  Medal,
  Megaphone,
  Mic,
  Music,
  PartyPopper,
  Phone,
  Pizza,
  QrCode,
  Quote,
  Rocket,
  School,
  Shield,
  Shirt,
  Siren,
  Snowflake,
  Sparkles,
  Star,
  Stethoscope,
  Sun,
  Swords,
  Target,
  Thermometer,
  ThumbsUp,
  Ticket,
  Timer,
  TriangleAlert,
  Trophy,
  Users,
  Utensils,
  Volleyball,
  Waves,
  Zap,
} from 'lucide';

type IconNode = [string, Record<string, string | number>][];

const circle: [string, Record<string, string | number>] = ['circle', { cx: 12, cy: 12, r: 10 }];
const path = (d: string): [string, Record<string, string | number>] => ['path', { d }];

const BASKETBALL: IconNode = [
  circle,
  path('M12 2v20'),
  path('M2 12h20'),
  path('M4.9 4.9C7.5 7.5 8.4 9.6 8.4 12s-.9 4.5-3.5 7.1'),
  path('M19.1 4.9C16.5 7.5 15.6 9.6 15.6 12s.9 4.5 3.5 7.1'),
];
const FOOTBALL: IconNode = [
  ['ellipse', { cx: 12, cy: 12, rx: 10.5, ry: 6, transform: 'rotate(-45 12 12)' }],
  path('M9.6 14.4l4.8-4.8'),
  path('M9.9 12.3l1.8 1.8'),
  path('M11.1 11.1l1.8 1.8'),
  path('M12.3 9.9l1.8 1.8'),
];
const BASEBALL: IconNode = [
  circle,
  path('M5 5.5c1.8 1.6 3 3.9 3 6.5s-1.2 4.9-3 6.5'),
  path('M19 5.5c-1.8 1.6-3 3.9-3 6.5s1.2 4.9 3 6.5'),
  path('M5.6 8.4l2-.7'),
  path('M5.6 15.6l2 .7'),
  path('M18.4 8.4l-2-.7'),
  path('M18.4 15.6l-2 .7'),
];
const SOCCER: IconNode = [
  circle,
  path('M12 8.8l3.04 2.21-1.16 3.58h-3.76l-1.16-3.58z'),
  path('M12 8.8V4.6'),
  path('M15.04 11.01l4.1-1.35'),
  path('M13.88 14.59l2.5 3.45'),
  path('M10.12 14.59l-2.5 3.45'),
  path('M8.96 11.01l-4.1-1.35'),
];
const TENNIS: IconNode = [circle, path('M5.6 4.3a10 10 0 0 1 0 15.4'), path('M18.4 4.3a10 10 0 0 0 0 15.4')];

export interface IconChoice {
  id: string;
  label: string;
  group: 'Sports' | 'Events' | 'Info' | 'Weather' | 'Fun';
  node: IconNode;
}

const n = (icon: unknown) => icon as IconNode;

export const ICONS: IconChoice[] = [
  { id: 'basketball', label: 'Basketball', group: 'Sports', node: BASKETBALL },
  { id: 'football', label: 'Football', group: 'Sports', node: FOOTBALL },
  { id: 'baseball', label: 'Baseball / softball', group: 'Sports', node: BASEBALL },
  { id: 'soccer', label: 'Soccer', group: 'Sports', node: SOCCER },
  { id: 'volleyball', label: 'Volleyball', group: 'Sports', node: n(Volleyball) },
  { id: 'tennis', label: 'Tennis', group: 'Sports', node: TENNIS },
  { id: 'track', label: 'Track & cross country', group: 'Sports', node: n(Footprints) },
  { id: 'swim', label: 'Swimming', group: 'Sports', node: n(Waves) },
  { id: 'golf', label: 'Golf', group: 'Sports', node: n(LandPlot) },
  { id: 'weights', label: 'Powerlifting', group: 'Sports', node: n(Dumbbell) },
  { id: 'strong', label: 'Strength', group: 'Sports', node: n(BicepsFlexed) },
  { id: 'cheer', label: 'Cheer', group: 'Sports', node: n(Megaphone) },
  { id: 'band', label: 'Band', group: 'Sports', node: n(Music) },
  { id: 'trophy', label: 'Trophy', group: 'Sports', node: n(Trophy) },
  { id: 'medal', label: 'Medal', group: 'Sports', node: n(Medal) },
  { id: 'award', label: 'Award', group: 'Sports', node: n(Award) },
  { id: 'timer', label: 'Stopwatch', group: 'Sports', node: n(Timer) },
  { id: 'target', label: 'Target', group: 'Sports', node: n(Target) },
  { id: 'goal', label: 'Goal', group: 'Sports', node: n(Goal) },
  { id: 'rivalry', label: 'Rivalry', group: 'Sports', node: n(Swords) },
  { id: 'shield', label: 'Shield', group: 'Sports', node: n(Shield) },
  { id: 'crown', label: 'Crown', group: 'Sports', node: n(Crown) },
  { id: 'flag', label: 'Flag', group: 'Sports', node: n(Flag) },

  { id: 'calendar', label: 'Calendar', group: 'Events', node: n(CalendarDays) },
  { id: 'clock', label: 'Clock', group: 'Events', node: n(Clock) },
  { id: 'alarm', label: 'Alarm clock', group: 'Events', node: n(AlarmClock) },
  { id: 'hourglass', label: 'Hourglass', group: 'Events', node: n(Hourglass) },
  { id: 'pin', label: 'Location', group: 'Events', node: n(MapPin) },
  { id: 'bus', label: 'Bus', group: 'Events', node: n(Bus) },
  { id: 'ticket', label: 'Tickets', group: 'Events', node: n(Ticket) },
  { id: 'party', label: 'Celebration', group: 'Events', node: n(PartyPopper) },
  { id: 'gift', label: 'Gift', group: 'Events', node: n(Gift) },
  { id: 'cake', label: 'Birthday', group: 'Events', node: n(Cake) },
  { id: 'camera', label: 'Photos', group: 'Events', node: n(Camera) },
  { id: 'mic', label: 'Microphone', group: 'Events', node: n(Mic) },
  { id: 'theater', label: 'Theater', group: 'Events', node: n(Drama) },
  { id: 'graduation', label: 'Graduation', group: 'Events', node: n(GraduationCap) },
  { id: 'school', label: 'School', group: 'Events', node: n(School) },
  { id: 'book', label: 'Study hall', group: 'Events', node: n(BookOpen) },
  { id: 'food', label: 'Food', group: 'Events', node: n(Utensils) },
  { id: 'pizza', label: 'Pizza', group: 'Events', node: n(Pizza) },
  { id: 'shirt', label: 'Spirit wear', group: 'Events', node: n(Shirt) },
  { id: 'team', label: 'Team', group: 'Events', node: n(Users) },
  { id: 'handshake', label: 'Sportsmanship', group: 'Events', node: n(Handshake) },

  { id: 'megaphone', label: 'Announcement', group: 'Info', node: n(Megaphone) },
  { id: 'bell', label: 'Reminder', group: 'Info', node: n(Bell) },
  { id: 'info', label: 'Info', group: 'Info', node: n(Info) },
  { id: 'warning', label: 'Warning', group: 'Info', node: n(TriangleAlert) },
  { id: 'siren', label: 'Urgent', group: 'Info', node: n(Siren) },
  { id: 'ban', label: 'Not allowed', group: 'Info', node: n(Ban) },
  { id: 'clipboard', label: 'Sign-up', group: 'Info', node: n(ClipboardList) },
  { id: 'checklist', label: 'Checklist', group: 'Info', node: n(ListChecks) },
  { id: 'door', label: 'Doors open', group: 'Info', node: n(DoorOpen) },
  { id: 'physical', label: 'Physicals', group: 'Info', node: n(Stethoscope) },
  { id: 'health', label: 'Health', group: 'Info', node: n(HeartPulse) },
  { id: 'idea', label: 'Tip', group: 'Info', node: n(Lightbulb) },
  { id: 'phone', label: 'Phone', group: 'Info', node: n(Phone) },
  { id: 'mail', label: 'Email', group: 'Info', node: n(Mail) },
  { id: 'qr', label: 'QR code', group: 'Info', node: n(QrCode) },
  { id: 'quote', label: 'Quote', group: 'Info', node: n(Quote) },

  { id: 'sun', label: 'Sunny', group: 'Weather', node: n(Sun) },
  { id: 'rain', label: 'Rain', group: 'Weather', node: n(CloudRain) },
  { id: 'storm', label: 'Storm', group: 'Weather', node: n(CloudLightning) },
  { id: 'snow', label: 'Snow / ice', group: 'Weather', node: n(Snowflake) },
  { id: 'heat', label: 'Heat', group: 'Weather', node: n(Thermometer) },

  { id: 'star', label: 'Star', group: 'Fun', node: n(Star) },
  { id: 'flame', label: 'On fire', group: 'Fun', node: n(Flame) },
  { id: 'zap', label: 'Lightning', group: 'Fun', node: n(Zap) },
  { id: 'sparkles', label: 'Sparkles', group: 'Fun', node: n(Sparkles) },
  { id: 'rocket', label: 'Rocket', group: 'Fun', node: n(Rocket) },
  { id: 'thumbs-up', label: 'Thumbs up', group: 'Fun', node: n(ThumbsUp) },
  { id: 'heart', label: 'Heart', group: 'Fun', node: n(Heart) },
];

const BY_ID: Record<string, IconChoice> = {};
for (const icon of ICONS) BY_ID[icon.id] = icon;

export function findIcon(id: unknown): IconChoice | null {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(BY_ID, id) ? BY_ID[id] : null;
}

const escapeAttr = (v: string | number) => String(v).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** SVG markup for an icon (uses currentColor), or '' for an unknown id. */
export function iconMarkup(id: unknown, strokeWidth = 2): string {
  const icon = findIcon(id);
  if (!icon) return '';
  const parts = icon.node
    .map(([tag, attrs]) => {
      const list = Object.keys(attrs)
        .filter((k) => k !== 'key')
        .map((k) => `${k}="${escapeAttr(attrs[k])}"`)
        .join(' ');
      return `<${tag} ${list}/>`;
    })
    .join('');
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${parts}</svg>`;
}
