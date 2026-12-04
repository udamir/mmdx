// @vitest-environment jsdom
// <mmdx-theme-editor> (design 006): the controls on the left half, the preview of the theme in each style on the right;
// a built-in theme starts a copy, a saved one is edited in place; saved through the store and the shared registry.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryThemeStore } from '../../src/adapters/themes.js';
import { type ThemeStore } from '../../src/ports.js';
import { memoryStorage } from '../../src/adapters/storage.js';
import { getShared } from '../../src/platform/config.js';
import { BUILTIN_THEMES } from '../../src/core/theme/builtin.js';
import type { ThemeFile } from '../../src/core/theme/types.js';
import { defineThemeEditor, type MmdxThemeEditorElement } from '../../src/elements/theme-editor.js';

defineThemeEditor();

const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const SUN: ThemeFile = { id: 'sun', name: 'Sun', extends: 'default-light', appearance: 'light' };

async function mount(opts: { store?: ThemeStore; theme?: string; attrs?: Record<string, string> } = {}) {
  const el = document.createElement('mmdx-theme-editor') as MmdxThemeEditorElement;
  const store = opts.store ?? memoryThemeStore();
  el.store = store;
  el.storage = memoryStorage();
  if (opts.theme) el.setAttribute('theme', opts.theme);
  for (const [k, v] of Object.entries(opts.attrs ?? {})) el.setAttribute(k, v);
  document.body.append(el);
  await el.ready;
  const root = el.shadowRoot!;
  return { el, store, root };
}

