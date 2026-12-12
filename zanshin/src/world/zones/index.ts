import type { ZoneId } from '../../types';
import type { Zone, ZoneBuildOpts } from '../zone';
import { buildVillage } from './village';
import { buildDesert } from './desert';
import { buildFalls } from './falls';
import { buildRain } from './rain';

export const ZONE_BUILDERS: Record<ZoneId, (o: ZoneBuildOpts) => Zone> = {
  village: buildVillage,
  desert: buildDesert,
  falls: buildFalls,
  rain: buildRain,
};

export const ZONE_INFO: Record<ZoneId, { name: string; levels: string; desc: string; color: string }> = {
  village: { name: 'Sakuramori', levels: 'Lv 1–7', desc: 'Your home village of the Lantern Order, under the Guardian Overlook.', color: '#6cc04e' },
  desert: { name: 'Sunscar Canyon', levels: 'Lv 7–13', desc: 'Sand villages in a red-rock canyon, ruled by the raider Zaruk.', color: '#e8a860' },
  falls: { name: 'Mirror Falls', levels: 'Lv 13–19', desc: 'A sacred lake ringed by waterfalls. Something sleeps beneath it.', color: '#3fa0d8' },
  rain: { name: 'Rainspire', levels: 'Lv 18–26', desc: 'A city of endless rain and neon, home of the Hollow Syndicate.', color: '#9b7bff' },
};
