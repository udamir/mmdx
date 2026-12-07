// <mmdx-studio> (§8.4, UC4): the standalone all-in-one app — editor, theme and style editors (one dialog), file menu, examples
// gallery, appearance toggle — the prototype's index.html, packaged as one element. The studio gives the editor the
// open document's versions (an example's bundled history and the versions saved here), shown by the editor's History.
import { fileStem } from '../ui/kit/format.js';
import { OVERLAY_SCROLL_CSS } from '../ui/kit/overlay-scroll.js';
import { ComponentShell } from '../view/component-shell.js';
import { Owner } from '../reactive/owner.js';
import { attr, MmdxElement, warnOnce, type AttrSpec, type Patch } from './base.js';
import type { ImageStore } from '../ports.js';
import type { LookDialog, LookTab } from '../theme-editor/look-dialog.js';
import { type StorageAdapter, type ThemeSource, type HistoryAdapter } from '../ports.js';
import { fetchThemeSource, localStorageStyleStore, localStorageThemeStore } from '../adapters/themes.js';
import { okFetch } from '../adapters/http.js';
import { getShared } from '../platform/config.js';
import { ensureBuiltinThemes, loadStyleSource } from '../platform/themes.js';
import { type DiagramEditor } from '../editor/editor.js';
import { defineEditor, type MmdxEditorElement } from './editor.js';
import { ExamplesGallery, type ExampleInfo } from './studio-gallery.js';
import { StudioVersions } from './studio-versions.js';
import { readDocumentFiles } from '../editor/lib/files.js';
import { download } from '../dom/export.js';
import type { WheelActivation, WheelMode } from '../dom/viewport.js';
import { DIAGRAM_TYPES } from '../core/kinds/info.js';
import { kindUi } from '../ui/diagram/kind-ui.js';
import { starterSource, type StarterType } from '../core/starter.js';
import type { BlockHandle } from '../ui/blocks/block.js';
import { createSegmented, type SegmentedOption, type SegmentedProps } from '../ui/blocks/segmented.js';
import { MENU_CSS, openMenu } from '../ui/blocks/menu.js';
import { h, icon } from '../ui/kit/h.js';
import { effect, signal } from '../reactive/signal.js';
import { I_eye, I_folder, I_palette, I_save } from '../ui/kit/icons.js';
import { logoMark } from '../ui/kit/logo.js';
import { PopoverManager, Toaster } from '../ui/kit/popover.js';
import { Dialogs, DIALOG_CSS } from '../ui/kit/dialog.js';
import { adoptStyles, ALIASES, BASE, TOKENS } from '../ui/kit/base.js';

/** The studio's mode switch: the editor's Edit and View, and Diff (its History, compared with the version before). */
export type StudioMode = 'edit' | 'view' | 'diff';

export type { ExampleInfo } from './studio-gallery.js';

export interface StudioOptions {
  /** Examples manifest URL: `{ examples: [{ id, title, file, thumbnail?, tags? }] }`. */
  examples?: string;
  /** Theme manifest URL (`themes/index.json`). `?themes=<url>` on the page overrides it. */
  themes?: string;
  /** `local`: keep the last document in storage. */
  persist?: readonly 'local'[];
  /** Example id to open when nothing is stored. */
  initial?: string;
  storage?: StorageAdapter;
  /** The host's image store: the editor's image library, and where its uploads go (see the editor's `images`). */
  images?: ImageStore | null;
  /** What the mouse wheel does on the canvas: see the editor's `wheel`. */
  wheel?: WheelMode;
  /** When the wheel reaches the canvas: see the editor's `wheelActivation` (default `focus`). */
  wheelActivation?: WheelActivation;
}

const STORE_KEY = 'studio.doc';

