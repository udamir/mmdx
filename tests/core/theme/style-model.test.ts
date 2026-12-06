// The style editor's simplified style (design 006): Global's controls and each diagram type's overrides write a style
// file — radius in Clean's proportions, weight and text size times Clean's, arrow head and curve on the items, the look
// in the style's `look` and a type section's — only what changed; a style read back gives the same controls.
import { describe, expect, it } from 'vitest';
import { ThemeRegistry } from '../../../src/core/theme/registry.js';
import { validateStyle } from '../../../src/core/theme/style.js';
import {
  clearOverride, isOverridden, ownCount, setGlobal, setOverride, styleFileOf, styleModelOf, typeControls, valueFor, type StyleModel,
} from '../../../src/core/theme/style-model.js';
import type { StyleFile } from '../../../src/core/theme/types.js';

const reg = new ThemeRegistry();
const clean = reg.style('clean');
const mermaid = reg.style('mermaid');
const head = { id: 'mine', name: 'Mine', extends: 'clean' };
type Deep = Record<string, Record<string, Record<string, unknown>>>;
const model = (s: StyleFile = clean): StyleModel => styleModelOf(s, clean);
const fileOf = (m: StyleModel, start: StyleFile = clean, h = head): Deep => styleFileOf({ start, clean, model: m, head: h }) as unknown as Deep;