/** Picks a colour in the chip `sel` (a native colour input). */
function pick(root: ParentNode, sel: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(`${sel} input[type=color]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}
const button = (root: ParentNode, text: string): HTMLButtonElement => [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)!;
const startFrom = (root: ShadowRoot): HTMLSelectElement => root.querySelector<HTMLSelectElement>('select.ed-start')!;
const flush = (el: MmdxThemeEditorElement): void => (el.instance as unknown as { preview: { flush(): void } }).preview.flush();

afterEach(() => {
  document.body.replaceChildren();
});

describe('<mmdx-theme-editor>', () => {
  it('two halves: the controls on the left, the preview of the theme in each style on the right', async () => {
    const { el, root } = await mount();
    const body = root.querySelector('.ed-body')!;
    expect([...body.children].map((c) => c.className)).toEqual(['ed-controls', 'ed-side']);
    // Default Light opens as a new copy
    expect(el.theme).toBe('default-light');
    expect(startFrom(root).value).toBe('default-light');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('My theme');
    expect(root.querySelector('.ed-status')!.textContent).toBe('New, from Default Light');
    // Start from: the themes grouped Light / Dark
    expect([...startFrom(root).querySelectorAll('optgroup')].map((g) => g.label)).toEqual(['Light', 'Dark']);
    // four base colours and six accents, each accent with its pale fill
    expect([...root.querySelectorAll<HTMLElement>('.ed-swatch')].map((s) => s.dataset['swatch'])).toEqual(['bg', 'surface', 'text', 'lines']);
    expect([...root.querySelectorAll<HTMLElement>('.ed-acc')].map((s) => s.dataset['swatch'])).toEqual(['blue', 'orange', 'green', 'purple', 'red', 'yellow']);
    expect(root.querySelector<HTMLElement>('.ed-acc[data-swatch="blue"] .ed-pale')!.style.background).not.toBe('');
    flush(el);
    // the large preview and one thumbnail per style, drawn by the production renderer
    expect(root.querySelector('.ed-big svg [data-kind="node"]')).not.toBeNull();
    expect([...root.querySelectorAll('.ed-thumb .ed-cap')].map((c) => c.textContent)).toEqual(['Clean', 'Sketch', 'Mermaid']);
    expect(root.querySelector('.ed-thumb.on')!.getAttribute('data-variant')).toBe('clean');
    expect(root.querySelector('.ed-badge')!.textContent).toMatch(/^Text on surface [\d.]+:1 AA$/);
  });

  it('a swatch edit derives its colours only, updates the preview; Save stores a new theme and edits it in place', async () => {
    const { el, store, root } = await mount();
    const dirty = vi.fn(), saved = vi.fn();
    el.addEventListener('mmdx-theme-dirty', (e) => dirty((e as CustomEvent).detail));
    el.addEventListener('mmdx-theme-saved', (e) => saved((e as CustomEvent).detail));
    flush(el);
    const before = root.querySelector('.ed-big svg');
    const thumb = root.querySelector('.ed-thumb svg');
    const pale = root.querySelector<HTMLElement>('.ed-acc[data-swatch="blue"] .ed-pale')!.style.background;
    pick(root, '.ed-acc[data-swatch="blue"]', '#0055ff');
    expect(el.dirty).toBe(true);
    expect(dirty).toHaveBeenLastCalledWith({ id: 'my-theme', dirty: true });
    expect(root.querySelector('.ed-status')!.textContent).toBe('Unsaved changes');
    // the pale fill follows at once; the palette changes only blue's colours
    expect(root.querySelector<HTMLElement>('.ed-acc[data-swatch="blue"] .ed-pale')!.style.background).not.toBe(pale);
    const draft = el.instance!.draftTheme!;
    expect(draft.extends).toBe('default-light');
    expect(draft.palette!['azure']).toBe('#0055ff');
    expect(draft.palette!['ink']).toBeUndefined();
    // the preview repaints every picture of the theme
    flush(el);
    expect(root.querySelector('.ed-big svg')).not.toBe(before);
    expect(root.querySelector('.ed-thumb svg')).not.toBe(thumb);

    expect(await el.save()).toBe(true);
    const file = await store.get('my-theme');
    expect(file).toMatchObject({ id: 'my-theme', name: 'My theme', extends: 'default-light', schemaVersion: 2 });
    expect(file.palette!['azure']).toBe('#0055ff');
    expect(saved).toHaveBeenCalledTimes(1);
    expect(getShared().themes.raw('my-theme')?.palette?.['azure']).toBe('#0055ff');
    // edited in place from now on
    expect(el.dirty).toBe(false);
    expect(el.theme).toBe('my-theme');
    expect(startFrom(root).value).toBe('my-theme');
    expect(root.querySelector('.ed-status')!.textContent).toBe('');
    pick(root, '.ed-swatch[data-swatch="text"]', '#222244');
    expect(await el.save()).toBe(true);
    expect((await store.get('my-theme')).palette!['ink']).toBe('#222244');
    expect((await store.list()).map((i) => i.id)).toEqual(['my-theme']);
  });

  it('built-in themes are read only: starting from one and saving makes a copy', async () => {
    const store = memoryThemeStore(BUILTIN_THEMES);
    const { el, root } = await mount({ store, theme: 'default-dark' });
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Default Dark copy');
    pick(root, '.ed-swatch[data-swatch="bg"]', '#101010');
    expect(await el.save()).toBe(true);
    expect((await store.get('default-dark')).palette?.['page']).not.toBe('#101010');
    const copy = await store.get('default-dark-copy');
    expect(copy).toMatchObject({ extends: 'default-dark', appearance: 'dark', counterpart: 'default-light' });
    expect(copy.palette!['page']).toBe('#101010');
    // the built-in partner keeps its own link
    expect((await store.get('default-light')).counterpart).toBe('default-dark');
  });

  it('a saved theme opens for editing; an untouched copy of a built-in is identical to it', async () => {
    const store = memoryThemeStore([SUN]);
    const { el, root } = await mount({ store, theme: 'sun' });
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Sun');
    expect(el.dirty).toBe(false);
    expect(el.instance!.draftTheme!.palette).toEqual({});
    const name = root.querySelector<HTMLInputElement>('.ed-name')!;
    name.value = 'Sunny';
    name.dispatchEvent(new Event('input'));
    expect(await el.save()).toBe(true);
    expect((await store.get('sun')).name).toBe('Sunny');
    expect(await el.select('default-light')).toBe(true);
    expect(el.instance!.draftTheme!.palette).toEqual({});
  });

  it('⌘/Ctrl+S saves; mmdx-theme-save is cancelable', async () => {
    const store = memoryThemeStore([SUN]);
    const { el, root } = await mount({ store, theme: 'sun' });
    el.addEventListener('mmdx-theme-save', (e) => e.preventDefault(), { once: true });
    const name = root.querySelector<HTMLInputElement>('.ed-name')!;
    name.value = 'Renamed';
    name.dispatchEvent(new Event('input'));
    expect(await el.save()).toBe(false);
    expect((await store.get('sun')).name).toBe('Sun');
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: true, metaKey: true, bubbles: true, composed: true, cancelable: true }));
    await tick(10);
    expect((await store.get('sun')).name).toBe('Renamed');
  });

  it('the linked theme offers the other appearance and is kept mutual on save', async () => {
    const themes: ThemeFile[] = [SUN, { id: 'moon', name: 'Moon', extends: 'default-light', appearance: 'dark', counterpart: 'default-light' }];
    const { el, store, root } = await mount({ store: memoryThemeStore(themes), theme: 'sun' });
    const sel = root.querySelector<HTMLSelectElement>('select[aria-label="Dark version"]')!;
    expect([...sel.options].map((o) => o.value)).toEqual(['', 'default-dark', 'moon']);
    sel.value = 'moon';
    sel.dispatchEvent(new Event('change'));
    expect(await el.save()).toBe(true);
    expect((await store.get('sun')).counterpart).toBe('moon');
    expect((await store.get('moon')).counterpart).toBe('sun');
    // the appearance switch relabels the field
    button(root.querySelector('.ed-seg')!, 'Dark').click();
    expect(root.querySelector('select[aria-label="Light version"]')).not.toBeNull();
  });

  it('undo / redo, Reset', async () => {
    const { el, root } = await mount();
    pick(root, '.ed-acc[data-swatch="green"]', '#00aa00');
    expect(el.instance!.draftTheme!.palette!['jade']).toBe('#00aa00');
    el.undo();
    expect(el.instance!.draftTheme!.palette!['jade']).toBeUndefined();
    expect(el.dirty).toBe(false);
    el.redo();
    expect(el.instance!.draftTheme!.palette!['jade']).toBe('#00aa00');
    root.querySelector('.ed-dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, metaKey: true, bubbles: true, composed: true, cancelable: true }));
    expect(el.instance!.draftTheme!.palette!['jade']).toBeUndefined();
    el.redo();
    root.querySelector<HTMLButtonElement>('.ed-reset')!.click();
    expect(el.dirty).toBe(false);
    // the swatch shows the value again
    expect(root.querySelector<HTMLInputElement>('.ed-acc[data-swatch="green"] input')!.value).not.toBe('#00aa00');
  });

  it('Advanced: the role colours, every named colour; a picked colour is pinned, Clear unpins', async () => {
    const { el, root } = await mount();
    root.querySelector<HTMLElement>('.ed-disc summary')!.click();
    const disc = root.querySelector<HTMLDetailsElement>('.ed-disc')!;
    disc.open = true;
    disc.dispatchEvent(new Event('toggle'));
    expect([...root.querySelectorAll<HTMLElement>('.ed-role')].map((r) => r.dataset['role'])).toEqual(['page', 'canvas', 'grid', 'border', 'lifeline']);
    expect(root.querySelector('.ed-dots [data-name="border"]')).toBeNull();
    pick(root, '.ed-dots [data-name="lime"]', '#abcdef');
    expect(el.instance!.draftTheme!.palette!['lime']).toBe('#abcdef');
    expect(root.querySelector('.ed-dots [data-name="lime"]')!.classList.contains('pinned')).toBe(true);
    pick(root, '.ed-role[data-role="border"]', '#123456');
    expect(el.instance!.draftTheme!.palette!['border']).toBe('#123456');
    button(root, 'Clear pinned colours').click();
    expect(el.instance!.draftTheme!.palette!['lime']).toBeUndefined();
    // Advanced stays open across the rebuild
    expect(root.querySelector<HTMLDetailsElement>('.ed-disc')!.open).toBe(true);
  });

  it('a thumbnail makes its style the large preview; only that picture repaints', async () => {
    const { el, root } = await mount();
    flush(el);
    const sketch = root.querySelector<HTMLButtonElement>('.ed-thumb[data-variant="sketch"]')!;
    const thumbSvg = sketch.querySelector('svg');
    const big = root.querySelector('.ed-big svg');
    sketch.click();
    flush(el);
    expect(sketch.classList.contains('on')).toBe(true);
    expect(root.querySelector('.ed-big')!.getAttribute('data-variant')).toBe('sketch');
    expect(root.querySelector('.ed-big svg')).not.toBe(big);
    expect(sketch.querySelector('svg')).toBe(thumbSvg);
    // another diagram type: every picture
    root.querySelector<HTMLButtonElement>('.ed-tabs [data-tab="sequence"]')!.click();
    flush(el);
    expect(root.querySelector('.ed-big')!.getAttribute('data-type')).toBe('sequence');
    expect(root.querySelector('.ed-big svg [data-kind="participant"]')).not.toBeNull();
  });

  it('importing an invalid file shows the errors and saves nothing; a valid one is saved and opened', async () => {
    const { el, store, root } = await mount();
    const bad = { id: 'evil', name: 'Evil', palette: { red: 'url(javascript:alert(1))' }, flowchart: { node: { fill: 'red" onload="x' } } };
    const p = el.instance!.importText(JSON.stringify(bad));
    await tick(10);
    const dlg = root.querySelector('.mmdx-dialog')!;
    expect(dlg.textContent).toContain('Not a valid theme file');
    expect(dlg.textContent).toContain('palette.red');
    dlg.querySelector<HTMLButtonElement>('button.primary')!.click();
    expect(await p).toBe(false);
    expect((await store.list()).map((t) => t.id)).not.toContain('evil');
    const q = el.instance!.importText('{ nope');
    await tick(10);
    expect(root.querySelector('.mmdx-dialog')!.textContent).toContain('Not JSON');
    root.querySelector<HTMLButtonElement>('.mmdx-dialog button.primary')!.click();
    expect(await q).toBe(false);
    expect(await el.instance!.importText(JSON.stringify({ id: 'mine', name: 'Mine', palette: { lime: '#00ff00' } }))).toBe(true);
    expect(await store.get('mine')).toMatchObject({ extends: 'default-light', schemaVersion: 2 });
    expect(el.theme).toBe('mine');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Mine');
  });

  it('switching with unsaved changes asks first; a version conflict offers overwrite / reload', async () => {
    const store = memoryThemeStore([SUN]);
    const { el, root } = await mount({ store, theme: 'sun' });
    const name = root.querySelector<HTMLInputElement>('.ed-name')!;
    name.value = 'Mine';
    name.dispatchEvent(new Event('input'));
    await store.save({ ...(await store.get('sun')), name: 'Theirs' }, {});
    const p = el.save();
    await tick(10);
    const dlg = root.querySelector('.mmdx-dialog')!;
    expect(dlg.textContent).toContain('changed elsewhere');
    button(dlg, 'Overwrite').click();
    expect(await p).toBe(true);
    expect((await store.get('sun')).name).toBe('Mine');
    name.value = 'Again';
    name.dispatchEvent(new Event('input'));
    const sw = el.select('default-light');
    await tick(10);
    expect(root.querySelector('.mmdx-dialog')!.textContent).toContain('Save the changes to "Again"?');
    button(root.querySelector('.mmdx-dialog')!, 'Cancel').click();
    expect(await sw).toBe(false);
    expect(el.theme).toBe('sun');
  });

  it('a theme attribute switch the user cancels puts the attribute back to the open theme', async () => {
    const { el, root } = await mount({ store: memoryThemeStore([SUN]), theme: 'sun' });
    const name = root.querySelector<HTMLInputElement>('.ed-name')!;
    name.value = 'Unsaved';
    name.dispatchEvent(new Event('input'));
    el.setAttribute('theme', 'default-light');
    await tick(10);
    expect(root.querySelector('.mmdx-dialog')!.textContent).toContain('Save the changes to "Unsaved"?');
    button(root.querySelector('.mmdx-dialog')!, 'Cancel').click();
    await tick(10);
    expect(el.theme).toBe('sun');
    expect(el.getAttribute('theme')).toBe('sun');
  });

  it('can-edit="false" is read only: Start from still browses, the menu offers Export only', async () => {
    const { el, root } = await mount({ attrs: { 'can-edit': 'false' } });
    expect(root.querySelector<HTMLInputElement>('.ed-swatch input')!.disabled).toBe(true);
    expect(startFrom(root).disabled).toBe(false);
    expect(root.querySelector<HTMLButtonElement>('.ed-save')!.disabled).toBe(true);
    expect(root.querySelector<HTMLElement>('.ed-ro')!.hidden).toBe(false);
    root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
    expect([...root.querySelectorAll('.ed-menu-list [role=menuitem]')].map((b) => b.textContent)).toEqual(['Export']);
    expect(await el.save()).toBe(false);
  });

  it('the menu deletes a saved theme (can-delete) and opens Default Light', async () => {
    const store = memoryThemeStore([SUN]);
    const { el, root } = await mount({ store, theme: 'sun', attrs: { 'can-delete': '' } });
    root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
    expect([...root.querySelectorAll('.ed-menu-list [role=menuitem]')].map((b) => b.textContent)).toEqual(['Import…', 'Export', 'Delete']);
    button(root.querySelector('.ed-menu-list')!, 'Delete').click();
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Delete').click();
    await tick(10);
    expect((await store.list()).map((i) => i.id)).toEqual([]);
    expect(el.theme).toBe('default-light');
  });

  it('dialog presentation: Esc and the close button ask about unsaved changes, then close with mmdx-theme-close', async () => {
    const { el, root } = await mount({ attrs: { presentation: 'dialog' } });
    const closed = vi.fn();
    el.addEventListener('mmdx-theme-close', closed);
    const frame = root.querySelector<HTMLElement>('.ed-overlay')!;
    expect(frame.hidden).toBe(false);
    expect(root.querySelector('.ed-dialog')!.getAttribute('role')).toBe('dialog');
    root.querySelector<HTMLButtonElement>('.ed-close')!.click();
    await tick();
    expect(frame.hidden).toBe(true);
    expect(closed).toHaveBeenCalledTimes(1);
    el.open();
    expect(frame.hidden).toBe(false);
  });
});
