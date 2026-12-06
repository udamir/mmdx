// The style editor (design 006): how the items of every diagram type look, simplified to a few controls (the style
// model, core/theme/style-model.ts). Pages across the top: Global sets the controls for every diagram type and its
// preview goes through the types (arrows, dots, ←/→); a type's page (Flowchart, Sequence…) overrides them for that type
// and has a few item fields of its own, and previews that type only. The left half holds the page's controls; the
// right half previews the style in every theme (preview.ts). "Start from" (above the pages, with the name) picks the
// style: a saved one is edited in place, a built-in or source one starts a copy, saved under a new id. Saved styles
// go through the store and the shared registry, so open diagrams that use them redraw. <mmdx-style-editor> wraps it.
import { memoryStyleStore } from '../adapters/themes.js';
import type { CoreContext } from '../core/context.js';
import { BUILTIN_THEMES } from '../core/theme/builtin.js';
import { BASELINE } from '../core/theme/registry.js';
import { BASE_STYLE_ID } from '../core/theme/style.js';
import { clearOverride, ownCount, STYLE_TYPES, styleFileOf, styleModelOf, type StyleType } from '../core/theme/style-model.js';
import type { ResolvedTheme, StyleFile, ThemeFile } from '../core/theme/types.js';
import { STYLE_SCHEMA_VERSION } from '../core/theme/types.js';
import { download } from '../dom/export.js';
import { ensureBuiltinThemes } from '../platform/themes.js';
import { Owner } from '../reactive/owner.js';
import { signal } from '../reactive/signal.js';
import type { MenuEntry } from '../ui/blocks/menu.js';
import { createTabs } from '../ui/blocks/tabs.js';
import { h } from '../ui/kit/h.js';
import { defaultSample } from './constants.js';
import { ModelHistory } from './history.js';
import { PreviewPane } from './preview.js';
import { EditorShell, type ShellEmbed } from './shell.js';
import { metaRow, pageControls, syncMarks, typeLabel, type StylePage, type StyleState } from './style-controls.js';
import { StyleLibrary } from './style-library.js';
import type { StyleEditorEventMap, StyleEditorOptions } from './types.js';
import { clone, emit, isObj, same } from './util.js';

export class StyleEditor {
  readonly ctx: CoreContext;
  /** Resolves when the style list is loaded and the first style is open. */
  ready: Promise<void>;
  private o: StyleEditorOptions;
  private readonly ui: EditorShell;
  private readonly lib: StyleLibrary;
  private readonly preview: PreviewPane;
  private readonly history: ModelHistory<StyleState>;
  private readonly owner = new Owner('style editor');
  private startId = BASE_STYLE_ID;
  private editId: string | null = null;
  private state: StyleState = { name: '', model: styleModelOf({ id: BASE_STYLE_ID }) };
  private initial: StyleState = this.state;
  /** The merged style of `startId`: what the controls scale. */
  private start: StyleFile = { id: BASE_STYLE_ID };
  private savedFile: StyleFile | null = null;
  private file: StyleFile | null = null;
  private isDirty = false;
  private ver = 0;
  private readonly resolved = new Map<string, ResolvedTheme>();
  private readonly themeSel = signal(BASELINE);
  private extraThemes: ThemeFile[] = [];
  /** The page shown (not an undo step). */
  private readonly page = signal<StylePage>('global');
  /** The type Global's preview shows. */
  private globalType: StyleType = 'flowchart';
  private readonly pages: ReturnType<typeof createTabs<StylePage>>;
  private readonly meta = h('div', { class: 'ed-meta-box' });
  private queued: string | undefined;
  private destroyed = false;

