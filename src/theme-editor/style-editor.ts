// The style editor (design 006): how the items of every diagram type look, simplified to a few controls (the style
// model, core/theme/style-model.ts). Pages across the top: Global names the style and sets the controls for every
// diagram type, its preview going through the types (arrows, dots, ←/→); a type's page (Flowchart, Sequence…) holds
// only that type's own settings and previews that type. The left half holds the page's controls; the right half
// previews the style in every theme (preview.ts). The editor edits a draft: it opens with stock Mermaid's look (the
// built-in Mermaid style), Use style loads another style's settings into it (a saved one is then edited in place, a
// built-in or the host's starts a copy), Import loads a file; Save writes the draft (a new style under its name, or
// the saved style it was loaded from), Save as new a copy. Saved styles go through the store and the shared registry,
// so open diagrams that use them redraw. <mmdx-style-editor> wraps it.
import { memoryStyleStore } from '../adapters/themes.js';
import type { CoreContext } from '../core/context.js';
import { BUILTIN_THEMES } from '../core/theme/builtin.js';
import { BASELINE } from '../core/theme/registry.js';
import { BASE_STYLE_ID } from '../core/theme/style.js';
import { STYLE_TYPES, styleFileOf, styleModelOf, type StyleType } from '../core/theme/style-model.js';
import type { ResolvedTheme, StyleFile, ThemeFile } from '../core/theme/types.js';
import { STYLE_SCHEMA_VERSION } from '../core/theme/types.js';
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
import { PreviewPane } from './preview.js';
import { EditorShell, type ShellEmbed } from './shell.js';
import { itemPaths, pageControls, typeLabel, type StylePage, type StyleState } from './style-controls.js';
import { StyleLibrary } from './style-library.js';
import type { StyleEditorEventMap, StyleEditorOptions } from './types.js';
import { clone, emit, isObj, same } from './util.js';

/** The style a new draft has the look of: stock Mermaid's. */
export const DRAFT_STYLE_ID = 'mermaid';

/** Where the draft comes from. */
interface Origin {
  /** The style it was loaded from (an imported file's id). */
  id: string;
  /** The saved style Save writes back to (null: Save makes a new style). */
  edit: string | null;
  /** The file whose own sections the draft keeps (the saved style edited, an imported file). */
  own: StyleFile | null;
  /** What the draft's file extends. */
  extends: string;
  /** The id a new style is saved under when it is free (an imported file's). */
  newId?: string;
  /** Loaded from a file (Import), not a style of the list. */
  imported?: boolean;
  /** A new draft (stock Mermaid's look), no style picked. */
  fresh?: boolean;
}