/** Saves the file in a registry and reads its model back. */
function roundTrip(m: StyleModel, start: StyleFile = clean): { file: StyleFile; back: StyleModel } {
  const file = styleFileOf({ start, clean, model: m, head: { ...head, extends: start.id } });
  expect(validateStyle({ ...file, schemaVersion: 1 }).diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  const r = new ThemeRegistry();
  r.registerStyle(file);
  return { file, back: styleModelOf(r.style('mine'), clean) };
}

describe('style model', () => {
  it('reads the controls of a style: Global is what most types share, the others override it', () => {
    expect(model()).toMatchObject({ handDrawn: 0, fillStyle: 'solid', radius: 10, weight: 1, textSize: 1, arrow: 'filled', curve: 'curved', items: {} });
    // Clean's flowchart arrows are open, its sequence messages and state transitions filled
    expect(model().types).toEqual({ flowchart: { arrow: 'open' } });
    expect(model(reg.style('sketch'))).toMatchObject({ handDrawn: 60, fillStyle: 'hachure', types: { flowchart: { arrow: 'open' } } });
    const mm = model(mermaid);
    expect(mm).toMatchObject({ radius: 0, weight: 0.6, textSize: 1, arrow: 'filled' });
    expect(mm.font).toContain('trebuchet');
    // Mermaid's participants, states and mindmap nodes are rounder, its lines and texts sized per type
    expect(mm.types.sequence).toMatchObject({ radius: 2, weight: 0.5, textSize: 0.53 });
    expect(mm.types.state).toMatchObject({ radius: 5, weight: 0.7, textSize: 1.07 });
    expect(mm.types.flowchart).toMatchObject({ textSize: 0.89 });
    expect(mm.types.mindmap).toMatchObject({ radius: 10, weight: 1 });
  });

  it('the controls of a type: the connectors only where it has them', () => {
    expect(typeControls('flowchart')).toEqual(['handDrawn', 'fillStyle', 'radius', 'weight', 'font', 'textSize', 'curve', 'arrow', 'handFont']);
    expect(typeControls('sequence')).not.toContain('curve');
    expect(typeControls('er')).not.toContain('arrow');
    expect(typeControls('mindmap')).toEqual(['handDrawn', 'fillStyle', 'radius', 'weight', 'font', 'textSize', 'handFont']);
  });

  it('overrides: a type follows Global until set; Global’s own value is no override; reset follows Global again', () => {
    const m = model();
    expect(valueFor(m, 'er', 'radius')).toBe(10);
    setOverride(m, 'er', 'radius', 4);
    expect(isOverridden(m, 'er', 'radius')).toBe(true);
    expect(valueFor(m, 'er', 'radius')).toBe(4);
    setGlobal(m, 'radius', 16);
    expect(valueFor(m, 'flowchart', 'radius')).toBe(16);
    expect(valueFor(m, 'er', 'radius')).toBe(4);
    setOverride(m, 'er', 'radius', 16);
    expect(isOverridden(m, 'er', 'radius')).toBe(false);
    expect(m.types.er).toBeUndefined();
    setOverride(m, 'state', 'handDrawn', 40);
    m.items['state.node.fill'] = '@sky';
    expect(ownCount(m, 'state')).toBe(2);
    clearOverride(m, 'state', 'handDrawn');
    expect(ownCount(m, 'state')).toBe(1);
    // Global set to a type's override: the type follows Global
    setOverride(m, 'mindmap', 'weight', 2);
    setGlobal(m, 'weight', 2);
    expect(isOverridden(m, 'mindmap', 'weight')).toBe(false);
  });

  it('an untouched model writes only the head', () => {
    expect(styleFileOf({ start: clean, clean, model: model(), head })).toEqual({ id: 'mine', name: 'Mine', extends: 'clean' });
    expect(styleFileOf({ start: mermaid, clean, model: model(mermaid), head: { ...head, extends: 'mermaid' } })).toEqual({ id: 'mine', name: 'Mine', extends: 'mermaid' });
  });

  it('radius: every item keeps its radius relative to Clean’s', () => {
    const m = model();
    setGlobal(m, 'radius', 20);
    const f = fileOf(m);
    expect(f['flowchart']!['node']!['radius']).toBe(20);
    // Clean's group is 12 for a node of 10, its ER table 18
    expect(f['flowchart']!['group']!['radius']).toBe(24);
    expect(f['er']!['entity']!['radius']).toBe(36);
    // starting from Mermaid (radius 0), the proportions are still Clean's; its types with their own radius keep it
    const mm = model(mermaid);
    setGlobal(mm, 'radius', 5);
    const fm = fileOf(mm, mermaid, { ...head, extends: 'mermaid' });
    expect(fm['flowchart']!['group']!['radius']).toBe(6);
    expect(fm['state']?.['node']?.['radius']).toBeUndefined();
  });

  it('weight and text size scale each type’s values; a type that overrides them keeps its own', () => {
    const m = model();
    setGlobal(m, 'weight', 2);
    setGlobal(m, 'textSize', 1.15);
    setOverride(m, 'sequence', 'weight', 1);
    const f = fileOf(m);
    expect(f['flowchart']!['node']!['strokeWidth']).toBe(3.2);
    expect(f['flowchart']!['edge']!['width']).toBe(2.6);
    expect(f['flowchart']!['node']!['fontSize']).toBe(Math.round(18 * 1.15));
    expect(f['sequence']!['message']!['labelSize']).toBe(Math.round(16 * 1.15));
    expect(f['sequence']!['message']!['width']).toBeUndefined();
    // a control that did not change writes nothing
    expect(f['flowchart']!['node']!['radius']).toBeUndefined();
    // layout sizes and numbered colour sets are not items
    expect(f['sequence']!['layout']).toBeUndefined();
    expect(f['mindmap']?.['sections']).toBeUndefined();
    // from Mermaid's line weight (0.6 of Clean's) to 1.2: twice its own
    const mm = model(mermaid);
    setGlobal(mm, 'weight', 1.2);
    const fm = fileOf(mm, mermaid, { ...head, extends: 'mermaid' });
    expect(fm['flowchart']!['node']!['strokeWidth']).toBe(1.9);
    expect(fm['er']!['rel']!['width']).toBe(1.9);
    expect(fm['sequence']?.['participant']).toBeUndefined();
  });

  it('arrow and curve go to the connectors of every type that follows Global', () => {
    const m = model();
    setGlobal(m, 'arrow', 'none');
    setGlobal(m, 'curve', 'straight');
    let f = fileOf(m);
    expect(f['sequence']!['message']!['arrow']).toBe('none');
    expect(f['er']!['rel']).toMatchObject({ curve: 0, routing: 'straight' });
    expect(f['state']!['transition']).toMatchObject({ arrow: 'none', curve: 0 });
    // Clean's flowchart overrides the arrow (open): it keeps it, until reset to Global
    expect(f['flowchart']!['edge']).toEqual({ curve: 0 });
    clearOverride(m, 'flowchart', 'arrow');
    f = fileOf(m);
    expect(f['flowchart']!['edge']).toEqual({ arrow: 'none', curve: 0 });
  });

  it('look: Global’s in the style’s look, a type’s in its section’s; item fields by path win', () => {
    const m = model();
    setGlobal(m, 'handDrawn', 40);
    setGlobal(m, 'fillStyle', 'dots');
    setOverride(m, 'er', 'handDrawn', 0);
    setOverride(m, 'mindmap', 'fillStyle', 'hachure');
    setOverride(m, 'state', 'font', 'Georgia, serif');
    m.items = { 'flowchart.node.fill': '@sky', 'er.entity.showTypes': true };
    const f = styleFileOf({ start: clean, clean, model: m, head });
    expect(f.look).toEqual({ handDrawn: 40, fillStyle: 'dots' });
    expect(f.er).toEqual({ look: { handDrawn: 0 }, entity: { showTypes: true } });
    expect(f.mindmap).toEqual({ look: { fillStyle: 'hachure' } });
    expect(f.state).toEqual({ look: { font: 'Georgia, serif' } });
    expect(f.flowchart?.node?.fill).toBe('@sky');
    const r = validateStyle({ ...f, schemaVersion: 1 });
    expect(r.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    expect(r.style!.er).toMatchObject({ look: { handDrawn: 0 } });
  });

  it('round trip: a saved style reads back as the same Global values and overrides', () => {
    const m = model();
    setGlobal(m, 'handDrawn', 30);
    setGlobal(m, 'radius', 4);
    setGlobal(m, 'weight', 1.4);
    setGlobal(m, 'textSize', 1.15);
    setGlobal(m, 'arrow', 'open');
    setOverride(m, 'flowchart', 'radius', 16);
    setOverride(m, 'sequence', 'textSize', 0.85);
    setOverride(m, 'er', 'curve', 'straight');
    setOverride(m, 'state', 'arrow', 'none');
    setOverride(m, 'mindmap', 'weight', 2);
    setOverride(m, 'er', 'fillStyle', 'cross-hatch');
    setOverride(m, 'sequence', 'handDrawn', 0);
    setOverride(m, 'flowchart', 'handFont', 'Georgia, serif');
    const { back } = roundTrip(m);
    const { items: _i, ...want } = m;
    expect(back).toMatchObject(want);
    expect(back.types).toEqual(m.types);
    // from Mermaid: its own overrides and a new one
    const mm = model(mermaid);
    setGlobal(mm, 'weight', 1);
    setOverride(mm, 'er', 'radius', 8);
    const rt = roundTrip(mm, mermaid);
    expect(rt.back.types).toEqual(mm.types);
    expect(rt.back.weight).toBe(1);
  });

  it('a type override equal to Global is not written; a section look the start has is written out when reset', () => {
    const m = model();
    setOverride(m, 'er', 'handDrawn', 0);
    expect(styleFileOf({ start: clean, clean, model: m, head })).toEqual(head);
    // a style whose flowchart has its own look: reset to Global writes Global's value over it
    const r = new ThemeRegistry();
    r.registerStyle({ id: 'team', name: 'Team', extends: 'clean', flowchart: { look: { handDrawn: 50 } } } as StyleFile);
    const team = r.style('team');
    const tm = styleModelOf(team, clean);
    expect(tm.types.flowchart).toEqual({ arrow: 'open', handDrawn: 50 });
    clearOverride(tm, 'flowchart', 'handDrawn');
    const copy = styleFileOf({ start: team, clean, model: tm, head: { ...head, extends: 'team' } });
    expect(copy.flowchart).toEqual({ look: { handDrawn: 0 } });
    // edited in place (it extends Clean): the type's own look is dropped
    const inPlace = styleFileOf({ start: team, clean, base: clean, model: tm, head: { id: 'team', name: 'Team', extends: 'clean' } });
    expect(inPlace.flowchart).toBeUndefined();
  });

  it('editing a saved style in place keeps what it has over the style it extends and scales its values', () => {
    const own: StyleFile = { id: 'mine', name: 'Mine', extends: 'clean', look: { handDrawn: 30 }, flowchart: { node: { fill: '@mint', strokeWidth: 2 } } };
    const r2 = new ThemeRegistry();
    r2.registerStyle(own);
    const start = r2.style('mine');
    const m = styleModelOf(start, clean);
    // its flowchart nodes' lines (2 for Clean's 1.6) override Global's weight
    expect(m.types.flowchart).toMatchObject({ weight: 1.3 });
    setGlobal(m, 'weight', 1.5);
    setOverride(m, 'flowchart', 'weight', 2.5);
    const f = styleFileOf({ start, clean, base: clean, model: m, head });
    expect(f.look).toEqual({ handDrawn: 30 });
    expect(f.flowchart?.node).toMatchObject({ fill: '@mint', strokeWidth: 4 });
    expect(f.er?.entity?.strokeWidth).toBe(2.4);
    // turning the hand-drawn font off removes the file's own
    const withHand: StyleFile = { ...own, look: { handDrawn: 30, handFont: 'Georgia, serif' } };
    r2.registerStyle(withHand);
    const s2 = r2.style('mine');
    const off = styleFileOf({ start: s2, clean, base: clean, model: { ...styleModelOf(s2, clean), handFont: '' }, head });
    expect(off.look).toEqual({ handDrawn: 30 });
  });
});