  /** `embed` (internal): mounted in a host's dialog with tabs, as the studio's theme and style dialog does. */
  constructor(private readonly host: HTMLElement, options: StyleEditorOptions = {}, embed?: ShellEmbed) {
    this.o = { ...options };
    this.ui = new EditorShell(host, {
      product: 'style-editor', storage: options.storage, ctx: options.ctx, ui: options.ui, title: 'te.styleTitle', embed, top: true,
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
    this.lib = new StyleLibrary(options.store ?? memoryStyleStore(), {
      dialogs: this.ui.dialogs,
      toast: (text, error) => this.ui.toaster.show(text, error ? { error: true } : {}),
      showErrors: (title, lines) => this.ui.showErrors(title, lines),
      download: (name, text) => download(name, text, 'application/json'),
      emit: (type, detail, cancelable) => emit<StyleEditorEventMap, typeof type>(this.host, type, detail as never, cancelable),
      options: () => this.o,
      themes: () => this.extraThemes,
      ctx: this.ctx,
      t,
    });
    if (options.previewTheme) this.themeSel.set(options.previewTheme);
    this.preview = new PreviewPane({
      ctx: this.ctx, t, heading: t('te.inEachTheme'), selected: this.themeSel,
      variants: () => this.themeList(),
      look: (theme) => this.look(theme),
      sample: (type) => this.o.samples?.[type] ?? defaultSample(type),
      nav: 'cycle', types: STYLE_TYPES,
      onType: (type) => void (this.globalType = type as StyleType),
    });
    this.ui.side.append(this.preview.el);
    // the pages: a tablist across the top, the left half its panel
    const pid = (p: StylePage): string => `ed-page-${this.ctx.idPrefix}${p}`;
    this.ui.controls.id = `ed-pages-${this.ctx.idPrefix}panel`;
    this.ui.controls.setAttribute('role', 'tabpanel');
    this.pages = createTabs<StylePage>({
      label: t('te.pages'), class: 'ed-pages', value: this.page,
      tabs: (['global', ...STYLE_TYPES] as StylePage[]).map((p) => ({ value: p, label: p === 'global' ? t('te.global') : typeLabel(t, p), id: pid(p), controls: this.ui.controls.id })),
      onChange: (p) => this.showPage(p),
    });
    this.ui.top.append(this.meta, this.pages.el);
    this.showPage('global');
    this.ui.note.replaceChildren(h('span', { class: 'ed-hint' }, t('te.styleNote')));
    this.ui.layout(this.presentation());
    this.ui.controls.append(h('div', { class: 'ed-loading' }, t('te.loading')));
    this.owner.add(this.ctx.themes.onChange(() => void this.loadThemes()));
    this.ready = this.load(options.style);
  }

  // ---- public API -------------------------------------------------------------------------------------------------

  /** The page shown: `global` or a diagram type's. */
  get currentPage(): StylePage {
    return this.page.peek();
  }

  /** Shows a page: Global (its preview goes through the types) or a type's (its preview shows that type only). */
  showPage(p: StylePage): void {
    this.history.endStep();
    if (this.page.peek() !== p) this.page.set(p);
    this.ui.controls.setAttribute('aria-labelledby', `ed-page-${this.ctx.idPrefix}${p}`);
    this.preview.show(p === 'global' ? this.globalType : p, p === 'global');
    this.render();
    this.ui.controls.scrollTop = 0;
  }

  get options(): Readonly<StyleEditorOptions> {
    return this.o;
  }

  get dirty(): boolean {
    return this.isDirty;
  }

  /** The id the style is saved under: the style edited in place, or the new copy's. */
  get styleId(): string {
    return this.editId ?? this.file?.id ?? this.startId;
  }

  /** The style picked in Start from (the style opened). */
  get startedFrom(): string {
    return this.startId;
  }

  /** A copy of the draft as a style file. */
  get draftStyle(): StyleFile | null {
    return this.file ? clone(this.file) : null;
  }

  set(patch: Partial<StyleEditorOptions>): Promise<string> {
    const prev = this.o;
    this.o = { ...this.o, ...patch };
    const id = (): string => this.startId;
    if ('ui' in patch) this.ui.shell.setUi(this.o.ui);
    if ('presentation' in patch && patch.presentation !== prev.presentation) this.ui.layout(this.presentation());
    if ('storage' in patch && patch.storage) this.ui.shell.setStorage(patch.storage);
    if (('store' in patch && patch.store && patch.store !== prev.store) || ('source' in patch && patch.source !== prev.source)) {
      if (patch.store) this.lib.store = patch.store;
      this.ready = this.load(this.o.style ?? id());
      return this.ready.then(id);
    }
    if ('themeSource' in patch && patch.themeSource !== prev.themeSource) void this.loadThemes();
    if ('previewTheme' in patch && patch.previewTheme) this.preview.pick(patch.previewTheme);
    let done: Promise<unknown> = Promise.resolve();
    if ('style' in patch && patch.style) {
      if (!this.lib.loaded) {
        this.queued = patch.style;
        done = this.ready;
      } else if (patch.style !== id()) done = this.select(patch.style);
    }
    if ('canEdit' in patch || 'canDelete' in patch) this.render();
    if ('samples' in patch) this.preview.refresh();
    return done.then(id);
  }

  async save(): Promise<boolean> {
    this.history.endStep();
    if (!this.file || !this.lib.canEdit()) return false;
    if (!this.isDirty && this.editId) return true;
    const file = { ...this.file, id: this.editId ?? this.lib.uniqueId(this.state.name) };
    if (!(await this.lib.save(file)) || this.destroyed) return false;
    this.rebase(file.id);
    return true;
  }

  undo(): void {
    this.history.undo();
  }

  redo(): void {
    this.history.redo();
  }

  async select(id: string, opts: { force?: boolean } = {}): Promise<boolean> {
    if (!opts.force && this.file && !(await this.confirmLeave())) return false;
    if (this.destroyed) return false;
    this.openStyle(id);
    return true;
  }

  /** Back to the style as it was opened (one undo step). */
  reset(): void {
    this.discard();
  }

  discard(): void {
    this.history.record();
    this.state = clone(this.initial);
    this.changed(true);
  }

  async importText(text: string): Promise<boolean> {
    const file = await this.lib.parseImport(text);
    if (!file || !(await this.confirmLeave()) || !(await this.lib.importFile(file)) || this.destroyed) return false;
    this.openStyle(file.id);
    return true;
  }

  open(): void {
    this.ui.open();
  }

  async close(): Promise<boolean> {
    if (this.presentation() !== 'dialog') return true;
    if (!(await this.confirmLeave()) || this.destroyed) return false;
    this.ui.hide();
    emit<StyleEditorEventMap, 'mmdx-style-close'>(this.host, 'mmdx-style-close', { id: this.styleId });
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
  }

  // ---- loading and opening ----------------------------------------------------------------------------------------

  private presentation(): 'inline' | 'dialog' {
    return this.o.presentation === 'dialog' ? 'dialog' : 'inline';
  }

  private async load(want?: string): Promise<void> {
    await Promise.all([this.lib.load(), this.loadThemes()]);
    if (this.destroyed) return;
    const target = this.queued ?? want ?? (this.file ? this.startId : BASE_STYLE_ID);
    this.queued = undefined;
    this.openStyle(this.lib.files.peek().has(target) ? target : BASE_STYLE_ID);
  }

  /** The themes of the shared registry and the theme source (besides the built-in ones): the preview's strip. */
  private async loadThemes(): Promise<void> {
    await ensureBuiltinThemes();
    const builtin = new Set(BUILTIN_THEMES.map((x) => x.id));
    const out = new Map<string, ThemeFile>();
    for (const x of this.ctx.themes.list()) if (!builtin.has(x.id)) {
      const f = this.ctx.themes.raw(x.id);
      if (f) out.set(f.id, f);
    }
    const src = this.o.themeSource;
    if (src) {
      const infos = await src.list().catch(() => []);
      const files = await Promise.all(infos.map((i) => src.get(i.id).catch(() => null)));
      for (const f of files) if (f && !builtin.has(f.id)) out.set(f.id, f);
    }
    if (this.destroyed) return;
    const next = [...out.values()];
    if (same(next, this.extraThemes)) return;
    this.extraThemes = next;
    this.lib.rethemed();
    this.resolved.clear();
    this.ver++;
    this.preview.syncStrip();
  }

  /** The preview's themes: the built-in pair, then the others, light ones first. */
  private themeList(): { id: string; label: string }[] {
    const list = this.lib.reg.peek().list();
    const order = (ap: string): number => (ap === 'dark' ? 1 : 0);
    const builtin = new Set(BUILTIN_THEMES.map((x) => x.id));
    return [...list.filter((x) => builtin.has(x.id)), ...list.filter((x) => !builtin.has(x.id)).sort((a, b) => order(a.appearance) - order(b.appearance))].map((x) => ({ id: x.id, label: x.name }));
  }

  private openStyle(id: string): void {
    const files = this.lib.files.peek();
    const e = files.get(id) ?? files.get(BASE_STYLE_ID)!;
    id = e.file.id;
    this.startId = id;
    this.editId = this.lib.isReadOnly(id) ? null : id;
    this.start = this.lib.reg.peek().style(id);
    const name = this.editId ? e.file.name || id : this.ui.t('te.copyName', { name: e.file.name || id });
    this.state = { name, model: styleModelOf(this.start, this.lib.reg.peek().style(BASE_STYLE_ID)) };
    this.initial = clone(this.state);
    this.savedFile = this.build();
    this.history.reset();
    this.changed(true);
    emit<StyleEditorEventMap, 'mmdx-style-select'>(this.host, 'mmdx-style-select', { id });
  }

  private rebase(id: string): void {
    this.startId = id;
    this.editId = id;
    this.start = this.lib.reg.peek().style(id);
    this.state = { name: this.state.name, model: styleModelOf(this.start, this.lib.reg.peek().style(BASE_STYLE_ID)) };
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

  private build(): StyleFile {
    const reg = this.lib.reg.peek();
    const e = this.editId ? this.lib.files.peek().get(this.editId) : undefined;
    // edited in place: what the file keeps is what differs from the style it extends; a copy: from the style it copies
    const file = styleFileOf({
      start: this.start, clean: reg.style(BASE_STYLE_ID), model: this.state.model, ...(e ? { base: reg.style(e.file.extends || BASE_STYLE_ID) } : {}),
      head: {
        id: this.editId ?? this.lib.uniqueId(this.state.name), name: this.state.name.trim() || this.ui.t('te.styleNameDefault'),
        extends: e ? e.file.extends || BASE_STYLE_ID : this.startId,
        ...(e?.file.description ? { description: e.file.description } : {}),
      },
    });
    file.schemaVersion = STYLE_SCHEMA_VERSION;
    return file;
  }

  /** The value of an item field (`flowchart.node.fill`) in the style the editor started from. */
  private startValue(path: string): unknown {
    return path.split('.').reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), this.start);
  }

  private look(theme: string): { theme: ResolvedTheme; key: string } | null {
    if (!this.file) return null;
    let T = this.resolved.get(theme);
    if (!T) {
      const reg = this.lib.reg.peek();
      T = reg.resolveDraft(reg.raw(theme) ?? reg.raw(BASELINE), this.file);
      this.resolved.set(theme, T);
    }
    return { theme: T, key: `${this.ver}\u0000${theme}` };
  }

  private edit(f: (s: StyleState) => void, rebuild = false): void {
    if (!this.lib.canEdit()) return;
    this.history.record();
    f(this.state);
    this.changed(rebuild);
  }

  private changed(rebuild: boolean): void {
    const prev = this.file;
    this.file = this.build();
    // a new name changes nothing drawn
    const { name: _a, id: _b, ...was } = prev ?? { name: '', id: '' };
    const { name: _c, id: _d, ...now } = this.file;
    if (rebuild || !same(was, now)) {
      this.ver++;
      this.resolved.clear();
    }
    const wasDirty = this.isDirty;
    this.isDirty = !same(this.file, this.savedFile);
    if (rebuild) this.render();
    else this.marks();
    this.status();
    this.preview.refresh();
    if (wasDirty !== this.isDirty) emit<StyleEditorEventMap, 'mmdx-style-dirty'>(this.host, 'mmdx-style-dirty', { id: this.styleId, dirty: this.isDirty });
  }

  // ---- views ------------------------------------------------------------------------------------------------------

  private render(): void {
    if (!this.file) return;
    const editable = this.lib.canEdit();
    const env = { t: this.ui.t, state: this.state, canEdit: editable, edit: (f: (s: StyleState) => void, rebuild?: boolean) => this.edit(f, rebuild) };
    this.meta.replaceChildren(metaRow({ ...env, lib: this.lib, startId: this.startId, startFrom: (id) => void this.select(id).then((ok) => !ok && this.render()) }));
    this.ui.controls.replaceChildren(...pageControls({
      ...env, page: this.page.peek(),
      startValue: (path) => this.startValue(path),
      endStep: () => this.history.endStep(),
    }));
    if (!editable) for (const root of [this.ui.controls, this.meta]) root.querySelectorAll<HTMLInputElement>('input, button, select:not(.ed-start)').forEach((e) => void (e.disabled = true));
    this.ui.roTag.hidden = editable;
    this.marks();
  }

  /** The page's controls marked as following Global or overridden; each type's tab with its count of own settings. */
  private marks(): void {
    const t = this.ui.t, m = this.state.model;
    syncMarks(this.ui.controls, m, t, this.lib.canEdit(), (type, k) => this.edit((s) => clearOverride(s.model, type, k), true));
    for (const type of STYLE_TYPES) {
      const b = this.pages.el.querySelector<HTMLElement>(`[role=tab][data-tab="${type}"]`);
      if (!b) continue;
      const n = ownCount(m, type);
      let badge = b.querySelector<HTMLElement>('.ed-count');
      if (!n) badge?.remove();
      else {
        badge ??= b.appendChild(h('span', { class: 'ed-count', 'aria-hidden': 'true' }));
        badge.textContent = String(n);
      }
      const name = typeLabel(t, type);
      b.setAttribute('aria-label', n ? t('te.pageOwn', { name, n }) : name);
      b.title = n ? t('te.pageOwn', { name, n }) : '';
    }
  }

  private status(): void {
    const t = this.ui.t;
    const from = this.lib.files.peek().get(this.startId)?.file.name ?? this.startId;
    this.ui.status.textContent = this.isDirty ? t('te.unsaved') : this.editId ? '' : t('te.newFrom', { name: from });
    this.ui.status.classList.toggle('dirty', this.isDirty);
    this.ui.saveBtn.disabled = !this.lib.canEdit() || (!this.isDirty && !!this.editId);
    this.ui.resetBtn.disabled = !this.lib.canEdit() || same(this.state, this.initial);
  }

  private menu(): MenuEntry[] {
    const t = this.ui.t;
    const edit = this.lib.canEdit();
    const e = this.editId ? this.lib.files.peek().get(this.editId) : undefined;
    const item = (label: string, title: string, run: () => void, danger = false): MenuEntry => ({ label, title, run, ...(danger ? { class: 'danger' } : {}) });
    return [
      edit && item(t('te.import'), t('te.importStyleTitle'), () => this.ui.pickFile()),
      item(t('te.export'), t('te.exportStyleTitle'), () => this.file && this.lib.exportFile({ ...this.file, id: this.styleId })),
      this.o.canDelete && this.lib.store.delete && e && item(t('te.delete'), t('te.deleteStyleTitle'), () => void this.lib.remove(e.file.id, this.state.name).then((ok) => {
        if (ok && !this.destroyed) this.openStyle(BASE_STYLE_ID);
      }), true),
    ].filter((x): x is MenuEntry => !!x);
  }
}
