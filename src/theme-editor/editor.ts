// The theme editor (§8.3, UC3; design 006): a theme's colours, simplified to four base colours and six accents (the
// theme model, core/theme/theme-model.ts), with the role colours and every named colour under Advanced. The left half
// holds the controls; the right half previews the theme in every style (preview.ts). "Start from" picks the theme: a
// saved one is edited in place, a built-in or source one starts a copy, saved under a new id. Saved themes go through
// the store and the shared registry, so open viewers and editors redraw with them. Can be mounted into any element;
// <mmdx-theme-editor> wraps it.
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
import { h } from '../ui/kit/h.js';
import { defaultSample } from './constants.js';
import { ModelHistory } from './history.js';
import { ThemeLibrary } from './library.js';
import { PreviewPane } from './preview.js';
import { EditorShell, type ShellEmbed } from './shell.js';
import { themeControls, type ThemeState } from './theme-controls.js';
import type { ThemeEditorEventMap, ThemeEditorOptions } from './types.js';
import { clone, emit, same } from './util.js';

export class ThemeEditor {
  readonly ctx: CoreContext;
  /** Resolves when the theme list is loaded and the first theme is open. */
  ready: Promise<void>;
  private o: ThemeEditorOptions;
  private readonly ui: EditorShell;
  private readonly lib: ThemeLibrary;
  private readonly preview: PreviewPane;
  private readonly history: ModelHistory<ThemeState>;
  private readonly owner = new Owner('theme editor');
  /** The theme picked in Start from. */
  private startId = BASELINE;
  /** The saved theme edited in place; null while the draft is a new copy of `startId`. */
  private editId: string | null = null;
  private state: ThemeState = { name: '', counterpart: '', model: themeModelOf({}, 'light') };
  /** The state as opened (Reset goes back to it). */
  private initial: ThemeState = this.state;
  /** The merged palette of `startId`: what the model derives from. */
  private startPalette: Record<string, string> = {};
  /** The file as opened or last saved. */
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
  private readonly advanced = { open: false };
  private queued: string | undefined;
  private destroyed = false;

  /** `embed` (internal): mounted in a host's dialog with tabs, as the studio's theme and style dialog does. */
  constructor(private readonly host: HTMLElement, options: ThemeEditorOptions = {}, embed?: ShellEmbed) {
    void ensureBuiltinThemes();
    this.o = { ...options };
    this.ui = new EditorShell(host, {
      product: 'theme-editor', storage: options.storage, ctx: options.ctx, ui: options.ui, title: 'te.themeTitle', embed,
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
      reopen: (id) => this.openTheme(id),
      ctx: this.ctx,
      t,
    });
    if (options.previewStyle) this.styleSel.set(options.previewStyle);
    this.preview = new PreviewPane({
      ctx: this.ctx, t, heading: t('te.inEachStyle'), selected: this.styleSel,
      variants: () => [...BUILTIN_STYLES, ...this.extraStyles].map((s) => ({ id: s.id, label: s.name ?? s.id })),
      look: (style) => this.look(style),
      sample: (type) => this.o.samples?.[type] ?? defaultSample(type),
    });
    this.ui.side.append(this.preview.el);
    this.ui.layout(this.presentation());
    this.ui.controls.append(h('div', { class: 'ed-loading' }, t('te.loading')));
    // a style registered later (another component saved one) shows in the strip
    this.owner.add(this.ctx.themes.onChange(() => void this.loadStyles()));
    this.ready = this.load(options.theme);
  }

  // ---- public API -------------------------------------------------------------------------------------------------

  get options(): Readonly<ThemeEditorOptions> {
    return this.o;
  }

  /** The draft has unsaved changes. */
  get dirty(): boolean {
    return this.isDirty;
  }

  /** The id the theme is saved under: the theme edited in place, or the new copy's. */
  get themeId(): string {
    return this.editId ?? this.file?.id ?? this.startId;
  }

  /** The theme picked in Start from (the theme opened). */
  get startedFrom(): string {
    return this.startId;
  }

  /** A copy of the draft as a theme file. */
  get draftTheme(): ThemeFile | null {
    return this.file ? clone(this.file) : null;
  }

