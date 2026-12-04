// @vitest-environment jsdom
// <mmdx-style-editor> (design 006): the controls on the left half, the preview of the style in each theme on the
// right; a built-in style starts a copy, a saved one is edited in place; saved through the style store and the shared
// registry.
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
const draft = (el: MmdxStyleEditorElement): Record<string, Record<string, Record<string, unknown>>> => el.instance!.draftStyle as never;

afterEach(() => {
  document.body.replaceChildren();
});

describe('<mmdx-style-editor>', () => {
  it('two halves: the look controls on the left, the style in each theme on the right', async () => {
    const { el, root } = await mount();
    expect([...root.querySelector('.ed-body')!.children].map((c) => c.className)).toEqual(['ed-controls', 'ed-side']);
    expect(el.styleId).toBe('clean');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Clean copy');
    const start = root.querySelector<HTMLSelectElement>('select.ed-start')!;
    expect([...start.querySelectorAll('optgroup')].map((g) => [g.label, [...g.querySelectorAll('option')].map((o) => o.value)])).toEqual([['Built in', ['clean', 'sketch', 'mermaid']]]);
    expect([...root.querySelectorAll('.ed-slider label')].map((l) => l.textContent)).toEqual(['Hand-drawn', 'Corner radius', 'Line weight']);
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
    expect(d.flowchart?.edge).toMatchObject({ arrow: 'none', curve: 0 });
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

  it('Advanced: a few item fields per diagram type, the hand-drawn font; Clear drops the item fields', async () => {
    const { el, root } = await mount();
    const disc = root.querySelector<HTMLDetailsElement>('.ed-disc')!;
    disc.open = true;
    disc.dispatchEvent(new Event('toggle'));
    expect([...root.querySelectorAll<HTMLElement>('.ed-adv-f')].map((f) => f.dataset['path'])).toEqual(['flowchart.node.fill', 'flowchart.group.fill', 'flowchart.edge.dash']);
    const fill = root.querySelector<HTMLSelectElement>('.ed-adv-f[data-path="flowchart.node.fill"] select')!;
    fill.value = '@sky';
    fill.dispatchEvent(new Event('change'));
    expect(el.instance!.draftStyle!.flowchart?.node?.fill).toBe('@sky');
    seg(root.querySelector('.ed-adv')!, 'Diagram type', 'er');
    const types = root.querySelector<HTMLInputElement>('.ed-adv-f[data-path="er.entity.showTypes"] input')!;
    types.checked = true;
    types.dispatchEvent(new Event('change'));
    expect(el.instance!.draftStyle!.er?.entity?.['showTypes']).toBe(true);
    const hand = root.querySelector<HTMLSelectElement>('select[aria-label="Hand-drawn font"]')!;
    hand.value = hand.options[1]!.value;
    hand.dispatchEvent(new Event('change'));
    expect(el.instance!.draftStyle!.look?.handFont).toBe(hand.options[1]!.value);
    button(root, 'Clear item overrides').click();
    expect(el.instance!.draftStyle!.flowchart).toBeUndefined();
    expect(root.querySelector<HTMLDetailsElement>('.ed-disc')!.open).toBe(true);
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