const STUDIO_CSS = /* css */ `
:host { display: block; height: 100%; min-height: 480px; }
.studio { display: flex; flex-direction: column; height: 100%; background: var(--mmdx-bg); color: var(--mmdx-text); }
.top { height: 48px; flex-shrink: 0; display: flex; align-items: center; gap: 12px; padding: 0 12px; background: var(--mmdx-panel); border-bottom: 1px solid var(--mmdx-border); }
.brand { font-weight: 700; font-size: 15px; display: flex; align-items: center; gap: 10px; padding: 0 12px 0 8px; white-space: nowrap; }
.brand .logo { display: flex; --logo-ink: #061958; }
:host([data-ui="dark"]) .brand .logo { --logo-ink: #eef0ff; }
.grp { display: flex; align-items: center; gap: 6px; position: relative; }
/* icon + label on one line */
.top button { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.name { color: var(--mmdx-muted); max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.name.dirty::after { content: ' •'; color: var(--mmdx-warn); }
.spacer { flex: 1; }
.seg { display: inline-flex; border: 1px solid var(--mmdx-border); border-radius: 7px; overflow: hidden; }
.seg button { border: 0; border-radius: 0; padding: 4px 12px; }
.seg button[aria-pressed=true] { background: var(--mmdx-accent); color: var(--mmdx-on-accent); }
.main { flex: 1; min-height: 0; position: relative; }
mmdx-editor { position: absolute; inset: 0; height: auto; min-height: 0; }
.gallery-box { position: relative; }
.mmdx-dialog.examples { width: min(860px, calc(100% - 32px)); }
.gallery { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; max-height: 70vh; overflow: auto; padding: 2px; }
.card { display: flex; flex-direction: column; gap: 6px; text-align: left; padding: 8px; border-radius: 10px; }
.card .thumb { aspect-ratio: 4 / 3; border-radius: 6px; background: var(--mmdx-surface-2); display: grid; place-items: center; overflow: hidden; position: relative; }
.card .thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; padding: 10px; box-sizing: border-box; }
.card .thumb.loading { opacity: .6; }
.card .tags { color: var(--mmdx-muted); font-size: 12px; }
.drop { position: absolute; inset: 0; z-index: 50; display: none; place-items: center; background: rgba(79,70,229,.08); border: 2px dashed var(--mmdx-accent); font-size: 16px; color: var(--mmdx-accent); pointer-events: none; }
.studio.dragover .drop { display: grid; }
`;

export class DiagramStudio {
  /** The shadow root, storage, popovers, dialogs, scheme and events (A8: the kernel's component shell). */
  private readonly shell: ComponentShell;
  private readonly shadow: ShadowRoot;
  private readonly o: StudioOptions;
  private readonly storage: StorageAdapter;
  private readonly editorEl: MmdxEditorElement;
  private readonly nameEl: HTMLElement;
  private readonly pops: PopoverManager;
  private readonly toaster: Toaster;
  private readonly dialogs: Dialogs;
  private readonly ac = new AbortController();
  private readonly owner = new Owner('studio');
  private examples: ExampleInfo[] = [];
  private themeSource: ThemeSource | undefined;
  /** The shipped theme files (read only), when the studio has them. */
  private baseThemes: ThemeSource | undefined;
  private name = 'diagram';
  /** The open document's versions: saved here and, for an example, bundled with it (its key: `example:<id>`, `file:<name>`). */
  private readonly versions: StudioVersions;
  /** The examples gallery. */
  private readonly gallery: ExamplesGallery;
  /** The editor's History source: this document's versions, read fresh every time it opens. */
  private history!: HistoryAdapter;
  /** Bumps on every document opened: a slow load (an example, a file) started before gives up. */
  private openSeq = 0;
  private destroyed = false;
  /** The theme and style dialog while it is open, the tab asked for, and whether its module is loading. */
  private look: LookDialog | null = null;
  private lookTab: LookTab = 'theme';
  private lookLoading = false;

  /** The host's image store: the editor's image library and where its uploads go. */
  setImages(store: ImageStore | null): void {
    this.editorEl.images = store;
  }

