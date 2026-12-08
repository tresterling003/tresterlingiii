import { describe, expect, it } from 'vitest';
import { normalizeHex } from '../../src/admin/ui';
import { brandColors, contrast, LIGHT_BG, textOn } from '../../src/display/brand';
import { slideColors } from '../../src/display/text-slide';
import { countdownDays, readDesign, TEMPLATES, textSlideName, textSlideReady } from '../../src/shared/design';
import { bodyFont, headingFont } from '../../src/shared/fonts';
import { findIcon, ICONS, iconMarkup } from '../../src/shared/icons';

describe('slide designs', () => {
  it('fills in the template defaults when nothing is saved', () => {
    const game = readDesign({}, 'game');
    expect(game).toMatchObject({ kicker: 'Game Day', icon: 'basketball', logo: true, align: 'left', background: 'team' });
    expect(readDesign(null, 'poster')).toMatchObject({ background: 'photo', dim: 45 });
    expect(readDesign(undefined, undefined)).toMatchObject({ pattern: 'stripes', background: 'team', align: 'left' });
  });

  it('ignores bad values instead of breaking the TV', () => {
    const d = readDesign(
      {
        icon: 'not-an-icon',
        align: 'sideways',
        bg: 'abc; drop table',
        background: 'neon',
        bg_color: 'red',
        text_color: '#12345',
        accent_color: '#ABCDEF',
        dim: 500,
        pattern: 'plaid',
        font: 'comic-sans',
        caps: 'yes',
        number: '1234567890123456',
        date: 'next friday',
      },
      'classic',
    );
    expect(d).toMatchObject({
      icon: '',
      align: 'left',
      bg: '',
      background: 'team',
      bgColor: '',
      textColor: '',
      accentColor: '#ABCDEF',
      dim: 90,
      pattern: 'none',
      font: '',
      caps: null,
      number: '123456789012',
      date: '',
    });
    expect(readDesign(['a'], 'stat').icon).toBe('trophy');
  });

  it('keeps fixed alignment for templates that have one', () => {
    expect(readDesign({ align: 'left' }, 'center').align).toBe('center');
    expect(readDesign({ align: 'center' }, 'game').align).toBe('left');
    expect(readDesign({ align: 'center' }, 'classic').align).toBe('center');
  });

  it('never shows an icon on a quote', () => {
    expect(readDesign({ icon: 'trophy' }, 'quote').icon).toBe('');
  });

  it('counts the days to the big day', () => {
    expect(countdownDays({ date: '2026-12-25' }, '2026-12-08')).toBe(17);
    expect(countdownDays({ date: '2026-12-08' }, '2026-12-08')).toBe(0);
    expect(countdownDays({ date: '' }, '2026-12-08')).toBeNull();
  });

  it('only shows a slide when it has what it needs', () => {
    const today = '2026-12-08';
    expect(textSlideReady({ title: '', body: '', template: 'classic' }, today)).toBe(false);
    expect(textSlideReady({ title: 'Hi', body: '', template: 'classic' }, today)).toBe(true);
    expect(textSlideReady({ title: '', body: '', template: 'game', design: { away: 'Wildcats' } }, today)).toBe(true);
    expect(textSlideReady({ title: 'District', body: '', template: 'stat' }, today)).toBe(false);
    expect(textSlideReady({ title: '', body: '', template: 'stat', design: { number: '12-2' } }, today)).toBe(true);
    expect(textSlideReady({ title: 'Playoffs', body: '', template: 'countdown', design: { date: '2026-12-20' } }, today)).toBe(true);
    expect(textSlideReady({ title: 'Playoffs', body: '', template: 'countdown', design: { date: '2026-12-01' } }, today)).toBe(false);
    expect(textSlideReady({ title: 'Playoffs', body: '', template: 'countdown' }, today)).toBe(false);
    expect(textSlideReady({ title: 'Coach', body: '', template: 'quote' }, today)).toBe(false);
    // Slides saved before templates existed still show.
    expect(textSlideReady({ title: 'Welcome', body: '' }, today)).toBe(true);
  });

  it('names slides in the admin list', () => {
    expect(textSlideName({ title: '', body: '', template: 'game', design: { home: 'Raiders', away: 'Wildcats' } })).toBe('Raiders vs Wildcats');
    expect(textSlideName({ title: 'District record', body: '', template: 'stat', design: { number: '12-2' } })).toBe('12-2 · District record');
    expect(textSlideName({ title: '', body: '', template: 'center' })).toBe('Centered');
    expect(textSlideName({ title: '', body: 'x'.repeat(60), template: 'quote' })).toMatch(/^“x{46}…”$/);
  });

  it('has an icon for every template default', () => {
    for (const t of TEMPLATES) {
      if (t.defaults.icon) expect(findIcon(t.defaults.icon), t.id).toBeTruthy();
    }
    expect(new Set(ICONS.map((i) => i.id)).size).toBe(ICONS.length);
    expect(iconMarkup('trophy')).toMatch(/^<svg [^>]*viewBox="0 0 24 24"/);
    expect(iconMarkup('nope')).toBe('');
  });
});

describe('fonts', () => {
  it('falls back to the original fonts for unknown values', () => {
    expect(headingFont('graduate').family).toContain('Graduate');
    expect(headingFont('papyrus').id).toBe('barlow-condensed');
    expect(bodyFont(undefined).id).toBe('barlow');
  });
});

describe('colors', () => {
  it('reads typed color codes', () => {
    expect(normalizeHex('#0b1f3a')).toBe('#0B1F3A');
    expect(normalizeHex(' ffb81c ')).toBe('#FFB81C');
    expect(normalizeHex('#fff')).toBe('#FFFFFF');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('blue')).toBeNull();
  });

  it('picks readable text on any background', () => {
    expect(textOn('#ffffff')).toBe('#0b0f19');
    expect(textOn('#0b1f3a')).toBe('#ffffff');
    expect(textOn('#ffb81c')).toBe('#0b0f19');
  });

  it('keeps highlights readable on light panels and slides', () => {
    const c = brandColors({ primary_color: '#0b1f3a', secondary_color: '#1d4e89', accent_color: '#ffe600' });
    expect(contrast(c.hiOnLight, LIGHT_BG)).toBeGreaterThanOrEqual(3);
    const light = slideColors(readDesign({ background: 'light' }, 'classic'), {
      primary_color: '#0b1f3a',
      secondary_color: '#1d4e89',
      accent_color: '#ffe600',
    });
    expect(contrast(light.text, LIGHT_BG)).toBeGreaterThan(7);
    expect(contrast(light.hiText, LIGHT_BG)).toBeGreaterThanOrEqual(2.2);
  });

  it('uses your own colors when set', () => {
    const own = slideColors(readDesign({ background: 'solid', bg_color: '#FFFFFF', text_color: '#C8102E', accent_color: '#0B1F3A' }, 'classic'), {});
    expect(own.base).toBe('#FFFFFF');
    expect(own.text).toBe('#C8102E');
    expect(own.hi).toBe('#0B1F3A');
  });
});