export class StyleEditor {
  readonly ctx: CoreContext;
  /** Resolves when the style list is loaded and the draft is open. */
  ready: Promise<void>;
  private o: StyleEditorOptions;
  private readonly ui: EditorShell;
  private readonly lib: StyleLibrary;
  private readonly preview: PreviewPane;
  private readonly history: ModelHistory<StyleState>;
  private readonly owner = new Owner('style editor');
  private origin: Origin = { id: DRAFT_STYLE_ID, edit: null, own: null, extends: DRAFT_STYLE_ID };
  private state: StyleState = { name: '', model: styleModelOf({ id: DRAFT_STYLE_ID }) };
  private initial: StyleState = this.state;
  /** The merged style the draft was loaded from: what the controls change. */
  private start: StyleFile = { id: DRAFT_STYLE_ID };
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
  /** Use style: a menu of the styles to load into the draft, and Import. */
  private readonly useBtn: HTMLButtonElement;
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
    // Use style, before the ⋯ menu (in the header, or the host's)
    this.useBtn = h('button', { type: 'button', class: 'ed-use', title: t('te.useStyleTitle'), 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, t('te.useStyle'), icon(I_chevronDown, 14));
    this.useBtn.addEventListener('click', () => this.ui.openMenu(this.useBtn, () => this.useMenu(), t('te.useStyle')));
    this.ui.menuBtn.before(this.useBtn);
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
    this.ui.top.append(this.pages.el);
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

  /** The id the draft is saved under: the saved style it edits, or the new style's. */
  get styleId(): string {
    return this.origin.edit ?? this.file?.id ?? this.origin.id;
  }

  /** The style the draft was loaded from (Mermaid for a new draft; an imported file's id). */
  get startedFrom(): string {
    return this.origin.id;
  }

  /** A copy of the draft as a style file. */
  get draftStyle(): StyleFile | null {
    return this.file ? clone(this.file) : null;
  }

  set(patch: Partial<StyleEditorOptions>): Promise<string> {
    const prev = this.o;
    this.o = { ...this.o, ...patch };
    const id = (): string => this.origin.id;
    if ('ui' in patch) this.ui.shell.setUi(this.o.ui);
    if ('presentation' in patch && patch.presentation !== prev.presentation) this.ui.layout(this.presentation());
    if ('storage' in patch && patch.storage) this.ui.shell.setStorage(patch.storage);
    if (('store' in patch && patch.store && patch.store !== prev.store) || ('source' in patch && patch.source !== prev.source)) {
      if (patch.store) this.lib.store = patch.store;
      // the same draft source again (a new draft stays new)
      this.ready = this.load(this.o.style ?? (this.file && !this.origin.fresh && !this.origin.imported ? id() : undefined));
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

  /**
   * Saves the draft: back to the saved style it was loaded from, else as a new style under its name (an imported
   * file under its own id when that is free). Built-in and the host's styles are never written.
   */
  async save(): Promise<boolean> {
    this.history.endStep();
    if (!this.file || !this.lib.canEdit()) return false;
    if (!this.isDirty && this.origin.edit) return true;
    const n = this.origin.newId;
    return this.write({ ...this.file, id: this.origin.edit ?? (n && !this.lib.files.peek().has(n) ? n : this.lib.uniqueId(this.state.name)) });
  }

  /** Saves the draft as a new style (a copy of the saved style it edits, named "… copy" when its name is unchanged). */
  async saveAsNew(): Promise<boolean> {
    this.history.endStep();
    const e = this.origin.edit ? this.lib.files.peek().get(this.origin.edit) : undefined;
    if (!e) return this.save();
    if (!this.file || !this.lib.canEdit()) return false;
    const name = this.state.name.trim() === (e.file.name ?? e.file.id) ? this.ui.t('te.copyName', { name: this.state.name.trim() }) : this.state.name;
    if (name !== this.state.name) this.state = { ...this.state, name };
    return this.write({ ...this.file, id: this.lib.uniqueId(name), name });
  }

  undo(): void {
    this.history.undo();
  }

  redo(): void {
    this.history.redo();
  }

  /**
   * Use style: loads a style's settings into the draft (asking first about unsaved changes). A saved style is then
   * edited in place; a built-in or the host's starts a copy. Resolves false when the user stays or there is no such style.
   */
  async select(id: string, opts: { force?: boolean } = {}): Promise<boolean> {
    if (!this.lib.files.peek().has(id)) return false;
    if (!opts.force && this.file && !(await this.confirmLeave())) return false;
    if (this.destroyed) return false;
    this.useStyle(id);
    return true;
  }

  /** Back to the draft as it was loaded (one undo step). */
  reset(): void {
    this.discard();
  }

  discard(): void {
    this.history.record();
    this.state = clone(this.initial);
    this.changed(true);
  }

  /** Import: loads a style file into the draft (asking first about unsaved changes); Save stores it. */
  async importText(text: string): Promise<boolean> {
    if (!this.lib.canEdit()) return false;
    const file = await this.lib.parseImport(text);
    if (!file || !(await this.confirmLeave()) || this.destroyed) return false;
    this.loadDraft({ id: file.id, edit: null, own: file, extends: file.extends ?? BASE_STYLE_ID, newId: file.id, imported: true }, file.name || file.id, this.lib.reg.peek().mergeStyleDraft(file), true);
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
    this.useBtn.remove();
  }

  // ---- loading the draft ------------------------------------------------------------------------------------------

  private presentation(): 'inline' | 'dialog' {
    return this.o.presentation === 'dialog' ? 'dialog' : 'inline';
  }

  /** The style list, then the draft: `want`'s settings when it is a style of the list, else a new draft. */
  private async load(want?: string): Promise<void> {
    await Promise.all([this.lib.load(), this.loadThemes()]);
    if (this.destroyed) return;
    const target = this.queued ?? want;
    this.queued = undefined;
    if (target && this.lib.files.peek().has(target)) this.useStyle(target);
    else this.fresh();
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

  /** A new draft: stock Mermaid's look, saved as a new style. */
  private fresh(): void {
    this.loadDraft({ id: DRAFT_STYLE_ID, edit: null, own: null, extends: DRAFT_STYLE_ID, fresh: true }, this.ui.t('te.styleNameDefault'), this.lib.reg.peek().style(DRAFT_STYLE_ID));
  }

  /** A style of the list into the draft: a saved one edited in place, a built-in or the host's as a copy. */
  private useStyle(id: string): void {
    const e = this.lib.files.peek().get(id)!;
    const saved = !this.lib.isReadOnly(id);
    const name = e.file.name || id;
    this.loadDraft(saved ? { id, edit: id, own: e.file, extends: e.file.extends || BASE_STYLE_ID } : { id, edit: null, own: null, extends: id },
      saved ? name : this.ui.t('te.copyName', { name }), this.lib.reg.peek().style(id));
  }

  /** The draft from `start` (merged), named `name`; `unsaved`: nothing is saved yet (an import). */
  private loadDraft(origin: Origin, name: string, start: StyleFile, unsaved = false): void {
    this.origin = origin;
    this.start = start;
    this.state = { name, model: styleModelOf(start) };
    this.initial = clone(this.state);
    this.savedFile = unsaved ? null : this.build();
    this.history.reset();
    this.changed(true);
    emit<StyleEditorEventMap, 'mmdx-style-select'>(this.host, 'mmdx-style-select', { id: origin.id });
  }

  /** Writes `file`; the draft then edits the saved style. */
  private async write(file: StyleFile): Promise<boolean> {
    if (!(await this.lib.save(file)) || this.destroyed) return false;
    const e = this.lib.files.peek().get(file.id)!;
    this.origin = { id: file.id, edit: file.id, own: e.file, extends: e.file.extends || BASE_STYLE_ID };
    this.start = this.lib.reg.peek().style(file.id);
    this.state = { name: this.state.name, model: styleModelOf(this.start) };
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

  private build(): StyleFile {
    const o = this.origin;
    const n = o.newId && !this.lib.files.peek().has(o.newId) ? o.newId : undefined;
    const file = styleFileOf({
      start: this.start, clean: this.lib.reg.peek().style(BASE_STYLE_ID), model: this.state.model, own: o.own,
      head: {
        id: o.edit ?? n ?? this.lib.uniqueId(this.state.name), name: this.state.name.trim() || this.ui.t('te.styleNameDefault'),
        extends: o.extends,
        ...(o.own?.description ? { description: o.own.description } : {}),
      },
    });
    file.schemaVersion = STYLE_SCHEMA_VERSION;
    return file;
  }

  /** The value of an item field (`flowchart.node.fill`) in the style the draft was loaded from. */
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
    this.ui.controls.replaceChildren(...pageControls({
      t: this.ui.t, state: this.state, canEdit: editable, page: this.page.peek(),
      edit: (f, rebuild) => this.edit(f, rebuild),
      startValue: (path) => this.startValue(path),
      endStep: () => this.history.endStep(),
    }));
    if (!editable) this.ui.controls.querySelectorAll<HTMLInputElement>('input, button, select').forEach((e) => void (e.disabled = true));
    this.ui.roTag.hidden = editable;
    this.marks();
  }

  /** A type's tab has a dot while one of its settings differs from the style the draft was loaded from. */
  private marks(): void {
    const t = this.ui.t, items = this.state.model.items;
    for (const type of STYLE_TYPES) {
      const b = this.pages.el.querySelector<HTMLElement>(`[role=tab][data-tab="${type}"]`);
      if (!b) continue;
      const changed = itemPaths(type).some((p) => Object.hasOwn(items, p) && !same(items[p], this.startValue(p)));
      b.classList.toggle('ed-changed', changed);
      const name = typeLabel(t, type);
      b.setAttribute('aria-label', changed ? t('te.pageChanged', { name }) : name);
      b.title = changed ? t('te.pageChanged', { name }) : '';
    }
  }

  private status(): void {
    const t = this.ui.t;
    const from = this.origin.imported ? this.origin.id : this.lib.files.peek().get(this.origin.id)?.file.name ?? this.origin.id;
    this.ui.status.textContent = this.isDirty ? t('te.unsaved') : this.origin.edit ? '' : t('te.newFrom', { name: from });
    this.ui.status.classList.toggle('dirty', this.isDirty);
    this.ui.saveBtn.disabled = !this.lib.canEdit() || (!this.isDirty && !!this.origin.edit);
    this.ui.resetBtn.disabled = !this.lib.canEdit() || same(this.state, this.initial);
  }

  /** Use style: the styles by where they come from (the one the draft was loaded from ticked), then Import. */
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
    out.push('sep', { label: t('te.import'), title: t('te.importStyleTitle'), disabled: !this.lib.canEdit(), run: () => this.ui.pickFile() });
    return out;
  }

  private menu(): MenuEntry[] {
    const t = this.ui.t;
    const edit = this.lib.canEdit();
    const e = this.origin.edit ? this.lib.files.peek().get(this.origin.edit) : undefined;
    const item = (label: string, title: string, run: () => void, danger = false): MenuEntry => ({ label, title, run, ...(danger ? { class: 'danger' } : {}) });
    return [
      edit && e && item(t('te.saveAsNew'), t('te.saveAsNewTitle'), () => void this.saveAsNew()),
      item(t('te.export'), t('te.exportStyleTitle'), () => this.file && this.lib.exportFile({ ...this.file, id: this.styleId })),
      this.o.canDelete && this.lib.store.delete && e && item(t('te.delete'), t('te.deleteStyleTitle'), () => void this.lib.remove(e.file.id, this.state.name).then((ok) => {
        if (ok && !this.destroyed) this.fresh();
      }), true),
    ].filter((x): x is MenuEntry => !!x);
  }
}
