// The theme editor (§8.3, UC3; design 006): a theme's colours, simplified to four base colours and six accents (the
// theme model, core/theme/theme-model.ts). Pages across the top: Colours names the theme and sets its appearance, its
// linked theme, the base colours and the accents; All colours has the role colours and every named colour (picking one
// pins it). The left half holds the page's controls; the right half previews the theme in every style (preview.ts),
// one diagram type at a time. The editor edits a draft: it opens with stock Mermaid's colours (Mermaid Default, or
// Mermaid Dark while the UI is dark), Use theme loads another theme into it (a saved one is then edited in place, a
// built-in or the site's starts a copy), Import loads a file; Save writes the draft (a new theme under its name, or the
// saved theme it was loaded from), Save as new a copy. Saved themes go through the store and the shared registry, so
// open viewers and editors redraw with them. <mmdx-theme-editor> wraps it.
import { memoryThemeStore } from '../adapters/themes.js';
import type { CoreContext } from '../core/context.js';
import { BUILTIN_THEMES } from '../core/theme/builtin.js';
import { BASELINE } from '../core/theme/registry.js';
import { BASE_STYLE_ID, BUILTIN_STYLES } from '../core/theme/style.js';
import { ownPalette, paletteOf, textContrast, themeModelOf } from '../core/theme/theme-model.js';
import type { ResolvedTheme, StyleFile, ThemeFile } from '../core/theme/types.js';
import { THEME_SCHEMA_VERSION } from '../core/theme/types.js';
import { download } from '../dom/export.js';
import { ensureBuiltinThemes } from '../platform/themes.js';
import { Owner } from '../reactive/owner.js';
import { signal } from '../reactive/signal.js';
import type { MenuEntry } from '../ui/blocks/menu.js';
import { createTabs } from '../ui/blocks/tabs.js';
import { h, icon } from '../ui/kit/h.js';
import { I_chevronDown } from '../ui/kit/icons.js';
import { defaultSample } from './constants.js';
import { ModelHistory } from './history.js';
import { ThemeLibrary } from './library.js';
import { PreviewPane } from './preview.js';
import { EditorShell, type ShellEmbed } from './shell.js';
import { THEME_PAGES, themeControls, type ThemePage, type ThemeState } from './theme-controls.js';
import type { ThemeEditorEventMap, ThemeEditorOptions } from './types.js';
import { clone, emit, same } from './util.js';

/** The themes a new draft has the colours of: stock Mermaid's, light and dark (the shipped theme files). */
const DRAFT_THEME_IDS = { light: 'mermaid-default', dark: 'mermaid-dark' } as const;

/** Where the draft comes from. */
interface Origin {
  /** The theme it was loaded from (an imported file's id). */
  id: string;
  /** The saved theme Save writes back to (null: Save makes a new theme). */
  edit: string | null;
  /** The file whose description the draft keeps (the saved theme edited, an imported file). */
  own: ThemeFile | null;
  /** What the draft's file extends. */
  extends: string;
  /** The id a new theme is saved under when it is free (an imported file's). */
  newId?: string;
  /** Loaded from a file (Import), not a theme of the list. */
  imported?: boolean;
  /** A new draft (stock Mermaid's colours), no theme picked. */
  fresh?: boolean;
}

export class ThemeEditor {
  readonly ctx: CoreContext;
  /** Resolves when the theme list is loaded and the draft is open. */
  ready: Promise<void>;
  private o: ThemeEditorOptions;
  private readonly ui: EditorShell;
  private readonly lib: ThemeLibrary;
  private readonly preview: PreviewPane;
  private readonly history: ModelHistory<ThemeState>;
  private readonly owner = new Owner('theme editor');
  private origin: Origin = { id: BASELINE, edit: null, own: null, extends: BASELINE };
  private state: ThemeState = { name: '', counterpart: '', model: themeModelOf({}, 'light') };
  /** The state as loaded (Reset goes back to it). */
  private initial: ThemeState = this.state;
  /** The merged palette of the theme the draft was loaded from: what the model derives from. */
  private startPalette: Record<string, string> = {};
  /** The file as loaded or last saved (null: nothing saved yet, an import). */
  private savedFile: ThemeFile | null = null;
  /** The draft as a file (rebuilt on every change). */
  private file: ThemeFile | null = null;
  private palette: Record<string, string> = {};
  private isDirty = false;
  private ver = 0;
  private readonly resolved = new Map<string, ResolvedTheme>();
  private readonly styleSel = signal(BASE_STYLE_ID);
  private extraStyles: StyleFile[] = [];
  private lives: (() => void)[] = [];
  /** The page shown (not an undo step). */
  private readonly page = signal<ThemePage>('colours');
  private readonly pages: ReturnType<typeof createTabs<ThemePage>>;
  /** Use theme: a menu of the themes to load into the draft, and Import. */
  private readonly useBtn: HTMLButtonElement;
  private queued: string | undefined;
  private destroyed = false;

