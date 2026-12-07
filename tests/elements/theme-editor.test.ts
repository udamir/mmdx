// @vitest-environment jsdom
// <mmdx-theme-editor> (design 006): the pages (Colours, All colours) across the top, the page's controls on the left
// half, the preview of the theme in each style on the right, one diagram type at a time. The editor opens a draft with
// stock Mermaid's colours; Use theme loads a theme into it (a built-in or the site's as a copy, a saved one edited in
// place), Import a file; saved through the store and the shared registry.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryThemeStore } from '../../src/adapters/themes.js';
import type { ThemeSource, ThemeStore } from '../../src/ports.js';
import { memoryStorage } from '../../src/adapters/storage.js';
import { getShared } from '../../src/platform/config.js';
import { BUILTIN_THEMES } from '../../src/core/theme/builtin.js';
import type { ThemeFile } from '../../src/core/theme/types.js';
import { defineThemeEditor, type MmdxThemeEditorElement } from '../../src/elements/theme-editor.js';

defineThemeEditor();

const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const SUN: ThemeFile = { id: 'sun', name: 'Sun', extends: 'default-light', appearance: 'light' };
/** The shipped theme files a site serves (read only). */
const SHIPPED = ['github-light', 'github-dark', 'mermaid-default', 'mermaid-dark'].map((id) => JSON.parse(readFileSync(resolve(__dirname, '../../themes', `${id}.theme.json`), 'utf8')) as ThemeFile);
const site: ThemeSource = {
  list: async () => SHIPPED.map((f) => ({ id: f.id, name: f.name!, appearance: f.appearance!, extends: f.extends ?? null })),
  get: async (id) => SHIPPED.find((f) => f.id === id)!,
};

