// @vitest-environment jsdom
// <mmdx-style-editor> (design 006): Start from, the name and the pages (Global, a page per diagram type) across the top,
// the page's controls on the left half, the preview of the style in each theme on the right — Global's goes through
// the types, a type's page shows that type; a type's page overrides Global's controls for that type; a built-in style
// starts a copy, a saved one is edited in place; saved through the style store and the shared registry.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryStyleStore } from '../../src/adapters/themes.js';
import { memoryStorage } from '../../src/adapters/storage.js';
import type { StyleStore, ThemeSource } from '../../src/ports.js';
import { getShared } from '../../src/platform/config.js';
import type { StyleFile } from '../../src/core/theme/types.js';
import { defineStyleEditor, type MmdxStyleEditorElement } from '../../src/elements/style-editor.js';

defineStyleEditor();

const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const TEAM: StyleFile = { id: 'team', name: 'Team', extends: 'clean', look: { handDrawn: 20 } };

async function mount(opts: { store?: StyleStore; themeSource?: ThemeSource; attrs?: Record<string, string> } = {}) {
  const el = document.createElement('mmdx-style-editor') as MmdxStyleEditorElement;
  const store = opts.store ?? memoryStyleStore();
  el.store = store;
  el.storage = memoryStorage();
  if (opts.themeSource) el.themeSource = opts.themeSource;
  for (const [k, v] of Object.entries(opts.attrs ?? {})) el.setAttribute(k, v);
  document.body.append(el);
  await el.ready;
  await tick();
  return { el, store, root: el.shadowRoot! };
}

const slide = (root: ParentNode, label: string, v: number): void => {
  const id = [...root.querySelectorAll<HTMLLabelElement>('.ed-slider label')].find((l) => l.textContent === label)!.htmlFor;
  const input = root.querySelector<HTMLInputElement>(`#${id}`)!;
  input.value = String(v);
  input.dispatchEvent(new Event('input'));
};
const seg = (root: ParentNode, label: string, value: string): void =>
  root.querySelector<HTMLButtonElement>(`.ed-seg[aria-label="${label}"] button[data-value="${value}"]`)!.click();
const button = (root: ParentNode, text: string): HTMLButtonElement => [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)!;
const flush = (el: MmdxStyleEditorElement): void => (el.instance as unknown as { preview: { flush(): void } }).preview.flush();
const tab = (root: ParentNode, page: string): HTMLButtonElement => root.querySelector<HTMLButtonElement>(`.ed-pages [role=tab][data-tab="${page}"]`)!;
const field = (root: ParentNode, key: string): HTMLElement => root.querySelector<HTMLElement>(`.ed-controls [data-key="${key}"]`)!;
const draft = (el: MmdxStyleEditorElement): Record<string, Record<string, Record<string, unknown>>> => el.instance!.draftStyle as never;

afterEach(() => {
  document.body.replaceChildren();
});