  /** `embed` (internal): mounted in a host's dialog with tabs, as the studio's theme and style dialog does. */
  constructor(private readonly host: HTMLElement, options: ThemeEditorOptions = {}, embed?: ShellEmbed) {
    void ensureBuiltinThemes();
    this.o = { ...options };
    this.ui = new EditorShell(host, {
      product: 'theme-editor', storage: options.storage, ctx: options.ctx, ui: options.ui, title: 'te.themeTitle', embed, top: true,
      actions: {
        save: () => void this.save(),
        reset: () => this.reset(),
        undo: () => this.undo(),
        redo: () => this.redo(),
        close: () => void this.close(),
        menu: () => this.menu(),
        importText: (text) => void this.importText(text),
      },
    });
    this.ctx = this.ui.ctx;
    const t = this.ui.t;
    this.history = new ModelHistory(() => this.state, (v) => {
      this.state = clone(v);
      this.changed(true);
    });
    this.lib = new ThemeLibrary(options.store ?? memoryThemeStore(BUILTIN_THEMES), {
      dialogs: this.ui.dialogs,
      toast: (text, error) => this.ui.toaster.show(text, error ? { error: true } : {}),
      showErrors: (title, lines) => this.ui.showErrors(title, lines),
      download: (name, text) => download(name, text, 'application/json'),
      emit: (type, detail, cancelable) => emit<ThemeEditorEventMap, typeof type>(this.host, type, detail as never, cancelable),
      options: () => this.o,
      styles: () => this.extraStyles,
      reopen: (id) => this.useTheme(id),
      ctx: this.ctx,
      t,
    });
    // Use theme, before the ⋯ menu (in the header, or the host's)
    this.useBtn = h('button', { type: 'button', class: 'ed-use', title: t('te.useThemeTitle'), 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, t('te.useTheme'), icon(I_chevronDown, 14));
    this.useBtn.addEventListener('click', () => this.ui.openMenu(this.useBtn, () => this.useMenu(), t('te.useTheme')));
    this.ui.menuBtn.before(this.useBtn);
    if (options.previewStyle) this.styleSel.set(options.previewStyle);
    this.preview = new PreviewPane({
      ctx: this.ctx, t, heading: t('te.inEachStyle'), selected: this.styleSel,
      variants: () => [...BUILTIN_STYLES, ...this.extraStyles].map((s) => ({ id: s.id, label: s.name ?? s.id })),
      look: (style) => this.look(style),
      sample: (type) => this.o.samples?.[type] ?? defaultSample(type),
      nav: 'cycle',
    });
    this.ui.side.append(this.preview.el);
    // the pages: a tablist across the top, the left half its panel
    const pid = (p: ThemePage): string => `ed-page-${this.ctx.idPrefix}${p}`;
    this.ui.controls.id = `ed-pages-${this.ctx.idPrefix}panel`;
    this.ui.controls.setAttribute('role', 'tabpanel');
    this.pages = createTabs<ThemePage>({
      label: t('te.themePages'), class: 'ed-pages', value: this.page,
      tabs: THEME_PAGES.map((p) => ({ value: p, label: t(p === 'all' ? 'te.allPage' : 'te.colours'), id: pid(p), controls: this.ui.controls.id })),
      onChange: (p) => this.showPage(p),
    });
    this.ui.top.append(this.pages.el);
    this.ui.controls.setAttribute('aria-labelledby', pid('colours'));
    this.ui.layout(this.presentation());
    this.ui.controls.append(h('div', { class: 'ed-loading' }, t('te.loading')));
    // a style registered later (another component saved one) shows in the strip
    this.owner.add(this.ctx.themes.onChange(() => void this.loadStyles()));
    // an untouched new draft follows the UI's light / dark switch (Mermaid Default ↔ Mermaid Dark)
    this.owner.effect(() => {
      const scheme = this.ui.shell.scheme();
      queueMicrotask(() => {
        if (!this.destroyed && this.lib.loaded && this.origin.fresh && !this.isDirty && this.origin.id !== this.draftId(scheme)) this.fresh();
      });
    });
    this.ready = this.load(options.theme);
  }

  // ---- public API -------------------------------------------------------------------------------------------------

  get options(): Readonly<ThemeEditorOptions> {
    return this.o;
  }

  /** The page shown: `colours` or `all` (All colours). */
  get currentPage(): ThemePage {
    return this.page.peek();
  }

  /** Shows a page (not an undo step). */
  showPage(p: ThemePage): void {
    this.history.endStep();
    if (this.page.peek() !== p) this.page.set(p);
    this.ui.controls.setAttribute('aria-labelledby', `ed-page-${this.ctx.idPrefix}${p}`);
    this.render();
    this.ui.controls.scrollTop = 0;
  }

  /** The draft has unsaved changes. */
  get dirty(): boolean {
    return this.isDirty;
  }

  /** The id the draft is saved under: the saved theme it edits, or the new theme's. */
  get themeId(): string {
    return this.origin.edit ?? this.file?.id ?? this.origin.id;
  }

  /** The theme the draft was loaded from (Mermaid Default / Mermaid Dark for a new draft; an imported file's id). */
  get startedFrom(): string {
    return this.origin.id;
  }

  /** A copy of the draft as a theme file. */
  get draftTheme(): ThemeFile | null {
    return this.file ? clone(this.file) : null;
  }

  /**
   * Changes options. Resolves with the theme the draft was loaded from once what the patch asked for is done: a `theme`
   * asked for before the list loaded loads when it is in; a switch the user cancels (unsaved changes) keeps the draft.
   */
  set(patch: Partial<ThemeEditorOptions>): Promise<string> {
    const prev = this.o;
    this.o = { ...this.o, ...patch };
    const id = (): string => this.origin.id;
    if ('ui' in patch) this.ui.shell.setUi(this.o.ui);
    if ('presentation' in patch && patch.presentation !== prev.presentation) this.ui.layout(this.presentation());
    if ('storage' in patch && patch.storage) this.ui.shell.setStorage(patch.storage);
    if (('store' in patch && patch.store && patch.store !== prev.store) || ('source' in patch && patch.source !== prev.source)) {
      if (patch.store) this.lib.store = patch.store;
      // the same draft source again (a new draft stays new)
      this.ready = this.load(this.o.theme ?? (this.file && !this.origin.fresh && !this.origin.imported ? id() : undefined));
      return this.ready.then(id);
    }
    if ('styleSource' in patch && patch.styleSource !== prev.styleSource) void this.loadStyles();
    if ('previewStyle' in patch && patch.previewStyle) this.preview.pick(patch.previewStyle);
    let done: Promise<unknown> = Promise.resolve();
    if ('theme' in patch && patch.theme) {
      if (!this.lib.loaded) {
        this.queued = patch.theme;
        done = this.ready;
      } else if (patch.theme !== id()) done = this.select(patch.theme);
    }
    if ('canEdit' in patch || 'canDelete' in patch || 'canPublish' in patch) this.render();
    if ('samples' in patch) this.preview.refresh();
    return done.then(id);
  }

  /**
   * Saves the draft: back to the saved theme it was loaded from, else as a new theme under its name (an imported file
   * under its own id when that is free). Built-in and the site's themes are never written. Resolves false when nothing
   * was saved.
   */
  async save(): Promise<boolean> {
    this.history.endStep();
    if (!this.file || !this.lib.canEdit()) return false;
    if (!this.isDirty && this.origin.edit) return true;
    const n = this.origin.newId;
    return this.write({ ...this.file, id: this.origin.edit ?? (n && !this.lib.files.peek().has(n) ? n : this.lib.uniqueId(this.state.name)) });
  }

  /** Saves the draft as a new theme (a copy of the saved theme it edits, named "… copy" when its name is unchanged). */
  async saveAsNew(): Promise<boolean> {
    this.history.endStep();
    const e = this.origin.edit ? this.lib.files.peek().get(this.origin.edit) : undefined;
    if (!e) return this.save();
    if (!this.file || !this.lib.canEdit()) return false;
    const name = this.state.name.trim() === (e.file.name ?? e.file.id) ? this.ui.t('te.copyName', { name: this.state.name.trim() }) : this.state.name;
    // the original's linked theme stays linked to it: the copy is not linked to a saved theme that links back there
    const cp = this.state.counterpart;
    const unlink = !!cp && !this.lib.isReadOnly(cp) && this.lib.files.peek().get(cp)?.file.counterpart === e.file.id;
    this.state = { ...this.state, name, ...(unlink ? { counterpart: '' } : {}) };
    const file: ThemeFile = { ...this.file, id: this.lib.uniqueId(name), name };
    if (unlink) delete file.counterpart;
    return this.write(file);
  }

  undo(): void {
    this.history.undo();
  }

  redo(): void {
    this.history.redo();
  }

  /**
   * Use theme: loads a theme's colours into the draft (asking first about unsaved changes unless `force`). A saved theme
   * is then edited in place; a built-in or the site's starts a copy. Resolves false when the user stays or there is no
   * such theme.
   */
  async select(id: string, opts: { force?: boolean } = {}): Promise<boolean> {
    if (!this.lib.files.peek().has(id)) return false;
    if (!opts.force && this.file && !(await this.confirmLeave())) return false;
    if (this.destroyed) return false;
    this.useTheme(id);
    return true;
  }

  /** Back to the draft as it was loaded (one undo step). */
  reset(): void {
    this.discard();
  }

  /** Drops the unsaved changes. */
  discard(): void {
    this.history.record();
    this.state = clone(this.initial);
    this.changed(true);
  }

  /**
   * Import: loads a theme file's text into the draft (validated first, asking about unsaved changes); Save stores it.
   * An invalid file is reported and the draft stays.
   */
  async importText(text: string): Promise<boolean> {
    if (!this.lib.canEdit()) return false;
    const file = await this.lib.parseImport(text);
    if (!file || !(await this.confirmLeave()) || this.destroyed) return false;
    const origin: Origin = { id: file.id, edit: null, own: file, extends: file.extends ?? BASELINE, newId: file.id, imported: true };
    this.loadDraft(origin, file.name || file.id, this.lib.reg.peek().mergeDraft(file), file.counterpart, true);
    return true;
  }

  open(): void {
    this.ui.open();
  }

  /** Dialog presentation: closes after asking about unsaved changes. Resolves false when the user stays. */
  async close(): Promise<boolean> {
    if (this.presentation() !== 'dialog') return true;
    if (!(await this.confirmLeave()) || this.destroyed) return false;
    this.ui.hide();
    emit<ThemeEditorEventMap, 'mmdx-theme-close'>(this.host, 'mmdx-theme-close', { id: this.themeId });
    return true;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.history.reset();
    this.lib.destroy();
    this.preview.destroy();
    this.pages.destroy();
    this.owner.dispose();
    this.ui.destroy();
    this.useBtn.remove();
  }

  // ---- loading the draft ------------------------------------------------------------------------------------------

  private presentation(): 'inline' | 'dialog' {
    return this.o.presentation === 'dialog' ? 'dialog' : 'inline';
  }

  /** The theme list, then the draft: `want`'s colours when it is a theme of the list, else a new draft. */
  private async load(want?: string): Promise<void> {
    await Promise.all([this.lib.load(), this.loadStyles()]);
    if (this.destroyed) return;
    const target = this.queued ?? want;
    this.queued = undefined;
    if (target && this.lib.files.peek().has(target)) this.useTheme(target);
    else this.fresh();
  }

  /** The styles of the shared registry and the style source (besides the built-in ones): the preview's strip. */
  private async loadStyles(): Promise<void> {
    const builtin = new Set(BUILTIN_STYLES.map((s) => s.id));
    const out = new Map<string, StyleFile>();
    for (const s of this.ctx.themes.styles()) if (!builtin.has(s.id)) {
      const f = this.ctx.themes.rawStyle(s.id);
      if (f) out.set(f.id, f);
    }
    const src = this.o.styleSource;
    if (src) {
      const infos = await src.list().catch(() => []);
      const files = await Promise.all(infos.map((i) => src.get(i.id).catch(() => null)));
      for (const f of files) if (f && !builtin.has(f.id)) out.set(f.id, f);
    }
    if (this.destroyed) return;
    const next = [...out.values()];
    if (same(next, this.extraStyles)) return;
    this.extraStyles = next;
    this.lib.restyle();
    this.resolved.clear();
    this.ver++;
    this.preview.syncStrip();
  }

  /** The theme a new draft starts from: stock Mermaid's of the UI's scheme, else Default Light / Default Dark. */
  private draftId(scheme = this.ui.shell.scheme.peek()): string {
    const dark = scheme === 'dark';
    const id = DRAFT_THEME_IDS[dark ? 'dark' : 'light'];
    return this.lib.files.peek().has(id) ? id : dark ? 'default-dark' : BASELINE;
  }

  /** A new draft: stock Mermaid's colours, saved as a new theme. */
  private fresh(): void {
    const id = this.draftId();
    const e = this.lib.files.peek().get(id);
    this.loadDraft({ id, edit: null, own: null, extends: id, fresh: true }, this.ui.t('te.nameDefault'), this.lib.reg.peek().merged(id), e?.file.counterpart);
  }

  /** A theme of the list into the draft: a saved one edited in place, a built-in or the site's as a copy. */
  private useTheme(id: string): void {
    const e = this.lib.files.peek().get(id);
    if (!e) return this.fresh();
    const saved = !this.lib.isReadOnly(id);
    const name = e.file.name || id;
    this.loadDraft(saved ? { id, edit: id, own: e.file, extends: e.file.extends || BASELINE } : { id, edit: null, own: null, extends: id },
      saved ? name : this.ui.t('te.copyName', { name }), this.lib.reg.peek().merged(id), e.file.counterpart);
  }

  /** The draft from `merged` (the theme's merged file), named `name`; `unsaved`: nothing is saved yet (an import). */
  private loadDraft(origin: Origin, name: string, merged: ThemeFile | null, counterpart: string | undefined, unsaved = false): void {
    this.origin = origin;
    this.startPalette = { ...(merged?.palette ?? {}) };
    this.state = { name, counterpart: counterpart ?? '', model: themeModelOf(this.startPalette, merged?.appearance) };
    this.initial = clone(this.state);
    this.savedFile = unsaved ? null : this.build();
    this.history.reset();
    this.changed(true);
    emit<ThemeEditorEventMap, 'mmdx-theme-select'>(this.host, 'mmdx-theme-select', { id: origin.id });
  }

  /** Writes `file`; the draft then edits the saved theme. */
  private async write(file: ThemeFile): Promise<boolean> {
    if (!(await this.lib.save(file)) || this.destroyed) return false;
    const e = this.lib.files.peek().get(file.id)!;
    this.origin = { id: file.id, edit: file.id, own: e.file, extends: e.file.extends || BASELINE };
    this.startPalette = { ...(this.lib.reg.peek().merged(file.id)?.palette ?? {}) };
    this.state = { ...this.state, model: { ...this.state.model, pinned: {} } };
    this.initial = clone(this.state);
    this.savedFile = this.build();
    this.history.reset();
    this.changed(true);
    return true;
  }

  private async confirmLeave(): Promise<boolean> {
    this.history.endStep();
    if (!this.isDirty) return true;
    const t = this.ui.t;
    const r = await this.ui.dialogs.choose<'save' | 'discard' | 'cancel'>({
      title: t('te.unsavedTitle'),
      message: t('te.saveChanges', { name: this.state.name }),
      cancel: 'cancel',
      buttons: [{ label: t('te.cancel'), value: 'cancel' }, { label: t('te.dontSave'), value: 'discard', danger: true }, ...(this.lib.canEdit() ? [{ label: t('te.save'), value: 'save' as const, primary: true }] : [])],
    });
    if (r === 'cancel' || this.destroyed) return false;
    if (r === 'save') return this.save();
    return true;
  }

  // ---- the draft --------------------------------------------------------------------------------------------------

  /** The draft as a theme file: what its own palette changes over the theme it extends. */
  private build(): ThemeFile {
    const o = this.origin;
    const reg = this.lib.reg.peek();
    const full = paletteOf(this.startPalette, this.state.model);
    this.palette = full;
    const n = o.newId && !this.lib.files.peek().has(o.newId) ? o.newId : undefined;
    const file: ThemeFile = {
      id: o.edit ?? n ?? this.lib.uniqueId(this.state.name), name: this.state.name.trim() || this.ui.t('te.nameDefault'),
      extends: o.extends, appearance: this.state.model.appearance,
    };
    if (this.state.counterpart) file.counterpart = this.state.counterpart;
    if (o.own?.description) file.description = o.own.description;
    file.schemaVersion = THEME_SCHEMA_VERSION;
    file.palette = ownPalette(full, reg.merged(o.extends)?.palette ?? {});
    return file;
  }

  /** The theme in `style`, as the preview draws it (cached per change). */
  private look(style: string): { theme: ResolvedTheme; key: string } | null {
    if (!this.file) return null;
    let T = this.resolved.get(style);
    if (!T) {
      T = this.lib.reg.peek().resolveDraft(this.file, style);
      this.resolved.set(style, T);
    }
    return { theme: T, key: `${this.ver}\u0000${style}` };
  }

  /** One edit: recorded for undo (a burst is one step), then the views follow. */
  private edit(f: (s: ThemeState) => void, rebuild = false): void {
    if (!this.lib.canEdit()) return;
    this.history.record();
    f(this.state);
    this.changed(rebuild);
  }

  private changed(rebuild: boolean): void {
    const prevPalette = JSON.stringify(this.palette);
    this.file = this.build();
    if (rebuild || JSON.stringify(this.palette) !== prevPalette) {
      this.ver++;
      this.resolved.clear();
    }
    const wasDirty = this.isDirty;
    this.isDirty = !same(this.file, this.savedFile);
    if (rebuild) this.render();
    else for (const f of this.lives) f();
    this.marks();
    this.status();
    this.preview.refresh();
    if (wasDirty !== this.isDirty) emit<ThemeEditorEventMap, 'mmdx-theme-dirty'>(this.host, 'mmdx-theme-dirty', { id: this.themeId, dirty: this.isDirty });
  }

  // ---- views ------------------------------------------------------------------------------------------------------

  private render(): void {
    if (!this.file) return;
    const editable = this.lib.canEdit();
    this.lives = [];
    const controls = themeControls({
      t: this.ui.t, lib: this.lib, editId: this.origin.edit, state: this.state, page: this.page.peek(),
      palette: () => this.palette, canEdit: editable,
      edit: (f, rebuild) => this.edit(f, rebuild),
      live: (f) => void this.lives.push(f),
    });
    this.ui.controls.replaceChildren(...controls);
    if (!editable) this.ui.controls.querySelectorAll<HTMLInputElement>('input, button, select').forEach((e) => void (e.disabled = true));
    this.ui.roTag.hidden = editable;
    // the contrast of text on the surface, in the footer
    const badge = h('span', { class: 'ed-badge' });
    this.ui.note.replaceChildren(badge);
    this.lives.push(() => {
      const r = textContrast(this.palette);
      badge.hidden = r === null;
      if (r === null) return;
      const ok = r >= 4.5;
      badge.textContent = `${this.ui.t('te.contrast', { ratio: (Math.floor(r * 10) / 10).toFixed(1) })} ${this.ui.t(ok ? 'te.aa' : 'te.low')}`;
      badge.classList.toggle('bad', !ok);
    });
    for (const f of this.lives) f();
    this.marks();
  }

  /** All colours' tab has a dot while a colour is pinned (it differs from what the swatches derive). */
  private marks(): void {
    const b = this.pages.el.querySelector<HTMLElement>('[role=tab][data-tab="all"]');
    if (!b) return;
    const t = this.ui.t, name = t('te.allPage');
    const changed = Object.keys(this.state.model.pinned).length > 0;
    b.classList.toggle('ed-changed', changed);
    b.setAttribute('aria-label', changed ? t('te.pageChanged', { name }) : name);
    b.title = changed ? t('te.pageChanged', { name }) : '';
  }

  private status(): void {
    const t = this.ui.t;
    const from = this.origin.imported ? this.origin.id : this.lib.files.peek().get(this.origin.id)?.file.name ?? this.origin.id;
    this.ui.status.textContent = this.isDirty ? t('te.unsaved') : this.origin.edit ? '' : t('te.newFrom', { name: from });
    this.ui.status.classList.toggle('dirty', this.isDirty);
    this.ui.saveBtn.disabled = !this.lib.canEdit() || (!this.isDirty && !!this.origin.edit);
    this.ui.resetBtn.disabled = !this.lib.canEdit() || same(this.state, this.initial);
  }

  /** Use theme: the themes by where they come from (the one the draft was loaded from ticked), then Import. */
  private useMenu(): MenuEntry[] {
    const t = this.ui.t;
    const files = [...this.lib.files.peek().values()];
    const out: MenuEntry[] = [];
    const group = (label: string, list: typeof files): void => {
      if (!list.length) return;
      out.push({ section: label }, ...list.map((e): MenuEntry => ({
        label: e.file.name || e.file.id, checked: !this.origin.imported && e.file.id === this.origin.id,
        run: () => void this.select(e.file.id),
      })));
    };
    group(t('te.group.builtin'), files.filter((e) => e.readOnly && !e.inSource));
    group(t('te.group.host'), files.filter((e) => e.inSource));
    group(t('te.group.yours'), files.filter((e) => !e.readOnly));
    out.push('sep', { label: t('te.import'), title: t('te.importTitle'), disabled: !this.lib.canEdit(), run: () => this.ui.pickFile() });
    return out;
  }

  /** The ⋯ menu: Save as new, Export, and what the store and the permissions allow. */
  private menu(): MenuEntry[] {
    const t = this.ui.t;
    const store = this.lib.store;
    const edit = this.lib.canEdit();
    const e = this.origin.edit ? this.lib.files.peek().get(this.origin.edit) : undefined;
    // a built-in or site theme the store holds changes of (made by an earlier version): they can be dropped
    const se = !this.origin.edit && !this.origin.imported ? this.lib.files.peek().get(this.origin.id) : undefined;
    const name = this.state.name;
    const item = (label: string, title: string, run: () => void, danger = false): MenuEntry => ({ label, title, run, ...(danger ? { class: 'danger' } : {}) });
    const reload = (ok: boolean): void => {
      if (!ok || this.destroyed) return;
      if (!this.origin.fresh && this.lib.files.peek().has(this.origin.id)) this.useTheme(this.origin.id);
      else this.fresh();
    };
    return [
      edit && e && item(t('te.saveAsNew'), t('te.saveAsNewThemeTitle'), () => void this.saveAsNew()),
      item(t('te.export'), t('te.exportTitle'), () => this.file && this.lib.exportFile({ ...this.file, id: this.themeId })),
      edit && se && this.lib.isEdited(se) && store.delete && item(t('te.revert'), t('te.revertTitle'), () => void this.lib.revert(se.file.id, se.file.name ?? se.file.id).then(reload), true),
      this.o.canPublish && store.publish && e && item(t('te.publish'), t('te.publishTitle'), () => void this.save().then((ok) => {
        if (ok) void this.lib.publish(e.file.id, name);
      })),
      this.o.canDelete && store.delete && e && !e.inSource && item(t('te.delete'), t('te.deleteTitle'), () => void this.lib.remove(e.file.id, name).then((ok) => {
        if (ok && !this.destroyed) this.fresh();
      }), true),
    ].filter((x): x is MenuEntry => !!x);
  }
}