  constructor(private readonly host: HTMLElement, opts: StudioOptions = {}) {
    this.o = { ...opts };
    const shell = (this.shell = new ComponentShell(host, { product: 'studio', storage: opts.storage, schemeKey: 'ui' }));
    this.storage = shell.storage;
    this.shadow = shell.shadow;
    adoptStyles(this.shadow, [TOKENS, ALIASES, BASE, DIALOG_CSS, MENU_CSS, OVERLAY_SCROLL_CSS, STUDIO_CSS]);
    defineEditor();

    this.editorEl = document.createElement('mmdx-editor');
    // Edit theme… / Edit style… in the editor's theme menu open the Theme & style dialog on that tab
    this.editorEl.features = { open: true, editThemes: true };
    this.editorEl.setAttribute('ui', shell.scheme.peek());
    if (opts.wheel) this.editorEl.setAttribute('wheel', opts.wheel);
    if (opts.wheelActivation) this.editorEl.setAttribute('wheel-activation', opts.wheelActivation);
    if (opts.images) this.editorEl.images = opts.images;
    this.nameEl = h('span', { class: 'name', title: 'File name' });
    const newBtn = h('button', { type: 'button', class: 'primary', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => this.openNewMenu(newBtn) }, '＋ New');
    const exBtn = h('button', { type: 'button', onclick: () => void this.openGallery() }, 'Examples');
    const openBtn = h('button', { type: 'button', title: 'Open .mmdx / .mmd / .md / .layout.json', onclick: () => this.pickFiles() }, icon(I_folder), 'Open');
    const modeSwitch = (this.modeSwitch = createSegmented<StudioMode>({
      label: 'Mode', options: this.modeOptions(), value: this.mode, buttonClass: 'mode', f: 'mode',
      onChange: (m) => this.setMode(m),
    }));
    const saveVersion = h('button', { type: 'button', title: 'Record the current diagram as a version in its history (see History in the tool dock)', onclick: () => void this.saveVersion() }, icon(I_save), 'Save version');
    const lookBtn = h('button', { type: 'button', title: 'Edit themes (the colours diagrams are drawn in) and styles (how they look: hand-drawn, fills, corners, lines, fonts)', 'aria-haspopup': 'dialog', onclick: () => void this.openLook('theme') }, icon(I_palette), 'Theme & style');
    const plainBtn = h('button', { type: 'button', title: 'Render with stock Mermaid (what YouTrack / GitHub show)', onclick: () => void this.editorEl.plainMermaid() }, icon(I_eye), 'Plain Mermaid');
    const top = h('header', { class: 'top', part: 'toolbar' },
      h('div', { class: 'brand' }, h('span', { class: 'logo', 'aria-hidden': 'true' }, logoMark(24)), 'Mermaid Studio'),
      h('div', { class: 'grp' }, newBtn, exBtn, openBtn),
      this.nameEl,
      h('div', { class: 'spacer' }),
      h('div', { class: 'grp seg' }, modeSwitch.el),
      h('div', { class: 'grp' }, saveVersion, lookBtn, plainBtn));
    const main = h('div', { class: 'main' }, this.editorEl, h('div', { class: 'drop' }, 'Drop a .mmdx / .mmd / .md file'));
    const root = h('div', { class: 'studio' }, top, main);
    this.shadow.append(root);
    this.pops = shell.popovers;
    this.toaster = new Toaster(root);
    // the studio's own confirm and choice dialogs (the shell carries none: a viewer or a diff never opens one, BUG-017)
    this.dialogs = new Dialogs(shell.shadow, shell.i18n.t);
    shell.owner.add(() => this.dialogs.destroy());
    this.versions = new StudioVersions(this.storage, () => this.syncHistory());
    this.gallery = new ExamplesGallery({
      dialogs: this.dialogs, examples: () => this.examples, history: (ex) => this.versions.fetchHistory(ex), alive: () => !this.destroyed,
      look: () => {
        const core = this.editorEl.instance?.core;
        return core ? { theme: core.shownTheme(), ctx: core.ctx } : null;
      },
    });
    this.history = this.versions.adapter();

    const sig = { signal: this.ac.signal };
    this.editorEl.addEventListener('mmdx-change', () => this.persist(), sig);
    this.editorEl.addEventListener('mmdx-dirty', () => this.nameEl.classList.toggle('dirty', this.editorEl.dirty), sig);
    this.editorEl.addEventListener('mmdx-edit-themes', (ev) => void this.openLook((ev as CustomEvent<{ tab?: LookTab }>).detail?.tab === 'style' ? 'style' : 'theme'), sig);
    // Diff is a comparison in the editor's History: the switch follows what History shows, whoever picks it (the
    // version panel, Esc, Back); the panel alone (nothing picked, or a version as it is) keeps Edit / View
    const docMode = (): StudioMode => (this.editorEl.readOnly ? 'view' : 'edit');
    this.editorEl.addEventListener('mmdx-history-show', (ev) => this.mode.set((ev as CustomEvent<{ shown: string }>).detail.shown === 'compare' ? 'diff' : docMode()), sig);
    this.editorEl.addEventListener('mmdx-history-close', () => this.mode.set(docMode()), sig);
    this.editorEl.addEventListener('mmdx-ui', (ev) => {
      this.shell.chooseScheme((ev as CustomEvent<{ ui: 'light' | 'dark' }>).detail.ui);
    }, sig);
    // save = download the styled file (the studio has no backend) and record a version in the history
    this.editorEl.addEventListener('mmdx-save', (ev) => {
      ev.preventDefault();
      const src = this.editorEl.getSource();
      download(`${this.name}.mmdx`, src);
      this.versions.record(src, `Saved ${this.name}.mmdx`);
      this.editorEl.instance?.markSaved();
    }, sig);
    // files dropped on the editor or opened from its menu: the studio opens them (its name, versions, unsaved check)
    const off = this.editorEl.instance?.core.provide('openFiles', (files) => this.openFiles(files));
    if (off) this.owner.add(off);
    // what the editor took (a drop on its canvas) is not opened again here
    root.addEventListener('dragover', (ev) => {
      if (ev.defaultPrevented || !ev.dataTransfer?.types.includes('Files')) return;
      ev.preventDefault();
      root.classList.add('dragover');
    }, sig);
    root.addEventListener('dragleave', (ev) => {
      if (ev.target === root || !root.contains(ev.relatedTarget as Node)) root.classList.remove('dragover');
    }, sig);
    root.addEventListener('drop', (ev) => {
      root.classList.remove('dragover');
      if (ev.defaultPrevented || !ev.dataTransfer?.files.length) return;
      ev.preventDefault();
      void this.openFiles(ev.dataTransfer.files);
    }, sig);
    this.owner.add(effect(() => {
      const s = shell.scheme();
      this.host.setAttribute('data-ui', s);
      this.editorEl.setAttribute('ui', s);
    }));
    void this.boot();
  }

