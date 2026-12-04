// The style editor's simplified style (design 006): a few controls write a style file — radius in Clean's
// proportions, weight and text size multipliers, arrow head and curve — and only the controls that changed.
import { describe, expect, it } from 'vitest';
import { ThemeRegistry } from '../../../src/core/theme/registry.js';
import { validateStyle } from '../../../src/core/theme/style.js';
import { changedControls, styleFileOf, styleModelOf } from '../../../src/core/theme/style-model.js';
import type { StyleFile } from '../../../src/core/theme/types.js';

const reg = new ThemeRegistry();
const clean = reg.style('clean');
const mermaid = reg.style('mermaid');
const head = { id: 'mine', name: 'Mine', extends: 'clean' };

describe('style model', () => {
  it('reads the controls of a style', () => {
    expect(styleModelOf(clean)).toMatchObject({ handDrawn: 0, fillStyle: 'solid', radius: 10, weight: 1, textSize: 1, arrow: 'open', curve: 'curved', items: {} });
    expect(styleModelOf(reg.style('sketch'))).toMatchObject({ handDrawn: 60, fillStyle: 'hachure' });
    expect(styleModelOf(mermaid).radius).toBe(0);
    expect(styleModelOf(mermaid).font).toContain('trebuchet');
  });

  it('an untouched model writes only the head', () => {
    const f = styleFileOf({ start: clean, clean, model: styleModelOf(clean), head });
    expect(f).toEqual({ id: 'mine', name: 'Mine', extends: 'clean' });
    expect(changedControls(styleModelOf(clean), styleModelOf(clean)).size).toBe(0);
  });

  it('radius: every item keeps its radius relative to Clean’s node', () => {
    const m = { ...styleModelOf(clean), radius: 20 };
    const f = styleFileOf({ start: clean, clean, model: m, head }) as unknown as Record<string, Record<string, Record<string, unknown>>>;
    expect(f['flowchart']!['node']!['radius']).toBe(20);
    // Clean's group is 12 for a node of 10, its ER table 18
    expect(f['flowchart']!['group']!['radius']).toBe(24);
    expect(f['er']!['entity']!['radius']).toBe(36);
    // starting from Mermaid (radius 0), the proportions are still Clean's
    const fm = styleFileOf({ start: mermaid, clean, model: { ...styleModelOf(mermaid), radius: 5 }, head: { ...head, extends: 'mermaid' } }) as unknown as Record<string, Record<string, Record<string, unknown>>>;
    expect(fm['flowchart']!['group']!['radius']).toBe(6);
  });

  it('weight and text size multiply the start style’s values', () => {
    const m = { ...styleModelOf(clean), weight: 2, textSize: 1.15 };
    const f = styleFileOf({ start: clean, clean, model: m, head }) as unknown as Record<string, Record<string, Record<string, unknown>>>;
    expect(f['flowchart']!['node']!['strokeWidth']).toBe(3.2);
    expect(f['flowchart']!['edge']!['width']).toBe(2.6);
    expect(f['flowchart']!['node']!['fontSize']).toBe(Math.round(18 * 1.15));
    expect(f['sequence']!['message']!['labelSize']).toBe(Math.round(16 * 1.15));
    // a control that did not change writes nothing
    expect(f['flowchart']!['node']!['radius']).toBeUndefined();
    // layout sizes and numbered colour sets are not items
    expect(f['sequence']!['layout']).toBeUndefined();
    expect(f['mindmap']?.['sections']).toBeUndefined();
  });

  it('arrow and curve go to every connector', () => {
    const m = { ...styleModelOf(clean), arrow: 'none' as const, curve: 'straight' as const };
    const f = styleFileOf({ start: clean, clean, model: m, head }) as unknown as Record<string, Record<string, Record<string, unknown>>>;
    expect(f['flowchart']!['edge']).toMatchObject({ arrow: 'none', curve: 0 });
    expect(f['sequence']!['message']!['arrow']).toBe('none');
    expect(f['er']!['rel']).toMatchObject({ curve: 0, routing: 'straight' });
    expect(f['state']!['transition']).toMatchObject({ arrow: 'none', curve: 0 });
  });

  it('look: only what changed; item fields by path win over the controls', () => {
    const m = { ...styleModelOf(clean), handDrawn: 40, fillStyle: 'dots' as const, items: { 'flowchart.node.fill': '@sky', 'er.entity.showTypes': true } };
    const f = styleFileOf({ start: clean, clean, model: m, head });
    expect(f.look).toEqual({ handDrawn: 40, fillStyle: 'dots' });
    expect(f.flowchart?.node?.fill).toBe('@sky');
    expect(f.er?.entity?.['showTypes']).toBe(true);
    const r = validateStyle({ ...f, schemaVersion: 1 });
    expect(r.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  });

  it('editing a saved style in place keeps its own sections and scales its values', () => {
    const own: StyleFile = { id: 'mine', name: 'Mine', extends: 'clean', look: { handDrawn: 30 }, flowchart: { node: { fill: '@mint', strokeWidth: 2 } } };
    const r2 = new ThemeRegistry();
    r2.registerStyle(own);
    const start = r2.style('mine');
    const m = { ...styleModelOf(start), weight: 1.5 };
    const f = styleFileOf({ start, clean: r2.style('clean'), model: m, head, own });
    expect(f.look).toEqual({ handDrawn: 30 });
    expect(f.flowchart?.node).toMatchObject({ fill: '@mint', strokeWidth: 3 });
    // turning the hand-drawn font off removes the file's own
    const withHand: StyleFile = { ...own, look: { handDrawn: 30, handFont: 'Georgia, serif' } };
    r2.registerStyle(withHand);
    const s2 = r2.style('mine');
    const off = styleFileOf({ start: s2, clean, model: { ...styleModelOf(s2), handFont: '' }, head, own: withHand });
    expect(off.look).toEqual({ handDrawn: 30 });
  });
});