describe('<mmdx-style-editor>', () => {
  it('two halves: the look controls on the left, the style in each theme on the right', async () => {
    const { el, root } = await mount();
    expect([...root.querySelector('.ed-body')!.children].map((c) => c.className)).toEqual(['ed-controls', 'ed-side']);
    // Start from, the name and the pages across the top, above both halves
    expect(root.querySelector('.ed-top + .ed-body')).not.toBeNull();
    expect(root.querySelector('.ed-top select.ed-start')).not.toBeNull();
    const pages = root.querySelector('.ed-top [role=tablist]')!;
    expect(pages.getAttribute('aria-label')).toBe('Style settings');
    expect([...pages.querySelectorAll('[role=tab]')].map((b) => [b.firstChild!.textContent, b.getAttribute('aria-selected')])).toEqual([
      ['Global', 'true'], ['Flowchart', 'false'], ['Sequence', 'false'], ['ER', 'false'], ['State', 'false'], ['Mindmap', 'false'],
    ]);
    const panel = root.querySelector('.ed-controls')!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(tab(root, 'global').id);
    expect(tab(root, 'global').getAttribute('aria-controls')).toBe(panel.id);
    expect(el.styleId).toBe('clean');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Clean copy');
    const start = root.querySelector<HTMLSelectElement>('select.ed-start')!;
    expect([...start.querySelectorAll('optgroup')].map((g) => [g.label, [...g.querySelectorAll('option')].map((o) => o.value)])).toEqual([['Built in', ['clean', 'sketch', 'mermaid']]]);
    expect([...root.querySelectorAll('.ed-slider label')].map((l) => l.textContent)).toEqual(['Hand-drawn', 'Corner radius', 'Line weight']);
    expect([...root.querySelectorAll<HTMLElement>('.ed-controls [data-key]')].map((f) => f.dataset['key'])).toEqual(['handDrawn', 'fillStyle', 'radius', 'weight', 'font', 'textSize', 'curve', 'arrow', 'handFont']);
    // Global marks nothing
    expect(root.querySelector('.ed-controls .ed-mark')).toBeNull();
    expect([...root.querySelectorAll<HTMLElement>('.ed-fillb')].map((b) => b.dataset['value'])).toEqual(['solid', 'hachure', 'cross-hatch', 'dots', 'zigzag', 'none']);
    expect(root.querySelector('.ed-fillb.on')!.getAttribute('data-value')).toBe('solid');
    flush(el);
    expect(root.querySelector('.ed-big svg [data-kind="node"]')).not.toBeNull();
    expect([...root.querySelectorAll('.ed-thumb .ed-cap')].map((c) => c.textContent).slice(0, 2)).toEqual(['Default Light', 'Default Dark']);
  });

  it('controls write only what changed; the preview follows; Save stores a new style and edits it in place', async () => {
    const { el, store, root } = await mount();
    const dirty = vi.fn(), saved = vi.fn();
    el.addEventListener('mmdx-style-dirty', (e) => dirty((e as CustomEvent).detail));
    el.addEventListener('mmdx-style-saved', (e) => saved((e as CustomEvent).detail));
    flush(el);
    const big = root.querySelector('.ed-big svg');
    slide(root, 'Corner radius', 20);
    expect(el.dirty).toBe(true);
    expect(dirty).toHaveBeenLastCalledWith({ id: 'clean-copy', dirty: true });
    expect(draft(el)['flowchart']!['node']!['radius']).toBe(20);
    expect(draft(el)['flowchart']!['group']!['radius']).toBe(24);
    expect(draft(el)['flowchart']!['node']!['strokeWidth']).toBeUndefined();
    flush(el);
    expect(root.querySelector('.ed-big svg')).not.toBe(big);
    slide(root, 'Hand-drawn', 40);
    root.querySelector<HTMLButtonElement>('.ed-fillb[data-value="dots"]')!.click();
    seg(root, 'Text size', '1.15');
    seg(root, 'Arrow', 'none');
    seg(root, 'Connectors', 'straight');
    const d = el.instance!.draftStyle!;
    expect(d.look).toEqual({ handDrawn: 40, fillStyle: 'dots' });
    // Clean's flowchart overrides the arrow (open): it keeps it
    expect(d.flowchart?.edge).toEqual({ curve: 0, labelSize: 14 });
    expect(d.sequence?.message?.arrow).toBe('none');
    expect(d.flowchart?.node?.fontSize).toBe(21);
    expect(await el.save()).toBe(true);
    const file = await store.get('clean-copy');
    expect(file).toMatchObject({ id: 'clean-copy', name: 'Clean copy', extends: 'clean', schemaVersion: 1, look: { handDrawn: 40, fillStyle: 'dots' } });
    expect(saved).toHaveBeenCalledTimes(1);
    expect(getShared().themes.style('clean-copy').flowchart?.node?.radius).toBe(20);
    expect(el.dirty).toBe(false);
    expect(el.styleId).toBe('clean-copy');
    // edited in place: a further change keeps what was saved and adds to it
    slide(root, 'Line weight', 2);
    expect(await el.save()).toBe(true);
    expect((await store.get('clean-copy')).flowchart?.node).toMatchObject({ radius: 20, strokeWidth: 3.2 });
    expect((await store.list()).map((i) => i.id)).toEqual(['clean-copy']);
  });

  it('Global’s preview goes through the types: arrows, dots and ←/→; a type’s page previews that type only', async () => {
    const { el, root } = await mount();
    flush(el);
    const big = (): HTMLElement => root.querySelector<HTMLElement>('.ed-big')!;
    const name = (): string | null => root.querySelector('.ed-ctype')!.textContent;
    expect(big().dataset['type']).toBe('flowchart');
    expect(name()).toBe('Flowchart');
    expect([...root.querySelectorAll<HTMLElement>('.ed-cdot')].map((d) => [d.dataset['type'], d.getAttribute('aria-pressed')])).toEqual([
      ['flowchart', 'true'], ['sequence', 'false'], ['er', 'false'], ['state', 'false'], ['mindmap', 'false'],
    ]);
    // no diagram-type tabs in the style editor's preview
    expect(root.querySelector('.ed-preview [role=tablist]')).toBeNull();
    root.querySelector<HTMLButtonElement>('.ed-arrow.next')!.click();
    flush(el);
    expect(big().dataset['type']).toBe('sequence');
    expect(name()).toBe('Sequence');
    expect(root.querySelector<HTMLElement>('.ed-thumb')!.dataset['type']).toBe('sequence');
    root.querySelector<HTMLButtonElement>('.ed-arrow.prev')!.click();
    root.querySelector<HTMLButtonElement>('.ed-arrow.prev')!.click();
    flush(el);
    expect(big().dataset['type']).toBe('mindmap');
    // ←/→ while the large picture has the focus
    expect(big().tabIndex).toBe(0);
    big().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    flush(el);
    expect(big().dataset['type']).toBe('flowchart');
    root.querySelector<HTMLButtonElement>('.ed-cdot[data-type="er"]')!.click();
    flush(el);
    expect(big().dataset['type']).toBe('er');
    // a type's page: that type alone
    tab(root, 'state').click();
    flush(el);
    expect(el.instance!.currentPage).toBe('state');
    expect(big().dataset['type']).toBe('state');
    expect(name()).toBe('State');
    expect(root.querySelector<HTMLElement>('.ed-arrow.next')!.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>('.ed-cdots')!.hidden).toBe(true);
    big().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    flush(el);
    expect(big().dataset['type']).toBe('state');
    // back on Global: the type it showed
    tab(root, 'global').click();
    flush(el);
    expect(big().dataset['type']).toBe('er');
    expect(root.querySelector<HTMLElement>('.ed-arrow.next')!.hidden).toBe(false);
  });

  it('a type’s page overrides Global for that type: marked, counted on its tab, reset to Global', async () => {
    const { el, root } = await mount();
    tab(root, 'er').click();
    // ER has no arrow heads; every control follows Global
    expect([...root.querySelectorAll<HTMLElement>('.ed-ov-f')].map((f) => f.dataset['key'])).toEqual(['handDrawn', 'fillStyle', 'radius', 'weight', 'font', 'textSize', 'curve', 'handFont']);
    expect(root.querySelectorAll('.ed-ov-f.over').length).toBe(0);
    expect(field(root, 'radius').querySelector('.ed-mark')!.textContent).toBe('Global');
    expect(tab(root, 'er').querySelector('.ed-count')).toBeNull();
    expect(button(root, 'Reset all to Global').disabled).toBe(true);
    slide(root, 'Corner radius', 4);
    expect(button(root, 'Reset all to Global').disabled).toBe(false);
    expect(draft(el)['er']!['entity']!['radius']).toBe(7.2);
    expect(draft(el)['flowchart']).toBeUndefined();
    expect(field(root, 'radius').classList.contains('over')).toBe(true);
    expect(field(root, 'radius').querySelector('.ed-mark')!.textContent).toContain('Overridden');
    expect(tab(root, 'er').querySelector('.ed-count')!.textContent).toBe('1');
    expect(tab(root, 'er').getAttribute('aria-label')).toBe('ER, 1 overridden');
    // the type's look goes to its section
    slide(root, 'Hand-drawn', 30);
    root.querySelector<HTMLButtonElement>('.ed-fillb[data-value="hachure"]')!.click();
    expect(el.instance!.draftStyle!.er).toMatchObject({ look: { handDrawn: 30, fillStyle: 'hachure' } });
    expect(el.instance!.draftStyle!.look).toBeUndefined();
    expect(tab(root, 'er').querySelector('.ed-count')!.textContent).toBe('3');
    // Global: every type that follows it changes, ER keeps its own
    tab(root, 'global').click();
    expect(root.querySelector('.ed-controls .ed-mark')).toBeNull();
    slide(root, 'Corner radius', 20);
    expect(draft(el)['flowchart']!['node']!['radius']).toBe(20);
    expect(draft(el)['state']!['node']!['radius']).toBe(20);
    expect(draft(el)['er']!['entity']!['radius']).toBe(7.2);
    tab(root, 'state').click();
    expect(root.querySelector<HTMLInputElement>(`#${[...root.querySelectorAll<HTMLLabelElement>('.ed-slider label')].find((l) => l.textContent === 'Corner radius')!.htmlFor}`)!.value).toBe('20');
    expect(field(root, 'radius').classList.contains('over')).toBe(false);
    // reset to Global, one control, then all of a page
    tab(root, 'er').click();
    field(root, 'radius').querySelector<HTMLButtonElement>('.ed-unset')!.click();
    expect(draft(el)['er']!['entity']!['radius']).toBe(36);
    expect(field(root, 'radius').classList.contains('over')).toBe(false);
    expect(tab(root, 'er').querySelector('.ed-count')!.textContent).toBe('2');
    button(root, 'Reset all to Global').click();
    expect(el.instance!.draftStyle!.er?.look).toBeUndefined();
    expect(tab(root, 'er').querySelector('.ed-count')).toBeNull();
    // a type's value equal to Global's is no override
    slide(root, 'Hand-drawn', 10);
    slide(root, 'Hand-drawn', 0);
    expect(field(root, 'handDrawn').classList.contains('over')).toBe(false);
    expect(el.instance!.draftStyle!.er).toMatchObject({ entity: { radius: 36 } });
    expect(el.instance!.draftStyle!.er?.look).toBeUndefined();
  });

  it('a type’s page: its item fields, each with a reset', async () => {
    const { el, root } = await mount();
    tab(root, 'flowchart').click();
    expect([...root.querySelectorAll<HTMLElement>('.ed-adv-f')].map((f) => f.dataset['path'])).toEqual(['flowchart.node.fill', 'flowchart.group.fill', 'flowchart.edge.dash']);
    const fill = root.querySelector<HTMLSelectElement>('.ed-adv-f[data-path="flowchart.node.fill"] select')!;
    const reset = root.querySelector<HTMLButtonElement>('.ed-adv-f[data-path="flowchart.node.fill"] .ed-unset')!;
    expect(reset.hidden).toBe(true);
    fill.value = '@sky';
    fill.dispatchEvent(new Event('change'));
    expect(el.instance!.draftStyle!.flowchart?.node?.fill).toBe('@sky');
    expect(reset.hidden).toBe(false);
    // Clean's flowchart arrow (open) and the fill
    expect(tab(root, 'flowchart').querySelector('.ed-count')!.textContent).toBe('2');
    reset.click();
    expect(el.instance!.draftStyle!.flowchart).toBeUndefined();
    tab(root, 'er').click();
    expect([...root.querySelectorAll<HTMLElement>('.ed-adv-f')].map((f) => f.dataset['path'])).toContain('er.rel.dash');
    const types = root.querySelector<HTMLInputElement>('.ed-adv-f[data-path="er.entity.showTypes"] input')!;
    types.checked = true;
    types.dispatchEvent(new Event('change'));
    expect(el.instance!.draftStyle!.er?.entity?.['showTypes']).toBe(true);
    tab(root, 'sequence').click();
    expect([...root.querySelectorAll<HTMLElement>('.ed-adv-f')].map((f) => f.dataset['path'])).toEqual([
      'sequence.participant.fill', 'sequence.note.fill', 'sequence.layout.mirror', 'sequence.message.labelOnLine', 'sequence.block.showTag',
    ]);
    // the hand-drawn font is Global's, and a type's
    tab(root, 'global').click();
    const hand = root.querySelector<HTMLSelectElement>('select[aria-label="Hand-drawn font"]')!;
    hand.value = hand.options[1]!.value;
    hand.dispatchEvent(new Event('change'));
    expect(el.instance!.draftStyle!.look?.handFont).toBe(hand.options[1]!.value);
  });

  it('undo covers every page’s edits; switching pages is no undo step; the dirty state follows any page', async () => {
    const { el, root } = await mount();
    const dirty = vi.fn();
    el.addEventListener('mmdx-style-dirty', (e) => dirty((e as CustomEvent).detail.dirty));
    tab(root, 'mindmap').click();
    expect(el.dirty).toBe(false);
    slide(root, 'Line weight', 2);
    expect(el.dirty).toBe(true);
    expect(dirty).toHaveBeenLastCalledWith(true);
    (el.instance as unknown as { history: { endStep(): void } }).history.endStep();
    tab(root, 'global').click();
    slide(root, 'Hand-drawn', 30);
    el.undo();
    expect(el.instance!.currentPage).toBe('global');
    expect(el.instance!.draftStyle!.look).toBeUndefined();
    expect(el.instance!.draftStyle!.mindmap?.node?.strokeWidth).toBe(3.2);
    el.undo();
    expect(el.instance!.draftStyle!.mindmap).toBeUndefined();
    expect(el.dirty).toBe(false);
    expect(el.instance!.currentPage).toBe('global');
    el.redo();
    tab(root, 'mindmap').click();
    expect(field(root, 'weight').classList.contains('over')).toBe(true);
  });

  it('a saved style with a type’s own look opens with that type overridden', async () => {
    const store = memoryStyleStore([{ id: 'team', name: 'Team', extends: 'clean', look: { handDrawn: 20 }, state: { look: { handDrawn: 60 }, node: { radius: 2 } } } as StyleFile]);
    const { el, root } = await mount({ store, attrs: { 'style-id': 'team' } });
    expect(tab(root, 'state').querySelector('.ed-count')!.textContent).toBe('2');
    tab(root, 'state').click();
    expect(field(root, 'handDrawn').classList.contains('over')).toBe(true);
    expect(field(root, 'handDrawn').querySelector('output')!.textContent).toBe('60%');
    expect(field(root, 'radius').classList.contains('over')).toBe(true);
    expect(el.dirty).toBe(false);
    field(root, 'handDrawn').querySelector<HTMLButtonElement>('.ed-unset')!.click();
    expect(el.instance!.draftStyle!.state).toEqual({ node: { radius: 2 } });
  });

  it('the strip shows the style in the built-in themes and the host’s; a thumbnail picks the large one', async () => {
    const themeSource: ThemeSource = {
      list: async () => [{ id: 'ocean', name: 'Ocean', appearance: 'dark', extends: 'default-dark' }],
      get: async () => ({ id: 'ocean', name: 'Ocean', extends: 'default-dark', appearance: 'dark', palette: { paper: '#001122' } }),
    };
    const { el, root } = await mount({ themeSource });
    const caps = [...root.querySelectorAll('.ed-thumb .ed-cap')].map((c) => c.textContent);
    expect(caps).toContain('Ocean');
    flush(el);
    const ocean = root.querySelector<HTMLButtonElement>('.ed-thumb[data-variant="ocean"]')!;
    ocean.click();
    flush(el);
    expect(ocean.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('.ed-big')!.getAttribute('data-variant')).toBe('ocean');
  });

  it('a saved style opens for editing; can-delete deletes it from the menu', async () => {
    const store = memoryStyleStore([TEAM]);
    const { el, root } = await mount({ store, attrs: { 'style-id': 'team', 'can-delete': '' } });
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Team');
    expect(root.querySelector('.ed-slider output')!.textContent).toBe('20%');
    expect(el.instance!.draftStyle).toEqual({ id: 'team', name: 'Team', extends: 'clean', look: { handDrawn: 20 }, schemaVersion: 1 });
    root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
    expect([...root.querySelectorAll('.ed-menu-list [role=menuitem]')].map((b) => b.textContent)).toEqual(['Import…', 'Export', 'Delete']);
    button(root.querySelector('.ed-menu-list')!, 'Delete').click();
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Delete').click();
    await tick(10);
    expect(await store.list()).toEqual([]);
    expect(el.styleId).toBe('clean');
  });

  it('import: a built-in id or an invalid file is refused; a valid one is saved and opened', async () => {
    const { el, store, root } = await mount();
    const p = el.instance!.importText(JSON.stringify({ id: 'clean', name: 'Mine' }));
    await tick(10);
    expect(root.querySelector('.mmdx-dialog')!.textContent).toContain('A built-in style is called "clean"');
    root.querySelector<HTMLButtonElement>('.mmdx-dialog button.primary')!.click();
    expect(await p).toBe(false);
    expect(await el.instance!.importText(JSON.stringify({ id: 'mine', name: 'Mine', look: { handDrawn: 50 } }))).toBe(true);
    expect(await store.get('mine')).toMatchObject({ extends: 'clean', schemaVersion: 1 });
    expect(el.styleId).toBe('mine');
  });

  it('mmdx-style-save is cancelable; undo / redo; can-edit="false" is read only', async () => {
    const { el, store, root } = await mount();
    el.addEventListener('mmdx-style-save', (e) => e.preventDefault(), { once: true });
    slide(root, 'Hand-drawn', 30);
    expect(await el.save()).toBe(false);
    expect(await store.list()).toEqual([]);
    el.undo();
    expect(el.instance!.draftStyle!.look).toBeUndefined();
    el.redo();
    expect(el.instance!.draftStyle!.look).toEqual({ handDrawn: 30 });
    el.setAttribute('can-edit', 'false');
    await tick();
    expect(root.querySelector<HTMLInputElement>('.ed-slider input')!.disabled).toBe(true);
    expect(root.querySelector<HTMLSelectElement>('select.ed-start')!.disabled).toBe(false);
    expect(await el.save()).toBe(false);
  });
});
