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
      },
      sequence: { layout: { gap: 'x', rowH: 40 } },
      palette: { ink: '#000000' },
    });
    expect(r.style).toEqual({
      id: 'evil',
      look: { fillStyle: 'hachure' },
      canvas: { grid: '@grid' },
      flowchart: { node: { stroke: '@ok', radius: 4, text: '#ffffff' } },
      sequence: { layout: { rowH: 40 } },
    });
    expect(r.diagnostics.map((d) => [d.code, d.params?.['key']])).toEqual([
      ['style.bad-value', 'extends'], ['style.bad-value', 'look.font'], ['style.bad-value', 'look.handDrawn'], ['style.bad-value', 'look.other'],
      ['theme.bad-value', 'canvas.background'], ['theme.bad-value', 'canvas.pad'],
      ['theme.bad-value', 'flowchart.node.fill'], ['theme.bad-value', 'flowchart.node.fontFamily'], ['theme.bad-value', 'flowchart.node.dash'],
      ['theme.bad-value', 'sequence.layout.gap'],
      ['style.unknown-key', 'palette'], ['style.literal-colour', 'flowchart.node.text'],
    ]);
  });

  it('a type section may hold its own look, cleaned as the style\'s', () => {
    const r = validateStyle({ id: 'x', flowchart: { look: { handDrawn: 40, fillStyle: 'dots', font: 'Georgia, serif', handFont: '@import url(x)', size: 3 }, node: { radius: 2 } }, er: { look: 'big' } });
    expect(r.style).toEqual({ id: 'x', flowchart: { node: { radius: 2 }, look: { handDrawn: 40, fillStyle: 'dots', font: 'Georgia, serif' } }, er: {} });
    expect(r.diagnostics.map((d) => d.params?.['key'])).toEqual(['flowchart.look.handFont', 'flowchart.look.size', 'er.look']);
  });

  it('a style holds no presets: an old file\'s item and page presets are reported and dropped', () => {
    const r = validateStyle({ id: 'old', flowchart: { node: { radius: 2 }, nodePresets: { core: { fill: '@lime' } }, pagePresets: { p: { pad: 4 } }, nodeShapes: { cylinder: { fill: '@sky' } } } });
    expect(r.style).toEqual({ id: 'old', flowchart: { node: { radius: 2 } } });
    expect(r.diagnostics.map((d) => [d.code, d.params?.['key']])).toEqual([['style.no-presets', 'flowchart.nodePresets'], ['style.no-presets', 'flowchart.pagePresets'], ['style.no-shapes', 'flowchart.nodeShapes']]);
  });
});