  /** Edit / View of the editor, or Diff (its History); the mode switch in the top bar follows it. */
  private readonly mode = signal<StudioMode>('edit');
  private readonly modeSwitch: BlockHandle<SegmentedProps<StudioMode>>;

  get editor(): DiagramEditor | undefined {
    return this.editorEl.instance ?? undefined;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.ac.abort();
    this.look?.destroy();
    this.owner.dispose();
    this.toaster.destroy();
    this.shell.destroy();
    this.shadow.replaceChildren();
  }

  // ---- boot and persistence -----------------------------------------------------------------------------------------

  private persistModes(): readonly 'local'[] {
    return this.o.persist ?? ['local'];
  }

  private async boot(): Promise<void> {
    const seq = this.openSeq;
    // the user may open something (or the studio go away) while the themes or the examples load
    const stale = (): boolean => this.destroyed || seq !== this.openSeq;
    await this.loadThemes();
    if (stale()) return;
    await this.loadExamples();
    if (stale()) return;
    const saved = this.persistModes().includes('local') ? this.storage.get<{ src: string; name?: string; key?: string }>(STORE_KEY) : undefined;
    if (saved && typeof saved.src === 'string' && saved.src.trim()) {
      // restoring the autosaved document is not an unsaved change
      this.open(saved.src, saved.name ?? 'diagram', { key: typeof saved.key === 'string' ? saved.key : undefined });
      return;
    }
    const ex = this.examples.find((e) => e.id === this.o.initial) ?? this.examples[0];
    if (ex) await this.openExample(ex);
    else this.open(starterSource('flowchart'), 'untitled-flowchart');
  }

