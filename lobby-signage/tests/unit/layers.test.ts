import { describe, expect, it } from 'vitest';
import { readDesign, templateInfo, textSlideName, textSlideReady } from '../../src/shared/design';
import {
  creditLines,
  creditsMs,
  editLayers,
  LAYER_ANIMS,
  LAYER_PRESETS,
  MAX_LAYER_TEXT,
  MAX_LAYERS,
  readLayers,
  toLayer,
} from '../../src/shared/layers';

describe('text on top', () => {
  it('fills in defaults for a bare text box', () => {
    expect(toLayer({ text: 'GO' }, 3)).toEqual({
      id: 'l3',
      text: 'GO',
      style: 'title',
      anim: 'fade',
      pos: 'bl',
      size: 100,
      delay: 0,
      box: 'none',
      color: '',
      box_color: '',
      font: '',
      speed: 'normal',
    });
    expect(toLayer({ text: 'GO', speed: 'fast' }, 0)?.speed).toBe('fast');
    expect(toLayer({ text: 'GO', speed: 'warp' }, 0)?.speed).toBe('normal');
  });

  it('ignores bad values instead of breaking the TV', () => {
    const l = toLayer(
      {
        id: '<script>',
        text: 'a\r\nb',
        style: 'huge',
        anim: 'explode',
        pos: 'middle',
        size: 9000,
        delay: -4,
        box: 'neon',
        color: 'red',
        box_color: '#12',
        font: 'comic-sans',
      },
      0,
    )!;
    expect(l).toMatchObject({
      id: 'l0',
      text: 'a\nb',
      style: 'title',
      anim: 'fade',
      pos: 'bl',
      size: 250,
      delay: 0,
      box: 'none',
      color: '',
      box_color: '',
      font: '',
    });
    expect(toLayer({ text: 'x', size: 33, delay: 2.26 }, 0)).toMatchObject({ size: 50, delay: 2.3 });
    expect(toLayer({ text: 'x', color: '#ffb81c', font: 'graduate' }, 0)).toMatchObject({ color: '#ffb81c', font: 'graduate' });
    expect(toLayer({ text: 'x'.repeat(MAX_LAYER_TEXT + 50) }, 0)!.text).toHaveLength(MAX_LAYER_TEXT);
    expect(toLayer('text', 0)).toBeNull();
    expect(toLayer(['text'], 0)).toBeNull();
    expect(toLayer(null, 0)).toBeNull();
  });

  it('the TV skips empty boxes; the editor keeps them', () => {
    const design = { layers: [{ text: '  ' }, { text: 'Hello' }, 'junk', { text: '' }] };
    expect(readLayers(design).map((l) => l.text)).toEqual(['Hello']);
    expect(editLayers(design)).toHaveLength(3);
    expect(readLayers({})).toEqual([]);
    expect(readLayers({ layers: 'nope' })).toEqual([]);
    expect(readLayers(null)).toEqual([]);
    expect(readLayers([{ text: 'x' }])).toEqual([]);
  });

  it(`shows at most ${MAX_LAYERS} boxes`, () => {
    const design = { layers: Array.from({ length: 10 }, (_, i) => ({ text: `Line ${i}` })) };
    expect(readLayers(design)).toHaveLength(MAX_LAYERS);
    expect(editLayers(design)).toHaveLength(MAX_LAYERS);
  });

  it('every preset is a valid box with words in it', () => {
    for (const preset of LAYER_PRESETS) {
      const l = toLayer({ ...preset.layer, id: 'p1' }, 0)!;
      expect(l).toEqual({ ...preset.layer, id: 'p1' });
      expect(l.text.trim()).not.toBe('');
    }
    const anims = LAYER_ANIMS.map((a) => a.id);
    for (const id of ['fade', 'liquid', 'credits', 'ticker', 'type', 'words', 'stack']) expect(anims).toContain(id);
  });

  it('reads end credits: headings, names and gaps', () => {
    expect(creditLines('Coaches:\n Coach Lee \n\nSeniors:\nAva\n:')).toEqual([
      { kind: 'head', text: 'Coaches' },
      { kind: 'name', text: 'Coach Lee' },
      { kind: 'gap', text: '' },
      { kind: 'head', text: 'Seniors' },
      { kind: 'name', text: 'Ava' },
      { kind: 'name', text: ':' },
    ]);
  });

  it('rolls the credits for the rest of the slide, never faster than 6 seconds', () => {
    expect(creditsMs(20000, 2)).toBe(18000);
    expect(creditsMs(8000, 5)).toBe(6000);
  });
});

describe('campaign-style templates', () => {
  it('know what they need before saving', () => {
    expect(textSlideReady({ template: 'bigtype', title: '', body: '', design: {} }, '2026-12-08')).toBe(false);
    expect(textSlideReady({ template: 'bigtype', title: 'PACK THE GYM', body: '', design: {} }, '2026-12-08')).toBe(true);
    expect(textSlideReady({ template: 'spotlight', title: 'Ava Smith', body: '', design: {} }, '2026-12-08')).toBe(true);
    expect(textSlideReady({ template: 'score', title: '', body: '', design: { away: 'Wildcats', home_score: '56' } }, '2026-12-08')).toBe(false);
    expect(
      textSlideReady({ template: 'score', title: '', body: '', design: { away: 'Wildcats', home_score: '56', away_score: '48' } }, '2026-12-08'),
    ).toBe(true);
  });

  it('name a final score slide by its result', () => {
    expect(
      textSlideName({ template: 'score', title: '', body: '', design: { home: 'Raiders', away: 'Wildcats', home_score: '56', away_score: '48' } }),
    ).toBe('Raiders 56–48 Wildcats');
  });

  it('have their own look: no busy patterns, sensible defaults', () => {
    for (const id of ['bigtype', 'spotlight', 'score', 'minimal'] as const) {
      expect(templateInfo(id).id).toBe(id);
      expect(readDesign({ pattern: 'stripes' }, id).pattern).toBe('none');
    }
    expect(readDesign({}, 'bigtype')).toMatchObject({ background: 'dark', align: 'left', caps: true });
    expect(readDesign({ align: 'right' }, 'minimal')).toMatchObject({ background: 'light', align: 'center' });
    expect(readDesign({}, 'spotlight').kicker).toBe('Athlete of the Week');
    expect(readDesign({ home_score: '123456' }, 'score').homeScore).toBe('1234');
  });
});