  /**
   * Changes options. Resolves with the theme open once what the patch asked for is done: a `theme` asked for before
   * the list loaded opens when it is in; a switch the user cancels (unsaved changes) keeps the open theme.
   */
  set(patch: Partial<ThemeEditorOptions>): Promise<string> {
    const prev = this.o;
    this.o = { ...this.o, ...patch };
    const id = (): string => this.startId;
    if ('ui' in patch) this.ui.shell.setUi(this.o.ui);
    if ('presentation' in patch && patch.presentation !== prev.presentation) this.ui.layout(this.presentation());
    if ('storage' in patch && patch.storage) this.ui.shell.setStorage(patch.storage);
    if (('store' in patch && patch.store && patch.store !== prev.store) || ('source' in patch && patch.source !== prev.source)) {
      if (patch.store) this.lib.store = patch.store;
      this.ready = this.load(this.o.theme ?? id());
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

  /** Validates and saves the draft. Resolves false when nothing was saved. */
  async save(): Promise<boolean> {
    this.history.endStep();
    if (!this.file || !this.lib.canEdit()) return false;
    if (!this.isDirty && this.editId) return true;
    const file = { ...this.file, id: this.editId ?? this.lib.uniqueId(this.state.name) };
    if (!(await this.lib.save(file)) || this.destroyed) return false;
    // the saved theme is edited in place from now on
    this.rebase(file.id);
    return true;
  }

  undo(): void {
    this.history.undo();
  }

  redo(): void {
    this.history.redo();
  }

  /** Opens another theme (asks about unsaved changes unless `force`). Resolves false when the user stays. */
  async select(id: string, opts: { force?: boolean } = {}): Promise<boolean> {
    if (!opts.force && this.file && !(await this.confirmLeave())) return false;
    if (this.destroyed) return false;
    this.openTheme(id);
    return true;
  }

  /** Back to the theme as it was opened (one undo step). */
  reset(): void {
    this.discard();
  }

  /** Drops the unsaved changes. */
  discard(): void {
    this.history.record();
    this.state = clone(this.initial);
    this.changed(true);
  }

  /** Imports a theme file's text: validated first; an invalid file is reported and nothing is saved. */
  async importText(text: string): Promise<boolean> {
    const file = await this.lib.parseImport(text);
    if (!file || !(await this.confirmLeave()) || !(await this.lib.importFile(file)) || this.destroyed) return false;
    this.openTheme(file.id);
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
    this.owner.dispose();
    this.ui.destroy();
  }

  // ---- loading and opening ----------------------------------------------------------------------------------------

  private presentation(): 'inline' | 'dialog' {
    return this.o.presentation === 'dialog' ? 'dialog' : 'inline';
  }

  private async load(want?: string): Promise<void> {
    await Promise.all([this.lib.load(), this.loadStyles()]);
    if (this.destroyed) return;
    const target = this.queued ?? want ?? (this.file ? this.startId : BASELINE);
    this.queued = undefined;
    this.openTheme(this.lib.files.peek().has(target) ? target : BASELINE);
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

  /** Opens `id`: a saved theme for editing, a built-in or source one as a new copy. */
  private openTheme(id: string): void {
    const files = this.lib.files.peek();
    const e = files.get(id) ?? files.get(BASELINE)!;
    id = e.file.id;
    const reg = this.lib.reg.peek();
    const merged = reg.merged(id);
    this.startId = id;
    this.editId = this.lib.isReadOnly(id) ? null : id;
    this.startPalette = { ...(merged?.palette ?? {}) };
    const name = this.editId ? e.file.name || id : id === BASELINE ? this.ui.t('te.nameDefault') : this.ui.t('te.copyName', { name: e.file.name || id });
    this.state = { name, counterpart: e.file.counterpart ?? '', model: themeModelOf(this.startPalette, merged?.appearance) };
    this.initial = clone(this.state);
    this.savedFile = this.build();
    this.history.reset();
    this.changed(true);
    emit<ThemeEditorEventMap, 'mmdx-theme-select'>(this.host, 'mmdx-theme-select', { id });
  }

  /** After a save: `id` is the theme edited in place, the draft its saved copy. */
  private rebase(id: string): void {
    const reg = this.lib.reg.peek();
    this.startId = id;
    this.editId = id;
    this.startPalette = { ...(reg.merged(id)?.palette ?? {}) };
    this.state = { ...this.state, model: { ...this.state.model, pinned: {} } };
    this.initial = clone(this.state);
    this.savedFile = this.build();
    this.history.reset();
    this.changed(true);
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
    const reg = this.lib.reg.peek();
    const e = this.editId ? this.lib.files.peek().get(this.editId) : undefined;
    const parent = e ? e.file.extends || BASELINE : this.startId;
    const full = paletteOf(this.startPalette, this.state.model);
    this.palette = full;
    const file: ThemeFile = { id: this.editId ?? this.lib.uniqueId(this.state.name), name: this.state.name.trim() || this.ui.t('te.nameDefault'), extends: parent, appearance: this.state.model.appearance };
    if (this.state.counterpart) file.counterpart = this.state.counterpart;
    if (e?.file.description) file.description = e.file.description;
    file.schemaVersion = THEME_SCHEMA_VERSION;
    file.palette = ownPalette(full, reg.merged(parent)?.palette ?? {});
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
      t: this.ui.t, lib: this.lib, startId: this.startId, editId: this.editId, state: this.state,
      palette: () => this.palette, canEdit: editable, advanced: this.advanced,
      edit: (f, rebuild) => this.edit(f, rebuild),
      startFrom: (id) => void this.select(id).then((ok) => !ok && this.render()),
      live: (f) => {
        this.lives.push(f);
        f();
      },
    });
    this.ui.controls.replaceChildren(...controls);
    if (!editable) this.ui.controls.querySelectorAll<HTMLInputElement>('input, button, .ed-seg button, select:not(.ed-start)').forEach((e) => void (e.disabled = true));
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
  }

  private status(): void {
    const t = this.ui.t;
    const from = this.lib.files.peek().get(this.startId)?.file.name ?? this.startId;
    this.ui.status.textContent = this.isDirty ? t('te.unsaved') : this.editId ? '' : t('te.newFrom', { name: from });
    this.ui.status.classList.toggle('dirty', this.isDirty);
    this.ui.saveBtn.disabled = !this.lib.canEdit() || (!this.isDirty && !!this.editId);
    this.ui.resetBtn.disabled = !this.lib.canEdit() || same(this.state, this.initial);
  }

  /** The ⋯ menu: import, export, and what the store and the permissions allow for the theme edited in place. */
  private menu(): MenuEntry[] {
    const t = this.ui.t;
    const store = this.lib.store;
    const edit = this.lib.canEdit();
    const e = this.editId ? this.lib.files.peek().get(this.editId) : undefined;
    // a theme file edited in this store by an earlier version: its changes can be dropped
    const se = this.lib.files.peek().get(this.startId);
    const name = this.state.name;
    const item = (label: string, title: string, run: () => void, danger = false): MenuEntry => ({ label, title, run, ...(danger ? { class: 'danger' } : {}) });
    const reopen = (ok: boolean): void => {
      if (ok && !this.destroyed) this.openTheme(this.lib.files.peek().has(this.startId) ? this.startId : BASELINE);
    };
    return [
      edit && item(t('te.import'), t('te.importTitle'), () => this.ui.pickFile()),
      item(t('te.export'), t('te.exportTitle'), () => this.file && this.lib.exportFile({ ...this.file, id: this.themeId })),
      edit && se && this.lib.isEdited(se) && store.delete && item(t('te.revert'), t('te.revertTitle'), () => void this.lib.revert(se.file.id, se.file.name ?? se.file.id).then(reopen), true),
      this.o.canPublish && store.publish && e && item(t('te.publish'), t('te.publishTitle'), () => void this.save().then((ok) => {
        if (ok) void this.lib.publish(e.file.id, name);
      })),
      this.o.canDelete && store.delete && e && !e.inSource && item(t('te.delete'), t('te.deleteTitle'), () => void this.lib.remove(e.file.id, name).then((ok) => {
        if (ok && !this.destroyed) this.openTheme(BASELINE);
      }), true),
    ].filter((x): x is MenuEntry => !!x);
  }
}
