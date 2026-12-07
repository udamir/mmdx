// @vitest-environment jsdom
// <mmdx-style-editor> (design 006): the pages (Global, a page per diagram type) across the top, the page's controls on
// the left half, the preview of the style in each theme on the right — Global's goes through the types, a type's page
// shows that type. Global has the name and the settings of every type; a type's page only that type's own settings.
// The editor opens a draft with stock Mermaid's look; Use style loads a style into it (a built-in one as a copy, a
// saved one edited in place), Import a file; saved through the style store and the shared registry.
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
const item = (root: ParentNode, path: string): HTMLElement => root.querySelector<HTMLElement>(`.ed-adv-f[data-path="${path}"]`)!;
const change = (el: HTMLInputElement | HTMLSelectElement, v: string | boolean): void => {
  if (typeof v === 'boolean') (el as HTMLInputElement).checked = v;
  else el.value = v;
  el.dispatchEvent(new Event('change'));
};
/** Opens Use style and returns its items. */
const useMenu = (root: ParentNode): HTMLButtonElement[] => {
  root.querySelector<HTMLButtonElement>('.ed-use')!.click();
  return [...root.querySelectorAll<HTMLButtonElement>('.ed-menu-list [role^=menuitem]')];
};
const use = (root: ParentNode, name: string): void => useMenu(root).find((b) => b.textContent!.includes(name))!.click();
const draft = (el: MmdxStyleEditorElement): Record<string, Record<string, Record<string, unknown>>> => el.instance!.draftStyle as never;

afterEach(() => {
  document.body.replaceChildren();
});