  private async loadThemes(): Promise<void> {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('themes') : null;
    const url = q ?? this.o.themes;
    const shared = getShared();
    const base = url ? fetchThemeSource(url) : undefined;
    this.baseThemes = base;
    // themes edited in this browser layer over the files (A.12 `mmdx.themes`)
    const store = localStorageThemeStore(this.storage, base);
    this.themeSource = store;
    try {
      for (const info of await store.list()) shared.themes.register(await store.get(info.id));
      // styles edited in this browser (design 006, `mmdx.styles`): every component can draw a diagram naming one
      await loadStyleSource(shared.themes, localStorageStyleStore(this.storage));
    } catch (e) {
      this.toaster.show(`Themes could not be loaded: ${e instanceof Error ? e.message : String(e)}`, { error: true });
    }
    await ensureBuiltinThemes();
  }

  private async loadExamples(): Promise<void> {
    if (!this.o.examples) return;
    try {
      const base = new URL(this.o.examples, location.href);
      // an error status: no examples (it was read as JSON before)
      const m = (await (await okFetch(base)).json()) as { examples?: unknown };
      const list = Array.isArray(m.examples) ? m.examples : [];
      this.examples = list.filter((e): e is ExampleInfo => !!e && typeof e === 'object' && typeof (e as ExampleInfo).file === 'string')
        .map((e) => ({ ...e, id: e.id ?? e.file, title: e.title ?? e.file, file: new URL(e.file, base).href, ...(typeof e.history === 'string' ? { history: new URL(e.history, base).href } : {}) }));
    } catch {
      this.examples = [];
    }
  }

  private persist(): void {
    const src = this.editorEl.getSource();
    if (this.persistModes().includes('local')) this.storage.set(STORE_KEY, { src, name: this.name, key: this.versions.key });
  }

  // ---- documents --------------------------------------------------------------------------------------------------

  private open(src: string, name: string, opts: { markSaved?: boolean; key?: string | undefined } = {}): void {
    if (this.destroyed) return;
    this.openSeq++;
    this.name = fileStem(name);
    this.versions.key = opts.key ?? `file:${this.name}`;
    this.versions.bundled = [];
    this.editorEl.instance?.toggleHistory(false);
    this.syncHistory();
    void this.versions.loadBundled(this.examples, () => !this.destroyed).then(() => {
      if (!this.destroyed) this.syncHistory();
    });
    this.nameEl.textContent = this.name;
    this.editorEl.setSource(src, { history: 'reset' });
    if (opts.markSaved === false) this.editorEl.instance?.markSaved('');
    if (this.editorEl.instance) this.editorEl.instance.fileName = this.name;
    this.nameEl.classList.toggle('dirty', this.editorEl.dirty);
  }

  private async openExample(ex: ExampleInfo): Promise<void> {
    const seq = this.openSeq;
    if (!(await this.confirmDiscard())) return;
    try {
      // an example with a history opens at its newest version (the example file is where the history starts)
      const key = `example:${ex.id}`;
      const newest = (await this.versions.fetchHistory(ex))[0];
      let src = newest?.source;
      if (src === undefined) {
        src = await (await okFetch(ex.file)).text();
      }
      // something else was opened while the example loaded: it stays
      if (this.destroyed || seq !== this.openSeq) return;
      this.open(src, ex.file.split('/').pop() ?? ex.id, { key });
    } catch (e) {
      this.toaster.show(`Could not open ${ex.title}: ${e instanceof Error ? e.message : String(e)}`, { error: true });
    }
  }

  private openNewMenu(opener: HTMLElement): void {
    const item = (label: string, type: StarterType) => ({
      label,
      run: async (): Promise<void> => {
        const seq = this.openSeq;
        if (!(await this.confirmDiscard())) return;
        if (seq !== this.openSeq) return;
        this.open(starterSource(type), `untitled-${type}`);
        this.toaster.show('New diagram — add shapes from the Shapes menu on the left');
      },
    });
    openMenu({
      popovers: this.pops, opener, label: 'New diagram', align: 'left', within: this.host,
      entries: DIAGRAM_TYPES.map((t) => item(kindUi(t).names.title, t)).map((e) => ({ label: e.label, run: () => void e.run() })),
    });
  }

