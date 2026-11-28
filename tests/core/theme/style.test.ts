// Style files (design 006): validation of the look, the canvas and the sections; colours by palette name.
import { describe, expect, it } from 'vitest';
import { BUILTIN_STYLES, validateStyle } from '../../../src/core/theme/style.js';

describe('validateStyle', () => {
  it('accepts every built-in style unchanged', () => {
    for (const s of BUILTIN_STYLES) {
      const r = validateStyle(s);
      expect(r.diagnostics, s.id).toEqual([]);
      expect(r.style).toEqual(s);
    }
  });

  it('rejects non-styles', () => {
    expect(validateStyle(null).style).toBeNull();
    expect(validateStyle({ name: 'x' }).diagnostics[0]?.code).toBe('style.missing-id');
    expect(validateStyle({ id: 'a b' }).style).toBeNull();
  });

  it('drops injected values; reports literal colours and unknown keys', () => {
    const r = validateStyle({
      id: 'evil',
      extends: 'evil',
      look: { font: "x;}</style><script>alert(1)</script>", handDrawn: 140, fillStyle: 'hachure', other: 1 },
      canvas: { background: 'red" onload="x', pad: 'big', grid: '@grid' },
      flowchart: {
        node: { fill: 'url(javascript:x)', stroke: '@ok', fontFamily: '@import url(x)', dash: '4 4;', radius: 4, text: '#ffffff' },
        pagePresets: { p: { label: 'Page', background: '</style>' } },
      },
      sequence: { layout: { gap: 'x', rowH: 40 } },
      palette: { ink: '#000000' },
    });
    expect(r.style).toEqual({
      id: 'evil',
      look: { fillStyle: 'hachure' },
      canvas: { grid: '@grid' },
      flowchart: { node: { stroke: '@ok', radius: 4, text: '#ffffff' }, pagePresets: { p: { label: 'Page' } } },
      sequence: { layout: { rowH: 40 } },
    });
    expect(r.diagnostics.map((d) => [d.code, d.params?.['key']])).toEqual([
      ['style.bad-value', 'extends'], ['style.bad-value', 'look.font'], ['style.bad-value', 'look.handDrawn'], ['style.bad-value', 'look.other'],
      ['theme.bad-value', 'canvas.background'], ['theme.bad-value', 'canvas.pad'],
      ['theme.bad-value', 'flowchart.node.fill'], ['theme.bad-value', 'flowchart.node.fontFamily'], ['theme.bad-value', 'flowchart.node.dash'],
      ['theme.bad-value', 'flowchart.pagePresets.p.background'], ['theme.bad-value', 'sequence.layout.gap'],
      ['style.unknown-key', 'palette'], ['style.literal-colour', 'flowchart.node.text'],
    ]);
  });

  it('a style holds no item presets: an old file\'s are reported and dropped (page presets stay)', () => {
    const r = validateStyle({ id: 'old', flowchart: { node: { radius: 2 }, nodePresets: { core: { fill: '@lime' } }, pagePresets: { p: { pad: 4 } } } });
    expect(r.style).toEqual({ id: 'old', flowchart: { node: { radius: 2 }, pagePresets: { p: { pad: 4 } } } });
    expect(r.diagnostics.map((d) => [d.code, d.params?.['key']])).toEqual([['style.no-presets', 'flowchart.nodePresets']]);
  });
});