async function mount(opts: { store?: ThemeStore; theme?: string; source?: ThemeSource; attrs?: Record<string, string> } = {}) {
  const el = document.createElement('mmdx-theme-editor') as MmdxThemeEditorElement;
  const store = opts.store ?? memoryThemeStore();
  el.store = store;
  el.storage = memoryStorage();
  if (opts.source) el.source = opts.source;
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
const tab = (root: ParentNode, page: string): HTMLButtonElement => root.querySelector<HTMLButtonElement>(`.ed-pages [role=tab][data-tab="${page}"]`)!;
/** Opens Use theme and returns its items. */
const useMenu = (root: ParentNode): HTMLButtonElement[] => {
  root.querySelector<HTMLButtonElement>('.ed-use')!.click();
  return [...root.querySelectorAll<HTMLButtonElement>('.ed-menu-list [role^=menuitem]')];
};
const use = (root: ParentNode, name: string): void => useMenu(root).find((b) => b.querySelector('.mmdx-menu-label')?.textContent === name)!.click();
const menuItems = (root: ParentNode): (string | null)[] => {
  root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
  return [...root.querySelectorAll('.ed-menu-list [role=menuitem]')].map((b) => b.textContent);
};
const rename = (root: ParentNode, v: string): void => {
  const name = root.querySelector<HTMLInputElement>('.ed-name')!;
  name.value = v;
  name.dispatchEvent(new Event('input'));
};
const flush = (el: MmdxThemeEditorElement): void => (el.instance as unknown as { preview: { flush(): void } }).preview.flush();

afterEach(() => {
  document.body.replaceChildren();
});

describe('<mmdx-theme-editor>', () => {
  it('opens a new draft with stock Mermaid’s colours: the name on Colours, the pages across the top, Use theme in the header', async () => {
    const { el, root } = await mount({ source: site });
    expect([...root.querySelector('.ed-body')!.children].map((c) => c.className)).toEqual(['ed-controls', 'ed-side']);
    // the pages across the top, above both halves; no Start from
    expect(root.querySelector('.ed-top + .ed-body')).not.toBeNull();
    expect(root.querySelector('.ed-controls select:not([aria-label])')).toBeNull();
    const pages = root.querySelector('.ed-top [role=tablist]')!;
    expect(pages.getAttribute('aria-label')).toBe('Theme settings');
    expect([...pages.querySelectorAll('[role=tab]')].map((b) => [b.textContent, b.getAttribute('aria-selected')])).toEqual([['Colours', 'true'], ['All colours', 'false']]);
    const panel = root.querySelector('.ed-controls')!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(tab(root, 'colours').id);
    // Use theme before the ⋯ menu
    const head = root.querySelector('.ed-head')!;
    expect(head.querySelector('.ed-use + .ed-menu')).not.toBeNull();
    expect(head.querySelector('.ed-use')!.textContent).toBe('Use theme');
    // the draft: Mermaid Default's colours, a new theme
    expect(el.theme).toBe('mermaid-default');
    expect(el.instance!.startedFrom).toBe('mermaid-default');
    expect(el.dirty).toBe(false);
    expect(el.instance!.draftTheme).toEqual({ id: 'my-theme', name: 'My theme', extends: 'mermaid-default', appearance: 'light', counterpart: 'mermaid-dark', schemaVersion: 2, palette: {} });
    expect(root.querySelector('.ed-status')!.textContent).toBe('New, from Mermaid Default');
    expect(root.querySelector<HTMLButtonElement>('.ed-save')!.disabled).toBe(false);
    // Colours: the name first, then the appearance and the linked theme, four base colours and six accents
    expect(panel.firstElementChild!.querySelector<HTMLInputElement>('input.ed-name')!.value).toBe('My theme');
    expect(panel.firstElementChild!.querySelector('label')!.textContent).toBe('Name');
    expect(root.querySelector<HTMLSelectElement>('select[aria-label="Dark version"]')!.value).toBe('mermaid-dark');
    expect([...root.querySelectorAll<HTMLElement>('.ed-swatch')].map((s) => s.dataset['swatch'])).toEqual(['bg', 'surface', 'text', 'lines']);
    expect([...root.querySelectorAll<HTMLElement>('.ed-acc')].map((s) => s.dataset['swatch'])).toEqual(['blue', 'orange', 'green', 'purple', 'red', 'yellow']);
    expect(root.querySelector<HTMLElement>('.ed-acc[data-swatch="blue"] .ed-pale')!.style.background).not.toBe('');
    expect(root.querySelector('.ed-role')).toBeNull();
    flush(el);
    // the large preview and one thumbnail per style, drawn by the production renderer
    expect(root.querySelector('.ed-big svg [data-kind="node"]')).not.toBeNull();
    expect([...root.querySelectorAll('.ed-thumb .ed-cap')].map((c) => c.textContent)).toEqual(['Clean', 'Sketch', 'Mermaid']);
    expect(root.querySelector('.ed-thumb.on')!.getAttribute('data-variant')).toBe('clean');
    expect(root.querySelector('.ed-badge')!.textContent).toMatch(/^Text on surface [\d.]+:1 AA$/);
  });

  it('the new draft follows the UI: Mermaid Dark while dark; without the shipped themes, Default Light / Default Dark', async () => {
    const select = vi.fn();
    const { el, root } = await mount({ source: site, attrs: { ui: 'dark' } });
    el.addEventListener('mmdx-theme-select', (e) => select((e as CustomEvent).detail.id));
    expect(el.theme).toBe('mermaid-dark');
    expect(root.querySelector('.ed-status')!.textContent).toBe('New, from Mermaid Dark');
    expect(el.instance!.draftTheme).toMatchObject({ extends: 'mermaid-dark', appearance: 'dark', counterpart: 'mermaid-default' });
    // untouched, it switches with the UI
    el.setAttribute('ui', 'light');
    await tick();
    expect(el.theme).toBe('mermaid-default');
    expect(select).toHaveBeenLastCalledWith('mermaid-default');
    // changed, it stays
    pick(root, '.ed-acc[data-swatch="red"]', '#aa0000');
    el.setAttribute('ui', 'dark');
    await tick();
    expect(el.theme).toBe('mermaid-default');
    expect(el.dirty).toBe(true);
    const bare = await mount();
    expect(bare.el.theme).toBe('default-light');
    expect(bare.root.querySelector('.ed-status')!.textContent).toBe('New, from Default Light');
    const dark = await mount({ attrs: { ui: 'dark' } });
    expect(dark.el.theme).toBe('default-dark');
  });

  it('Use theme lists the themes (the draft’s ticked) and Import; a built-in or site theme loads as a copy, asking first about unsaved changes', async () => {
    const { el, root } = await mount({ source: site, store: memoryThemeStore([SUN]) });
    const select = vi.fn();
    el.addEventListener('mmdx-theme-select', (e) => select((e as CustomEvent).detail.id));
    const items = useMenu(root);
    expect(root.querySelector('.ed-use')!.getAttribute('aria-expanded')).toBe('true');
    expect([...root.querySelectorAll('.ed-menu-list .mmdx-sect')].map((x) => x.textContent)).toEqual(['Built in', 'From this site', 'Saved']);
    expect(items.map((b) => [b.querySelector('.mmdx-menu-label')!.textContent, b.getAttribute('aria-checked')])).toEqual([
      ['Default Light', 'false'], ['Default Dark', 'false'], ['GitHub Light', 'false'], ['GitHub Dark', 'false'], ['Mermaid Default', 'true'], ['Mermaid Dark', 'false'],
      ['Sun', 'false'], ['Import…', null],
    ]);
    items[2]!.click();
    await tick();
    expect(select).toHaveBeenLastCalledWith('github-light');
    expect(el.theme).toBe('github-light');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('GitHub Light copy');
    expect(root.querySelector('.ed-status')!.textContent).toBe('New, from GitHub Light');
    expect(el.instance!.draftTheme).toMatchObject({ id: 'github-light-copy', extends: 'github-light', counterpart: 'github-dark', palette: {} });
    expect(el.dirty).toBe(false);
    // unsaved changes: Cancel stays, Don't save loads the other theme
    pick(root, '.ed-acc[data-swatch="green"]', '#00aa00');
    use(root, 'Default Dark');
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Cancel').click();
    await tick();
    expect(el.theme).toBe('github-light');
    expect(el.instance!.draftTheme!.palette!['jade']).toBe('#00aa00');
    use(root, 'Default Dark');
    await tick();
    button(root.querySelector('.mmdx-dialog')!, "Don't save").click();
    await tick();
    expect(el.theme).toBe('default-dark');
    expect(el.dirty).toBe(false);
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Default Dark copy');
    // a saved theme is edited in place
    use(root, 'Sun');
    await tick();
    expect(el.instance!.themeId).toBe('sun');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Sun');
    expect(root.querySelector('.ed-status')!.textContent).toBe('');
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
    expect(root.querySelector('.ed-status')!.textContent).toBe('');
    expect(root.querySelector<HTMLButtonElement>('.ed-save')!.disabled).toBe(true);
    pick(root, '.ed-swatch[data-swatch="text"]', '#222244');
    expect(await el.save()).toBe(true);
    expect((await store.get('my-theme')).palette!['ink']).toBe('#222244');
    expect((await store.list()).map((i) => i.id)).toEqual(['my-theme']);
    // Save as new (⋯): a copy, which the draft then edits; the original stays
    expect(menuItems(root)).toEqual(['Save as new', 'Export']);
    button(root.querySelector('.ed-menu-list')!, 'Save as new').click();
    await tick(10);
    expect((await store.list()).map((i) => i.id).sort()).toEqual(['my-theme', 'my-theme-copy']);
    expect(await store.get('my-theme-copy')).toMatchObject({ name: 'My theme copy', extends: 'default-light' });
    expect((await store.get('my-theme-copy')).palette).toMatchObject({ azure: '#0055ff', ink: '#222244' });
    expect(el.instance!.themeId).toBe('my-theme-copy');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('My theme copy');
  });

  it('Save as new leaves the original linked to its partner', async () => {
    const moon: ThemeFile = { id: 'moon', name: 'Moon', extends: 'default-dark', appearance: 'dark', counterpart: 'sun' };
    const store = memoryThemeStore([{ ...SUN, counterpart: 'moon' }, moon]);
    const { el, root } = await mount({ store, theme: 'sun' });
    rename(root, 'Dawn');
    expect(await el.instance!.saveAsNew()).toBe(true);
    expect(await store.get('dawn')).not.toHaveProperty('counterpart');
    expect((await store.get('sun')).counterpart).toBe('moon');
    expect((await store.get('moon')).counterpart).toBe('sun');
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

  it('All colours: the role colours, every named colour; a picked colour is pinned (a dot on the tab), Clear unpins', async () => {
    const { el, root } = await mount();
    tab(root, 'all').click();
    expect(el.instance!.currentPage).toBe('all');
    expect(root.querySelector('.ed-controls')!.getAttribute('aria-labelledby')).toBe(tab(root, 'all').id);
    expect(root.querySelector('.ed-controls .ed-name')).toBeNull();
    expect(root.querySelector('.ed-swatch')).toBeNull();
    expect([...root.querySelectorAll<HTMLElement>('.ed-role')].map((r) => r.dataset['role'])).toEqual(['page', 'canvas', 'grid', 'border', 'lifeline']);
    expect(root.querySelector('.ed-dots [data-name="border"]')).toBeNull();
    expect(tab(root, 'all').classList.contains('ed-changed')).toBe(false);
    pick(root, '.ed-dots [data-name="lime"]', '#abcdef');
    expect(el.instance!.draftTheme!.palette!['lime']).toBe('#abcdef');
    expect(root.querySelector('.ed-dots [data-name="lime"]')!.classList.contains('pinned')).toBe(true);
    expect(tab(root, 'all').classList.contains('ed-changed')).toBe(true);
    expect(tab(root, 'all').getAttribute('aria-label')).toBe('All colours, changed');
    pick(root, '.ed-role[data-role="border"]', '#123456');
    expect(el.instance!.draftTheme!.palette!['border']).toBe('#123456');
    // switching pages is no undo step; undo covers both pages
    tab(root, 'colours').click();
    pick(root, '.ed-acc[data-swatch="green"]', '#00aa00');
    el.undo();
    expect(el.instance!.currentPage).toBe('colours');
    expect(el.instance!.draftTheme!.palette!['jade']).toBeUndefined();
    expect(el.instance!.draftTheme!.palette!['border']).toBe('#123456');
    tab(root, 'all').click();
    button(root, 'Clear pinned colours').click();
    expect(el.instance!.draftTheme!.palette!['lime']).toBeUndefined();
    expect(tab(root, 'all').classList.contains('ed-changed')).toBe(false);
    expect(el.instance!.currentPage).toBe('all');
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
    // the preview goes through the diagram types, as the style editor's Global: arrows, dots, ←/→; no type tabs
    expect(root.querySelector('.ed-preview [role=tablist]')).toBeNull();
    expect(root.querySelector('.ed-ctype')!.textContent).toBe('Flowchart');
    root.querySelector<HTMLButtonElement>('.ed-arrow.next')!.click();
    flush(el);
    expect(root.querySelector('.ed-big')!.getAttribute('data-type')).toBe('sequence');
    expect(root.querySelector('.ed-big svg [data-kind="participant"]')).not.toBeNull();
    expect(root.querySelector<HTMLElement>('.ed-thumb')!.dataset['type']).toBe('sequence');
    root.querySelector<HTMLButtonElement>('.ed-cdot[data-type="er"]')!.click();
    root.querySelector<HTMLElement>('.ed-big')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    flush(el);
    expect(root.querySelector('.ed-big')!.getAttribute('data-type')).toBe('sequence');
    // a page switch keeps the type
    tab(root, 'all').click();
    flush(el);
    expect(root.querySelector('.ed-big')!.getAttribute('data-type')).toBe('sequence');
  });

  it('import: an invalid file or a built-in id is refused; a valid one loads into the draft, and Save stores it under its id', async () => {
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
    const r = el.instance!.importText(JSON.stringify({ id: 'default-dark', name: 'Mine' }));
    await tick(10);
    expect(root.querySelector('.mmdx-dialog')!.textContent).toContain('A built-in theme is called "default-dark"');
    root.querySelector<HTMLButtonElement>('.mmdx-dialog button.primary')!.click();
    expect(await r).toBe(false);
    const select = vi.fn();
    el.addEventListener('mmdx-theme-select', (e) => select((e as CustomEvent).detail.id));
    expect(await el.instance!.importText(JSON.stringify({ id: 'mine', name: 'Mine', description: 'Ours', palette: { lime: '#00ff00', azure: '#0000aa' } }))).toBe(true);
    // in the draft, not saved
    expect(await store.list()).toEqual([]);
    expect(select).toHaveBeenLastCalledWith('mine');
    expect(el.dirty).toBe(true);
    expect(el.theme).toBe('mine');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('Mine');
    expect(root.querySelector('.ed-status')!.textContent).toBe('Unsaved changes');
    expect(root.querySelector<HTMLInputElement>('.ed-acc[data-swatch="blue"] input')!.value).toBe('#0000aa');
    // nothing of the list is ticked
    expect(useMenu(root).filter((b) => b.getAttribute('aria-checked') === 'true')).toEqual([]);
    root.querySelector<HTMLButtonElement>('.ed-use')!.click();
    expect(await el.save()).toBe(true);
    expect(await store.get('mine')).toMatchObject({ id: 'mine', name: 'Mine', description: 'Ours', extends: 'default-light', schemaVersion: 2, palette: { lime: '#00ff00', azure: '#0000aa' } });
    expect(el.instance!.themeId).toBe('mine');
    expect(el.dirty).toBe(false);
    // the same file again: its id is taken, saved under the name
    expect(await el.instance!.importText(JSON.stringify({ id: 'mine', name: 'Mine', palette: { lime: '#00ff00' } }))).toBe(true);
    expect(await el.save()).toBe(true);
    expect((await store.list()).map((i) => i.id).sort()).toEqual(['mine', 'mine-2']);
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

  it('can-edit="false" is read only: Use theme still loads a theme to look at, Import is off, the menu offers Export only', async () => {
    const { el, root } = await mount({ attrs: { 'can-edit': 'false' } });
    expect(root.querySelector<HTMLInputElement>('.ed-swatch input')!.disabled).toBe(true);
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('.ed-save')!.disabled).toBe(true);
    expect(root.querySelector<HTMLElement>('.ed-ro')!.hidden).toBe(false);
    expect(root.querySelector<HTMLButtonElement>('.ed-use')!.disabled).toBe(false);
    expect(useMenu(root).find((b) => b.textContent === 'Import…')!.disabled).toBe(true);
    root.querySelector<HTMLButtonElement>('.ed-use')!.click();
    use(root, 'Default Dark');
    await tick();
    expect(el.theme).toBe('default-dark');
    tab(root, 'all').click();
    expect(root.querySelector<HTMLInputElement>('.ed-dots input')!.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('.ed-clear')!.disabled).toBe(true);
    expect(menuItems(root)).toEqual(['Export']);
    expect(await el.save()).toBe(false);
    expect(await el.instance!.importText(JSON.stringify({ id: 'mine' }))).toBe(false);
  });

  it('theme loads a saved theme for editing; can-delete deletes it from the menu, back to a new draft; an unknown theme: a new draft', async () => {
    const store = memoryThemeStore([SUN]);
    const { el, root } = await mount({ store, source: site, theme: 'sun', attrs: { 'can-delete': '', 'can-publish': '' } });
    expect(root.querySelector<HTMLButtonElement>('.ed-save')!.disabled).toBe(true);
    // Publish only when the store publishes
    expect(menuItems(root)).toEqual(['Save as new', 'Export', 'Delete']);
    store.publish = vi.fn(async () => {});
    root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
    expect(menuItems(root)).toEqual(['Save as new', 'Export', 'Publish', 'Delete']);
    button(root.querySelector('.ed-menu-list')!, 'Delete').click();
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Delete').click();
    await tick(10);
    expect((await store.list()).map((i) => i.id)).toEqual([]);
    expect(el.theme).toBe('mermaid-default');
    expect(root.querySelector<HTMLInputElement>('.ed-name')!.value).toBe('My theme');
    // a copy of a built-in theme has nothing to delete or publish
    expect(menuItems(root)).toEqual(['Export']);
    const other = await mount({ theme: 'nope' });
    expect(other.el.instance!.startedFrom).toBe('default-light');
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