  private async openGallery(): Promise<void> {
    if (!this.examples.length) {
      this.toaster.show('No examples configured');
      return;
    }
    const ex = await this.gallery.pick();
    if (ex) await this.openExample(ex);
  }

  /** Nothing unsaved, or the user lets it go. */
  private async confirmDiscard(): Promise<boolean> {
    return !this.editorEl.dirty || this.dialogs.confirm('Discard changes?', 'The current diagram has unsaved changes.', { ok: 'Discard', danger: true });
  }

  private pickFiles(): void {
    const input = h('input', { type: 'file', accept: '.mmdx,.mmd,.md,.txt,.json', multiple: true, style: 'display:none' });
    input.addEventListener('change', () => {
      if (input.files?.length) void this.openFiles(input.files);
      input.remove();
    });
    this.shadow.append(input);
    input.click();
  }

  /**
   * `.mmdx`, `.mmd`, `.md` (first ```mermaid block), `.txt`; a `.json` sidecar is merged. The one path for
   * files in the studio: its Open button, drops anywhere (the editor's canvas included) and the editor's ⋯ menu.
   */
  async openFiles(files: FileList | File[]): Promise<void> {
    const list = Array.from(files);
    if (!list.length) return;
    const seq = this.openSeq;
    if (!(await this.confirmDiscard())) return;
    try {
      const read = await readDocumentFiles(list, () => this.editorEl.getSource());
      if (!read || this.destroyed || seq !== this.openSeq) return;
      const d = read.sidecar?.diagnostics[0];
      if (d) this.toaster.show(`Layout ${read.sidecar!.name}: ${d.message}`);
      this.open(read.source, read.name ?? this.name);
    } catch (e) {
      this.toaster.show(`Could not open: ${e instanceof Error ? e.message : String(e)}`, { error: true });
    }
  }

  private modeOptions(): SegmentedOption<StudioMode>[] {
    const diff = !!this.editorEl?.history;
    return [
      { value: 'edit', label: 'Edit' },
      { value: 'view', label: 'View' },
      { value: 'diff', label: 'Diff', disabled: !diff, tip: diff ? 'Compare with the previous version (History)' : 'Save a version to compare with it' },
    ];
  }

  /** Diff opens the editor's History on the newest change compared (the working copy or the newest version against the one before); Edit / View leave it. */
  private setMode(m: StudioMode): void {
    if (m === 'diff') {
      this.editorEl.toggleHistory(true, { compare: true });
      return;
    }
    // Edit / View leave what History shows (a comparison or a version); the panel alone stays open
    const p = this.editorEl.historySession?.pair;
    if (this.mode.peek() === 'diff' || (p && (p.base || p.viewing))) this.editorEl.toggleHistory(false);
    this.editorEl.readOnly = m === 'view';
    this.mode.set(m);
  }

  // ---- history ------------------------------------------------------------------------------------------------------

  private async saveVersion(): Promise<void> {
    const message = await this.dialogs.prompt('Save version', { label: 'What changed?', value: '', ok: 'Save version' });
    if (message === null) return;
    const ok = this.versions.record(this.editorEl.getSource(), message.trim() || 'Saved version');
    this.toaster.show(ok ? 'Version saved — see it in History (tool dock)' : 'Nothing changed since the last version');
  }

  /** The editor shows History once the document has a version. */
  private syncHistory(): void {
    this.editorEl.history = this.versions.any ? this.history : null;
    this.modeSwitch?.update({ options: this.modeOptions() });
  }

  // ---- the theme and style dialog ---------------------------------------------------------------------------------