describe('<mmdx-style-editor>', () => {
  it('opens a new draft with stock Mermaid’s look: the name on Global, the pages across the top, Use style in the header', async () => {
    const { el, root } = await mount();
    expect([...root.querySelector('.ed-body')!.children].map((c) => c.className)).toEqual(['ed-controls', 'ed-side']);
    // the pages across the top, above both halves; no Start from
    expect(root.querySelector('.ed-top + .ed-body')).not.toBeNull();
    expect(root.querySelector('select.ed-start')).toBeNull();
    const pages = root.querySelector('.ed-top [role=tablist]')!;
    expect(pages.getAttribute('aria-label')).toBe('Style settings');
    expect([...pages.querySelectorAll('[role=tab]')].map((b) => [b.textContent, b.getAttribute('aria-selected')])).toEqual([
      ['Global', 'true'], ['Flowchart', 'false'], ['Sequence', 'false'], ['ER', 'false'], ['State', 'false'], ['Mindmap', 'false'],
    ]);
    const panel = root.querySelector('.ed-controls')!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(tab(root, 'global').id);
    expect(tab(root, 'global').getAttribute('aria-controls')).toBe(panel.id);
    // Use style before the ⋯ menu
    const head = root.querySelector('.ed-head')!;
    expect(head.querySelector('.ed-use + .ed-menu')).not.toBeNull();
    expect(head.querySelector('.ed-use')!.getAttribute('aria-haspopup')).toBe('menu');
    // the draft: Mermaid's look, a new style
    expect(el.styleId).toBe('mermaid');
    expect(el.instance!.startedFrom).toBe('mermaid');
    expect(el.dirty).toBe(false);
    expect(el.instance!.draftStyle).toEqual({ id: 'my-style', name: 'My style', extends: 'mermaid', schemaVersion: 1 });
    expect(root.querySelector('.ed-status')!.textContent).toBe('New, from Mermaid');
    expect(root.querySelector<HTMLButtonElement>('.ed-save')!.disabled).toBe(false);
    // Global: the name first, then the settings of every type
    expect(panel.firstElementChild!.querySelector<HTMLInputElement>('input.ed-name')!.value).toBe('My style');
    expect(panel.firstElementChild!.querySelector('label')!.textContent).toBe('Name');
    expect([...root.querySelectorAll<HTMLElement>('.ed-controls [data-key]')].map((f) => f.dataset['key'])).toEqual(['handDrawn', 'fillStyle', 'radius', 'weight', 'font', 'textSize', 'curve', 'arrow', 'handFont']);
    expect([...root.querySelectorAll('.ed-slider label')].map((l) => l.textContent)).toEqual(['Hand-drawn', 'Corner radius', 'Line weight']);
    expect([...root.querySelectorAll('.ed-slider output')].map((o) => o.textContent)).toEqual(['0%', '0px', '1.0×']);
    // stock Mermaid's font, by its name
    const font = root.querySelector<HTMLSelectElement>('select[aria-label="Font"]')!;
    expect(font.value.toLowerCase()).toContain('trebuchet');
    expect(font.selectedOptions[0]!.textContent).toBe('Trebuchet');
    expect([...root.querySelectorAll<HTMLElement>('.ed-fillb')].map((b) => b.dataset['value'])).toEqual(['solid', 'hachure', 'cross-hatch', 'dots', 'zigzag', 'none']);
    expect(root.querySelector('.ed-fillb.on')!.getAttribute('data-value')).toBe('solid');
    flush(el);
    expect(root.querySelector('.ed-big svg [data-kind="node"]')).not.toBeNull();
    expect([...root.querySelectorAll('.ed-thumb .ed-cap')].map((c) => c.textContent).slice(0, 2)).toEqual(['Default Light', 'Default Dark']);
  });

  it('Use style lists the styles (the draft’s ticked) and Import; picking one loads it, asking first about unsaved changes', async () => {
    const store = memoryStyleStore([TEAM]);
    const { el, root } = await mount({ store });
    const select = vi.fn();
    el.addEventListener('mmdx-style-select', (e) => select((e as CustomEvent).detail.id));
    const items = useMenu(root);
    expect(root.querySelector('.ed-use')!.getAttribute('aria-expanded')).toBe('true');
    expect([...root.querySelectorAll('.ed-menu-list .mmdx-sect')].map((x) => x.textContent)).toEqual(['Built in', 'Saved']);
    expect(items.map((b) => [b.querySelector('.mmdx-menu-label')!.textContent, b.getAttribute('aria-checked')])).toEqual([
      ['Clean', 'false'], ['Sketch', 'false'], ['Mermaid', 'true'], ['Team', 'false'], ['Import…', null],
    ]);
    items[1]!.click();
    await tick();
    expect(select).toHaveBeenLastCalledWith('sketch');
    expect(el.styleId).toBe('sketch');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Sketch copy');
    expect(root.querySelector('.ed-slider output')!.textContent).toBe('60%');
    expect(root.querySelector('.ed-fillb.on')!.getAttribute('data-value')).toBe('hachure');
    expect(el.instance!.draftStyle).toEqual({ id: 'sketch-copy', name: 'Sketch copy', extends: 'sketch', schemaVersion: 1 });
    expect(el.dirty).toBe(false);
    // unsaved changes: Cancel stays, Don't save loads the other style
    slide(root, 'Hand-drawn', 20);
    use(root, 'Clean');
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Cancel').click();
    await tick();
    expect(el.styleId).toBe('sketch');
    expect(el.instance!.draftStyle!.look).toEqual({ handDrawn: 20 });
    use(root, 'Clean');
    await tick();
    button(root.querySelector('.mmdx-dialog')!, "Don't save").click();
    await tick();
    expect(el.styleId).toBe('clean');
    expect(el.dirty).toBe(false);
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Clean copy');
  });

  it('controls write only what changed; Save stores a new style, then edits it in place; Save as new copies it', async () => {
    const { el, store, root } = await mount({ attrs: { 'style-id': 'clean' } });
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
    expect(d.sequence?.message?.arrow).toBe('none');
    expect(d.flowchart?.node?.fontSize).toBe(21);
    // the name, on Global
    const name = root.querySelector<HTMLInputElement>('.ed-name')!;
    name.value = 'Brand';
    name.dispatchEvent(new Event('input'));
    expect(await el.save()).toBe(true);
    const file = await store.get('brand');
    expect(file).toMatchObject({ id: 'brand', name: 'Brand', extends: 'clean', schemaVersion: 1, look: { handDrawn: 40, fillStyle: 'dots' } });
    expect(saved).toHaveBeenCalledTimes(1);
    expect(getShared().themes.style('brand').flowchart?.node?.radius).toBe(20);
    expect(el.dirty).toBe(false);
    expect(el.instance!.styleId).toBe('brand');
    expect(root.querySelector('.ed-status')!.textContent).toBe('');
    // edited in place: a further change keeps what was saved and adds to it
    slide(root, 'Line weight', 2);
    expect(await el.save()).toBe(true);
    expect((await store.get('brand')).flowchart?.node).toMatchObject({ radius: 20, strokeWidth: 3.2 });
    // Save as new (⋯): a copy, which the draft then edits; the original stays
    root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
    expect([...root.querySelectorAll('.ed-menu-list [role=menuitem]')].map((b) => b.textContent)).toEqual(['Save as new', 'Export']);
    button(root.querySelector('.ed-menu-list')!, 'Save as new').click();
    await tick(10);
    expect((await store.list()).map((i) => i.id).sort()).toEqual(['brand', 'brand-copy']);
    expect(await store.get('brand-copy')).toMatchObject({ name: 'Brand copy', extends: 'clean', look: { handDrawn: 40, fillStyle: 'dots' }, flowchart: { node: { radius: 20, strokeWidth: 3.2 } } });
    expect(el.instance!.styleId).toBe('brand-copy');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Brand copy');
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

  it('a type’s page has only that type’s own settings, by item; each resets; the tab has a dot while one differs', async () => {
    const { el, root } = await mount({ attrs: { 'style-id': 'clean' } });
    tab(root, 'flowchart').click();
    // none of Global's settings
    expect(root.querySelector('.ed-controls [data-key]')).toBeNull();
    expect(root.querySelector('.ed-controls .ed-slider')).toBeNull();
    expect(root.querySelector('.ed-controls .ed-name')).toBeNull();
    expect([...root.querySelectorAll('.ed-group > .ed-h')].map((x) => x.textContent)).toEqual(['Nodes', 'Groups', 'Connectors']);
    expect([...root.querySelectorAll<HTMLElement>('.ed-adv-f')].map((f) => f.dataset['path'])).toEqual(['flowchart.node.fill', 'flowchart.group.fill', 'flowchart.group.titleAlign', 'flowchart.edge.dash']);
    const fill = item(root, 'flowchart.node.fill').querySelector('select')!;
    expect(fill.getAttribute('aria-label')).toBe('Nodes: Fill');
    expect(fill.value).toBe('@paper');
    const reset = item(root, 'flowchart.node.fill').querySelector<HTMLButtonElement>('.ed-unset')!;
    expect(reset.hidden).toBe(true);
    expect(tab(root, 'flowchart').classList.contains('ed-changed')).toBe(false);
    change(fill, '@sky');
    expect(el.instance!.draftStyle!.flowchart).toEqual({ node: { fill: '@sky' } });
    expect(reset.hidden).toBe(false);
    expect(item(root, 'flowchart.node.fill').classList.contains('over')).toBe(true);
    expect(tab(root, 'flowchart').classList.contains('ed-changed')).toBe(true);
    expect(tab(root, 'flowchart').getAttribute('aria-label')).toBe('Flowchart, changed');
    reset.click();
    expect(el.instance!.draftStyle!.flowchart).toBeUndefined();
    expect(tab(root, 'flowchart').classList.contains('ed-changed')).toBe(false);
    // the loaded style's value again is no change
    change(item(root, 'flowchart.group.titleAlign').querySelector('select')!, 'left');
    expect(el.instance!.draftStyle!.flowchart?.group?.titleAlign).toBe('left');
    change(item(root, 'flowchart.group.titleAlign').querySelector('select')!, 'center');
    expect(tab(root, 'flowchart').classList.contains('ed-changed')).toBe(false);
    tab(root, 'sequence').click();
    expect([...root.querySelectorAll('.ed-group > .ed-h')].map((x) => x.textContent)).toEqual(['Participants', 'Messages', 'Notes', 'Blocks', 'Boxes']);
    expect([...root.querySelectorAll<HTMLElement>('.ed-adv-f')].map((f) => f.dataset['path'])).toEqual([
      'sequence.participant.fill', 'sequence.layout.mirror', 'sequence.message.labelOnLine', 'sequence.message.replyDash',
      'sequence.note.fill', 'sequence.block.fill', 'sequence.block.showTag', 'sequence.layout.blockSpan',
      'sequence.box.pad', 'sequence.box.padTop',
    ]);
    // Clean's reply dash is none of the choices: offered as it is
    expect(item(root, 'sequence.message.replyDash').querySelector('select')!.value).toBe('4 3');
    change(item(root, 'sequence.layout.blockSpan').querySelector('select')!, 'touched');
    expect(el.instance!.draftStyle!.sequence?.layout?.blockSpan).toBe('touched');
    tab(root, 'er').click();
    expect([...root.querySelectorAll('.ed-group > .ed-h')].map((x) => x.textContent)).toEqual(['Tables', 'Relationships']);
    change(item(root, 'er.entity.showTypes').querySelector('input')!, true);
    expect(el.instance!.draftStyle!.er?.entity?.['showTypes']).toBe(true);
    tab(root, 'state').click();
    expect([...root.querySelectorAll<HTMLElement>('.ed-adv-f')].map((f) => f.dataset['path'])).toEqual(['state.node.fill', 'state.composite.fill', 'state.transition.dash', 'state.note.fill']);
    tab(root, 'mindmap').click();
    expect([...root.querySelectorAll<HTMLElement>('.ed-adv-f')].map((f) => f.dataset['path'])).toEqual(['mindmap.root.fill', 'mindmap.branch.width']);
    expect([...root.querySelectorAll('.ed-pages .ed-changed')].map((b) => b.getAttribute('data-tab'))).toEqual(['sequence', 'er']);
  });

  it('the Sequence page sets a box\'s padding and the space under its title; Save stores them', async () => {
    const { el, store, root } = await mount({ attrs: { 'style-id': 'clean' } });
    tab(root, 'sequence').click();
    const pad = item(root, 'sequence.box.pad').querySelector<HTMLInputElement>('input[type=number]')!;
    const gap = item(root, 'sequence.box.padTop').querySelector<HTMLInputElement>('input[type=number]')!;
    expect(pad.getAttribute('aria-label')).toBe('Boxes: Padding');
    expect(gap.getAttribute('aria-label')).toBe('Boxes: Space under the title');
    // Clean's values
    expect([pad.value, gap.value]).toEqual(['12', '18']);
    pad.value = '20';
    pad.dispatchEvent(new Event('input'));
    gap.value = '30';
    gap.dispatchEvent(new Event('input'));
    // out of range: ignored
    gap.value = '500';
    gap.dispatchEvent(new Event('input'));
    expect(el.instance!.draftStyle!.sequence?.box).toEqual({ pad: 20, padTop: 30 });
    expect(item(root, 'sequence.box.pad').classList.contains('over')).toBe(true);
    const name = (tab(root, 'global').click(), root.querySelector<HTMLInputElement>('.ed-name')!);
    name.value = 'Roomy';
    name.dispatchEvent(new Event('input'));
    expect(await el.save()).toBe(true);
    expect((await store.get('roomy')).sequence?.box).toEqual({ pad: 20, padTop: 30 });
    expect(getShared().themes.style('roomy').sequence?.box).toMatchObject({ pad: 20, padTop: 30 });
  });

  it('undo covers every page’s edits; switching pages is no undo step; the dirty state follows any page', async () => {
    const { el, root } = await mount();
    const dirty = vi.fn();
    el.addEventListener('mmdx-style-dirty', (e) => dirty((e as CustomEvent).detail.dirty));
    tab(root, 'mindmap').click();
    expect(el.dirty).toBe(false);
    change(item(root, 'mindmap.root.fill').querySelector('select')!, '@sky');
    expect(el.dirty).toBe(true);
    expect(dirty).toHaveBeenLastCalledWith(true);
    tab(root, 'global').click();
    slide(root, 'Hand-drawn', 30);
    el.undo();
    expect(el.instance!.currentPage).toBe('global');
    expect(el.instance!.draftStyle!.look).toBeUndefined();
    expect(el.instance!.draftStyle!.mindmap?.root?.fill).toBe('@sky');
    el.undo();
    expect(el.instance!.draftStyle!.mindmap).toBeUndefined();
    expect(el.dirty).toBe(false);
    expect(el.instance!.currentPage).toBe('global');
    el.redo();
    tab(root, 'mindmap').click();
    expect(item(root, 'mindmap.root.fill').classList.contains('over')).toBe(true);
    expect(tab(root, 'mindmap').classList.contains('ed-changed')).toBe(true);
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

  it('style-id loads a saved style for editing; can-delete deletes it from the menu, back to a new draft', async () => {
    const store = memoryStyleStore([TEAM]);
    const { el, root } = await mount({ store, attrs: { 'style-id': 'team', 'can-delete': '' } });
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Team');
    expect(root.querySelector('.ed-slider output')!.textContent).toBe('20%');
    expect(el.instance!.draftStyle).toEqual({ id: 'team', name: 'Team', extends: 'clean', look: { handDrawn: 20 }, schemaVersion: 1 });
    expect(root.querySelector('.ed-status')!.textContent).toBe('');
    expect(root.querySelector<HTMLButtonElement>('.ed-save')!.disabled).toBe(true);
    root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
    expect([...root.querySelectorAll('.ed-menu-list [role=menuitem]')].map((b) => b.textContent)).toEqual(['Save as new', 'Export', 'Delete']);
    button(root.querySelector('.ed-menu-list')!, 'Delete').click();
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Delete').click();
    await tick(10);
    expect(await store.list()).toEqual([]);
    expect(el.styleId).toBe('mermaid');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('My style');
    // an unknown style-id: a new draft
    const other = await mount({ attrs: { 'style-id': 'nope' } });
    expect(other.el.instance!.startedFrom).toBe('mermaid');
  });

  it('import: a built-in id or an invalid file is refused; a valid one loads into the draft, and Save stores it under its id', async () => {
    const { el, store, root } = await mount();
    const p = el.instance!.importText(JSON.stringify({ id: 'clean', name: 'Mine' }));
    await tick(10);
    expect(root.querySelector('.mmdx-dialog')!.textContent).toContain('A built-in style is called "clean"');
    root.querySelector<HTMLButtonElement>('.mmdx-dialog button.primary')!.click();
    expect(await p).toBe(false);
    expect(await el.instance!.importText(JSON.stringify({ id: 'mine', name: 'Mine', look: { handDrawn: 50 }, er: { entity: { mode: 'table' } } }))).toBe(true);
    expect(await store.list()).toEqual([]);
    expect(el.dirty).toBe(true);
    expect(el.instance!.startedFrom).toBe('mine');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Mine');
    expect(root.querySelector('.ed-slider output')!.textContent).toBe('50%');
    // nothing of the list is ticked
    expect(useMenu(root).filter((b) => b.getAttribute('aria-checked') === 'true')).toEqual([]);
    tab(root, 'er').click();
    expect(item(root, 'er.entity.mode').querySelector('select')!.value).toBe('table');
    expect(await el.save()).toBe(true);
    expect(await store.get('mine')).toMatchObject({ id: 'mine', name: 'Mine', extends: 'clean', schemaVersion: 1, look: { handDrawn: 50 }, er: { entity: { mode: 'table' } } });
    expect(el.instance!.styleId).toBe('mine');
    expect(el.dirty).toBe(false);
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
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.disabled).toBe(true);
    // Use style still loads a style to look at; Import is off
    expect(root.querySelector<HTMLButtonElement>('.ed-use')!.disabled).toBe(false);
    expect(useMenu(root).find((b) => b.textContent === 'Import…')!.disabled).toBe(true);
    expect(await el.save()).toBe(false);
  });
});