  /**
   * Opens the theme and style dialog on `tab` (the theme editor and the style editor under two tabs; loaded on first
   * use); already open, it shows `tab`, keeping both drafts.
   */
  private async openLook(tab: LookTab): Promise<void> {
    this.lookTab = tab;
    if (this.look) return this.look.select(tab, true);
    if (this.lookLoading) return;
    this.lookLoading = true;
    const mod = await import('../theme-editor/look-dialog.js').catch(() => null);
    this.lookLoading = false;
    if (this.destroyed) return;
    if (!mod) {
      this.toaster.show('The theme and style editors are not available in this build', { error: true });
      return;
    }
    const core = this.editorEl.instance?.core;
    // the theme the diagram is shown in (component state, §7.5) and the style it names
    const theme = this.editorEl.instance?.theme;
    const style = core?.result.styleId;
    const el = h('div', { class: 'look' });
    this.shadow.append(el);
    const redraw = (): void => this.editorEl.instance?.redraw();
    // a saved theme or style is registered in the shared registry by its editor: redraw with it
    el.addEventListener('mmdx-theme-saved', redraw);
    el.addEventListener('mmdx-style-saved', redraw);
    const styles = localStorageStyleStore(this.storage);
    const look = new mod.LookDialog(el, {
      tab: this.lookTab,
      ui: this.shell.scheme.peek(),
      // the shipped themes are read only (the editor starts a copy); themes and styles edited here are kept in this
      // browser, and each editor's preview strip shows the other's (the same stores, the shared registry). The theme
      // editor opens a new draft with stock Mermaid's colours (Use theme loads the diagram's or another theme)
      theme: { ...(this.baseThemes ? { source: this.baseThemes } : {}), store: localStorageThemeStore(this.storage, this.baseThemes), styleSource: styles, ...(style ? { previewStyle: style } : {}) },
      // the style editor opens a new draft with stock Mermaid's look (Use style loads the diagram's or another style)
      style: { store: styles, ...(this.themeSource ? { themeSource: this.themeSource } : {}), ...(theme ? { previewTheme: theme } : {}) },
      onClose: () => {
        if (this.look === look) this.look = null;
        look.destroy();
        el.remove();
        redraw();
      },
    });
    this.look = look;
  }
}

// ---- custom element ------------------------------------------------------------------------------------------------

/** Attributes, read when the studio is created. */
const ATTRS: Readonly<Record<string, AttrSpec<StudioOptions>>> = {
  examples: ['examples', attr.nonEmpty], themes: ['themes', attr.nonEmpty], initial: ['initial', attr.nonEmpty],
  persist: ['persist', attr.listOf(['local'])],
  wheel: ['wheel', attr.wheel],
  'wheel-activation': ['wheelActivation', attr.wheelActivation],
};

export class MmdxStudioElement extends MmdxElement<StudioOptions, DiagramStudio> {
  static override readonly schema = { attrs: ATTRS };

  protected create(o: StudioOptions): DiagramStudio {
    return new DiagramStudio(this, o);
  }

  protected apply(s: DiagramStudio, patch: Patch<StudioOptions>): void {
    for (const k of Object.keys(patch)) {
      // the image store goes to the editor at any time; the rest is read when the studio is created
      if (k === 'images') s.setImages(patch.images ?? null);
      else warnOnce(`studio: \`${k}\` is read when the studio is created`);
    }
  }

  get storage(): StorageAdapter | undefined {
    return this.props.storage;
  }
  set storage(v: StorageAdapter | undefined) {
    this.setOpt({ storage: v });
  }

  /** The host's image store, handed to the editor (at any time). */
  get images(): ImageStore | null {
    return this.props.images ?? null;
  }
  set images(v: ImageStore | null) {
    this.setOpt({ images: v });
  }

  get editor(): DiagramEditor | undefined {
    return this.live?.editor;
  }

  openFiles(files: FileList | File[]): Promise<void> {
    return this.live?.openFiles(files) ?? Promise.resolve();
  }
}

export function defineStudio(name = 'mmdx-studio'): void {
  if (typeof customElements !== 'undefined' && !customElements.get(name)) customElements.define(name, class extends MmdxStudioElement {});
}

declare global {
  interface HTMLElementTagNameMap {
    'mmdx-studio': MmdxStudioElement;
  }
}
