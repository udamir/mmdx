// The theme editor (§8.3, UC3; design 006): two parts — Colours, the theme library (library.ts) and its draft: the
// palette with its role colours, the appearance and the light / dark link; and Style, the style library
// (style-library.ts) and its draft: how the items of every diagram type look (style-part.ts). Each part has its list,
// its main column, the floating style toolbar over the selected tile and the live preview. Effects keep the views in step with the draft; edits redraw
// the tiles they affect and the preview after a short pause. Can be mounted into any element; <mmdx-theme-editor>
// wraps it.
import { memoryThemeStore } from '../adapters/themes.js';
import { ComponentShell } from '../view/component-shell.js';
import { Owner } from '../reactive/owner.js';
import { type StorageAdapter } from '../ports.js';
import { ensureBuiltinThemes } from '../platform/themes.js';
import type { CoreContext } from '../core/context.js';
import { BUILTIN_THEMES } from '../core/theme/builtin.js';
import type { ThemeFile } from '../core/theme/types.js';
import type { DiagramType } from '../core/types.js';
import { download } from '../dom/export.js';
import { Scope } from '../ui/blocks/block.js';
import { COLOR_PICKER_CSS } from '../ui/blocks/color-picker.js';
import { DISCLOSURE_CSS } from '../ui/blocks/disclosure.js';
import { MENU_CSS } from '../ui/blocks/menu.js';
import { SEGMENTED_CSS } from '../ui/blocks/segmented.js';
import { TABS_CSS } from '../ui/blocks/tabs.js';
import { TILE_GALLERY_CSS } from '../ui/blocks/tile-gallery.js';
import { TOOLBAR_CSS as BAR_CSS } from '../ui/blocks/toolbar.js';
import { ZOOM_BAR_CSS } from '../ui/blocks/zoom-bar.js';
import { DIALOG_CSS, Dialogs } from '../ui/kit/dialog.js';
import { h } from '../ui/kit/h.js';
import { registerMessages, type I18n } from '../i18n.js';
import { THEME_EDITOR_MESSAGES } from './messages.js';
import { TOOLBAR_MESSAGES } from '../ui/messages/toolbar.js';
import { PopoverManager, Toaster } from '../ui/kit/popover.js';
import { formatKeys } from '../ui/kit/keys.js';
import { ShortcutRegistry } from '../view/keymap.js';
import { effect, signal, untracked } from '../reactive/signal.js';
import { createStyleToolbar, type StyleToolbarHandle } from '../ui/diagram/style-toolbar.js';
import { ALIASES, adoptStyles, BASE, TOKENS } from '../ui/kit/base.js';
import { THEME_EDITOR_CSS } from './styles.js';
import { STYLE_TOOLBAR_CSS } from '../ui/diagram/toolbar-styles.js';
import { card } from './cards/card.js';
import { pageCard } from './cards/page.js';
import { paletteCard } from './cards/palette.js';
import { UNDRAWN } from './constants.js';
import { Draft, type DraftKind } from './draft.js';
import { BASE_STYLE_ID } from '../core/theme/style.js';
import type { StyleFile } from '../core/theme/types.js';
import { StyleLibrary } from './style-library.js';
import { stylePart, styleListView } from './style-part.js';
import { createTabs } from '../ui/blocks/tabs.js';
import type { Env, GalleryRef } from './env.js';
import { disableIfReadOnly, renderErrors } from './fields.js';
import { header } from './header.js';
import { ThemeLibrary } from './library.js';
import { listView, type ListView } from './list-view.js';
import { createPreview, type Preview } from './preview.js';
import { renderProps } from './props.js';
import { styleApi } from './toolbar-api.js';
import type { ThemeEditorOptions, TileSel } from './types.js';
import { derived, emit, isObj } from './util.js';

export class ThemeEditor {
  readonly ctx: CoreContext;
  /** Resolves when the theme list is loaded and the first theme is open. */
  ready: Promise<void>;
  private o: ThemeEditorOptions;
  /** The shadow root, i18n, context, storage, popovers, scheme and events (A8: the kernel's component shell, without a scene kernel). */
  private readonly shell: ComponentShell;
  private readonly storage: StorageAdapter;
  private readonly i18n: I18n;
  private readonly shadow: ShadowRoot;
  private readonly frame: HTMLElement;
  private readonly dlg: HTMLElement;
  private readonly list: HTMLElement;
  private readonly main: HTMLElement;
  private readonly side: HTMLElement;
  private readonly body: HTMLElement;
  private readonly roTag: HTMLElement;
  private readonly head: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly fileInput: HTMLInputElement;
  private readonly toolbar: StyleToolbarHandle;
  private readonly dialogs: Dialogs;
  private readonly pops: PopoverManager;
  private readonly toaster: Toaster;
  private readonly keys = new ShortcutRegistry();
  private readonly ac = new AbortController();
  private readonly owner = new Owner('theme editor');
  private readonly draft: Draft;
  private readonly lib: ThemeLibrary;
  /** The part shown: the theme's colours or the style (design 006). */
  private readonly part = signal<'colours' | 'style'>('colours');
  private readonly styleDraft: Draft;
  private readonly styleLib: StyleLibrary;
  private readonly styleType = signal<DiagramType>('flowchart');
  /** The theme the style is previewed with. */
  private readonly previewTheme = signal<string>('default-light');
  private styleList!: { render(): void; destroy(): void };
  private readonly env: Env;
  private readonly listView: ListView;
  private readonly preview: Preview;

  // view state
  private readonly sel = signal<TileSel | null>(null);
  private readonly previewType = signal<DiagramType>('flowchart');
  private readonly samples = signal<Readonly<Record<string, string>>>({});
  private readonly zoom = signal(1);
  /** Bumps when edits should show in the preview (after a pause). */
  private readonly view = signal(0);
  /** Bumps when options the views show change (canEdit, canDelete, canPublish). */
  private readonly rev = signal(0);
  /** Owns the main column's scope, renewed by each `renderMain`. */
  private readonly mainRounds = new Scope();
  private mainScope = this.mainRounds.renew();
  private viewT: ReturnType<typeof setTimeout> | undefined;
  private laidOut = false;
  private destroyed = false;

  constructor(private readonly host: HTMLElement, options: ThemeEditorOptions = {}) {
    registerMessages(THEME_EDITOR_MESSAGES);
    void ensureBuiltinThemes();
    registerMessages(TOOLBAR_MESSAGES);
    this.o = { ...options };
    const shell = (this.shell = new ComponentShell(host, { product: 'theme-editor', storage: options.storage, ctx: options.ctx, ui: options.ui }));
    this.i18n = shell.i18n;
    this.ctx = shell.ctx;
    this.storage = shell.storage;
    this.shadow = shell.shadow;
    adoptStyles(this.shadow, [TOKENS, ALIASES, BASE, DIALOG_CSS, STYLE_TOOLBAR_CSS, BAR_CSS, ZOOM_BAR_CSS, TABS_CSS, SEGMENTED_CSS, MENU_CSS, DISCLOSURE_CSS, TILE_GALLERY_CSS, COLOR_PICKER_CSS, THEME_EDITOR_CSS]);
    const t = this.i18n.t;
    this.readPrefs();

    this.list = h('div', { class: 'te-list', role: 'navigation', 'aria-label': t('te.list') });
    this.main = h('div', { class: 'te-main' });
    this.side = h('div', { class: 'te-preview', role: 'complementary', 'aria-label': t('te.samplePreview') });
    this.body = h('div', { class: 'te-body' }, this.list, this.main, this.side);
    this.roTag = h('span', { class: 'te-ro-tag' }, t('te.readOnly'));
    this.closeBtn = h('button', { type: 'button', class: 'te-close', title: t('te.close'), 'aria-label': t('te.close'), onclick: () => void this.close() }, '×');
    this.fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'te-file', tabindex: '-1', 'aria-hidden': 'true' });
    const titleId = `te-title-${this.ctx.idPrefix}`;
    // its own title bar only as a dialog: embedded (inline), the host's frame already has a title
    this.head = h('div', { class: 'te-head' }, h('b', { id: titleId }, t('te.title')), h('span', { class: 'te-sub' }, t('te.sub')), this.roTag, this.closeBtn);
    this.dlg = h('div', { class: 'te-dialog', role: 'region', 'aria-labelledby': titleId, tabindex: '-1', part: 'panel' }, this.head, this.body, this.fileInput);
    this.frame = h('div', { class: 'te-overlay' });
    this.shadow.append(this.frame);
    // its own confirm and choice dialogs (the shell carries none: a viewer or a diff never opens one, BUG-017)
    this.dialogs = new Dialogs(shell.shadow, shell.i18n.t);
    this.pops = shell.popovers;
    this.toaster = new Toaster(this.shadow);

    // the drafts read the library's registry (created next) only when they resolve; the theme is previewed with the
    // open style when there is one, the style with the theme picked for it
    const themeKind: DraftKind = {
      baseId: 'default-light',
      resolve: (reg, file) => reg.resolveDraft(file as unknown as ThemeFile, this.styleDraft?.current() ? this.styleDraft.id() : BASE_STYLE_ID),
      parent: (reg, ext) => reg.merged(ext) as unknown as Record<string, unknown> | null,
    };
    const styleKind: DraftKind = {
      baseId: BASE_STYLE_ID,
      resolve: (reg, file) => reg.resolveDraft(reg.raw(this.previewTheme()), file as unknown as StyleFile),
      parent: (reg, ext) => reg.style(ext) as unknown as Record<string, unknown>,
    };
    this.draft = new Draft(derived(() => this.lib.reg()), () => this.canEdit(), themeKind);
    this.styleDraft = new Draft(derived(() => this.lib.reg()), () => this.styleLib.canEdit(), styleKind);
    this.lib = new ThemeLibrary(options.store ?? memoryThemeStore(BUILTIN_THEMES), this.draft, {
      dialogs: this.dialogs,
      toast: (text, error) => this.toaster.show(text, error ? { error: true } : {}),
      showErrors: (title, lines) => this.showErrors(title, lines),
      download: (name, text) => download(name, text, 'application/json'),
      emit: (type, detail, cancelable) => emit(this.host, type, detail, cancelable),
      options: () => this.o,
      ctx: this.ctx,
      t,
    });
    this.styleLib = new StyleLibrary(options.styleStore, this.styleDraft, derived(() => this.lib.reg()), {
      dialogs: this.dialogs,
      toast: (text, error) => this.toaster.show(text, error ? { error: true } : {}),
      showErrors: (title, lines) => this.showErrors(title, lines),
      download: (name, text) => download(name, text, 'application/json'),
      options: () => this.o,
      ctx: this.ctx,
      t,
    });
    const galleries = new Set<GalleryRef>();
    const style = (): boolean => this.part.peek() === 'style';
    const self = this;
    this.env = {
      t, tf: (key, fallback) => {
        const v = t(key);
        return v === key ? fallback : v;
      },
      ctx: this.ctx, shadow: this.shadow, dlg: this.dlg, main: this.main, body: this.body,
      get draft() {
        return style() ? self.styleDraft : self.draft;
      },
      lib: this.lib, dialogs: this.dialogs, pops: this.pops,
      sel: this.sel, zoom: this.zoom, openCards: new Set(['palette']), galleries,
      scope: () => this.mainScope,
      canEdit: () => (style() ? this.styleLib.canEdit() : this.canEdit()),
      presentation: () => this.presentation(),
      selectTile: (s) => this.selectTile(s),
      showPreview: (type) => this.previewType.set(type),
      decorate: (root) => this.decorate(root),
      flush: () => this.flush(),
      renderProps: () => renderProps(this.env),
    };

    this.layout(); // before the toolbar: it scopes its listeners to the root node of its host
    // the canvas's floating style toolbar, editing the selected tile's style
    this.toolbar = createStyleToolbar(this.body, styleApi(this.env, () => this.toolbar), { reset: true, i18n: this.i18n });
    const sig = { signal: this.ac.signal };
    this.main.addEventListener('scroll', () => this.toolbar.place(), sig);
    this.main.addEventListener('pointerdown', (ev) => {
      const t0 = ev.composedPath()[0] as Element;
      if (!t0.closest?.('.te-tile, .te-tile-del, .mtb, .te-props')) this.selectTile(null);
    }, sig);
    this.fileInput.addEventListener('change', () => void this.importFile(), sig);
    this.frame.addEventListener('pointerdown', (ev) => {
      if (ev.target === this.frame && this.presentation() === 'dialog') void this.close();
    }, sig);
    this.preview = createPreview(this.env, this.side, {
      type: this.previewType, samples: this.samples, hostSamples: () => this.o.samples, view: this.view,
      keep: (samples) => this.storage.set('teSamples', samples),
    });
    this.listView = listView(this.env, this.list, () => this.o, () => this.fileInput.click());
    this.styleList = styleListView(this.env, this.list, this.styleLib, () => this.fileInput.click());
    this.wire();
    this.wireKeys();
    this.owner.add(effect(() => void this.host.setAttribute('data-ui', shell.scheme())));
    this.ready = this.lib.load(options.theme).then(() => this.styleLib.load(options.style));
  }

  // ---- public API -------------------------------------------------------------------------------------------------

  get options(): Readonly<ThemeEditorOptions> {
    return this.o;
  }

  /** The theme's or the style's draft differs from its saved copy. */
  get dirty(): boolean {
    return (!!this.draft.current() && this.draft.dirty.peek()) || (!!this.styleDraft.current() && this.styleDraft.dirty.peek());
  }

  /** Id of the theme being edited. */
  get themeId(): string {
    return this.draft.id.peek();
  }

  /** A copy of the draft. */
  get draftTheme(): ThemeFile | null {
    return this.draft.snapshot();
  }

  /**
   * Changes options. Resolves with the id of the theme open once what the patch asked for is done: a `theme` asked for
   * before the list loaded opens when it is in; a switch the user cancels (unsaved changes) keeps the open theme.
   */
  set(patch: Partial<ThemeEditorOptions>): Promise<string> {
    const prev = this.o;
    this.o = { ...this.o, ...patch };
    const id = (): string => this.draft.id.peek();
    if ('ui' in patch) this.shell.setUi(this.o.ui);
    if ('presentation' in patch && patch.presentation !== prev.presentation) this.layout();
    if ('storage' in patch && patch.storage) {
      this.shell.setStorage(patch.storage);
      this.readPrefs();
    }
    if (('store' in patch && patch.store && patch.store !== prev.store) || ('source' in patch && patch.source !== prev.source)) {
      if (patch.store) this.lib.store = patch.store;
      this.ready = this.lib.load(this.o.theme ?? id());
      return this.ready.then(id);
    }
    if ('styleStore' in patch && patch.styleStore !== prev.styleStore) {
      this.styleLib.store = patch.styleStore;
      void this.styleLib.load(this.o.style ?? this.styleDraft.id.peek());
    }
    if ('style' in patch && patch.style && this.styleLib.files.peek().has(patch.style)) void this.styleLib.select(patch.style, false);
    let done: Promise<unknown> = Promise.resolve();
    if ('theme' in patch && patch.theme) {
      // before the list is in, the theme waits for it
      if (!this.lib.loaded) {
        this.lib.queue(patch.theme);
        done = this.ready;
      } else if (patch.theme !== id()) done = this.lib.select(patch.theme, false);
    }
    if ('canEdit' in patch || 'canDelete' in patch || 'canPublish' in patch) this.rev.update((n) => n + 1);
    if ('samples' in patch) this.view.update((n) => n + 1);
    return done.then(id);
  }

  /** Validates and saves the draft. Resolves false when nothing was saved. */
  save(): Promise<boolean> {
    return this.lib.save();
  }

  /** Undoes the last change of the part shown (Colours or Style). */
  undo(): void {
    this.env.draft.undo();
  }

  redo(): void {
    this.env.draft.redo();
  }

  /** Switches to another theme (asks about unsaved changes). */
  select(id: string, opts: { force?: boolean } = {}): Promise<boolean> {
    return this.lib.select(id, opts.force ?? false);
  }

  /** Drops the unsaved changes. */
  discard(): void {
    this.draft.discard();
  }

  /** Imports a theme file's text: validated first; an invalid file is reported and nothing is saved. */
  importText(text: string): Promise<boolean> {
    return this.lib.importText(text);
  }

  open(): void {
    this.frame.hidden = false;
    queueMicrotask(() => this.dlg.focus());
  }

  /** Dialog presentation: closes after asking about unsaved changes. Resolves false when the user stays. */
  async close(): Promise<boolean> {
    if (this.presentation() !== 'dialog') return true;
    if (!(await this.lib.confirmLeave()) || !(await this.styleLib.confirmLeave()) || this.destroyed) return false;
    this.frame.hidden = true;
    emit(this.host, 'mmdx-theme-close', { id: this.draft.id.peek() });
    return true;
  }

  /** Releases everything: open dialogs are cancelled, timers and listeners stopped, the DOM removed. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    clearTimeout(this.viewT);
    this.lib.destroy();
    this.styleLib.destroy();
    this.styleList.destroy();
    this.styleDraft.dispose();
    this.dialogs.destroy();
    this.ac.abort();
    this.owner.dispose();
    this.mainRounds.dispose();
    this.listView.destroy();
    this.preview.destroy();
    this.toolbar.destroy();
    this.pops.close();
    this.toaster.destroy();
    this.shell.destroy();
    this.draft.dispose();
    this.frame.remove();
  }

  // ---- setup ------------------------------------------------------------------------------------------------------

  private presentation(): 'inline' | 'dialog' {
    return this.o.presentation === 'dialog' ? 'dialog' : 'inline';
  }

  private canEdit(): boolean {
    return this.o.canEdit !== false;
  }

  /** Inline: a region filling the host. Dialog: a modal over the page (a closed one stays closed). */
  private layout(): void {
    const dialog = this.presentation() === 'dialog';
    this.dlg.classList.toggle('inline', !dialog);
    this.dlg.setAttribute('role', dialog ? 'dialog' : 'region');
    if (dialog) this.dlg.setAttribute('aria-modal', 'true');
    else this.dlg.removeAttribute('aria-modal');
    this.closeBtn.hidden = !dialog;
    this.head.hidden = !dialog;
    if (dialog) {
      this.dlg.removeAttribute('aria-label');
      this.dlg.setAttribute('aria-labelledby', this.head.querySelector('b')!.id);
    } else {
      this.dlg.removeAttribute('aria-labelledby');
      this.dlg.setAttribute('aria-label', this.i18n.t('te.title'));
    }
    this.frame.className = dialog ? 'te-overlay' : 'te-inline';
    this.frame.style.height = dialog ? '' : '100%';
    this.frame.append(this.dlg);
    // shown when first laid out and when embedded; a dialog the user closed stays closed
    this.frame.hidden = dialog && this.laidOut ? this.frame.hidden : false;
    this.laidOut = true;
  }

  private readPrefs(): void {
    const s = this.storage.get<unknown>('teSamples');
    const samples: Record<string, string> = {};
    if (isObj(s)) for (const [k, v] of Object.entries(s)) if (typeof v === 'string') samples[k] = v;
    this.samples.set(samples);
    const z = Number(this.storage.get<unknown>('teZoom'));
    this.zoom.set(Number.isFinite(z) && z > 0 ? Math.min(1.5, Math.max(0.5, z)) : 1);
  }

  /** The effects that keep the views in step with the draft and the library. */
  private wire(): void {
    const fx = (f: () => void): void => this.owner.effect(f);
    // each part's draft drives the views while its part is shown
    for (const [d, part] of [[this.draft, 'colours'], [this.styleDraft, 'style']] as const) {
      const shown = (): boolean => this.part.peek() === part;
      // the main column: a theme / style opened, undo / redo / discard, or the options it shows changed
      fx(() => {
        d.epoch();
        this.rev();
        untracked(() => shown() && this.renderMain());
      });
      // unsaved changes are marked: elements carry data-dirty="path|path…" (paths into the file)
      fx(() => {
        d.changed();
        untracked(() => shown() && this.marks(this.dlg));
      });
      fx(() => {
        d.errors();
        untracked(() => shown() && renderErrors(this.env));
      });
      // edits: tiles and the preview follow after a short pause, so dragging a slider is not interrupted
      fx(() => {
        d.version();
        untracked(() => {
          if (!shown()) return;
          clearTimeout(this.viewT);
          this.viewT = setTimeout(() => this.refreshView(), 120);
        });
      });
    }
    // the list of the part shown
    fx(() => {
      this.lib.files();
      this.styleLib.files();
      this.draft.id();
      this.draft.dirty();
      this.styleDraft.id();
      this.styleDraft.dirty();
      this.rev();
      untracked(() => this.renderList());
    });
    // the style is previewed with another theme: its tiles and the preview redraw
    fx(() => {
      this.previewTheme();
      untracked(() => this.part.peek() === 'style' && this.view.update((n) => n + 1));
    });
    let dirty = false;
    fx(() => {
      const d = this.draft.dirty();
      if (d === dirty) return;
      dirty = d;
      emit(this.host, 'mmdx-theme-dirty', { id: this.draft.id.peek(), dirty: d });
    });
  }

  private wireKeys(): void {
    const t = this.i18n.t;
    this.keys.add(
      { id: 'save', keys: ['mod+s'], label: t('te.saveBtn'), group: 'theme', inText: true, run: () => void (this.part.peek() === 'style' ? this.styleLib.save() : this.save()) },
      { id: 'undo', keys: ['mod+z'], label: t('te.undo', { keys: formatKeys('mod+z') }), group: 'theme', run: () => this.undo() },
      { id: 'redo', keys: ['mod+shift+z', 'mod+y'], label: t('te.redo', { keys: formatKeys('mod+shift+z') }), group: 'theme', run: () => this.redo() },
      // Esc: colour picker / menu → style toolbar popover → selected tile → the dialog
      {
        id: 'esc', keys: ['escape'], label: 'Esc', group: 'theme', inText: true, run: () => {
          if (this.pops.isOpen) this.pops.close(true);
          else if (this.toolbar.isOpen()) this.toolbar.close(true);
          else if (this.sel.peek()) this.selectTile(null);
          else if (this.presentation() === 'dialog') void this.close();
          else return false;
          return true;
        },
      },
    );
    // keys typed in the editor never reach the page behind it
    this.dlg.addEventListener('keydown', (ev) => {
      if (this.shadow.querySelector('.mmdx-dialog-back')) return;
      this.keys.handle(ev, true);
    }, { signal: this.ac.signal });
  }

  // ---- views ------------------------------------------------------------------------------------------------------

  /** The main column, rebuilt from the open part's draft (its cards keep their open state). */
  private renderMain(): void {
    const t = this.i18n.t;
    const env = this.env;
    const style = this.part.peek() === 'style';
    const draft = env.draft;
    this.mainScope = this.mainRounds.renew();
    // built from the draft as it is: nothing is left to catch up with
    clearTimeout(this.viewT);
    draft.takeTouched();
    this.selectTile(null);
    this.main.replaceChildren();
    // Colours (the theme) | Style (how items look, design 006)
    const tabs = createTabs<'colours' | 'style'>({
      label: t('te.parts'), class: 'te-parts', value: this.part,
      tabs: [{ value: 'colours', label: t('te.part.colours'), title: t('te.part.coloursTitle') }, { value: 'style', label: t('te.part.style'), title: t('te.part.styleTitle') }],
      onChange: (v) => void this.showPart(v),
    });
    this.mainScope.add(() => tabs.destroy());
    this.main.append(tabs.el);
    if (!draft.current()) {
      this.main.append(h('div', { class: 'te-loading' }, t('te.loading')));
      return;
    }
    const editable = env.canEdit();
    this.dlg.classList.toggle('te-ro', !editable);
    this.roTag.hidden = editable;
    this.main.style.setProperty('--tz', String(this.zoom.peek()));
    const save = (): void => void (style ? this.styleLib.save() : this.save());
    this.main.append(header(env, this.roTag, { save, undo: () => this.undo(), redo: () => this.redo(), zoomed: () => this.zoomed() }), h('div', { class: 'te-errors', role: 'alert', hidden: true }));
    if (style) stylePart(env, this.main, { type: this.styleType, previewTheme: this.previewTheme }, () => this.renderMain());
    else {
      const base = this.draft.isBase();
      this.main.append(
        card(env, { key: 'palette', title: t('te.palette'), fill: (box) => paletteCard(env, box), hint: base ? t('te.paletteHintBase') : t('te.paletteHintTheme'), dirty: ['palette'] }),
        card(env, { key: 'page', title: t('te.page'), fill: (box) => pageCard(env, box), dirty: ['appearance', 'counterpart'] }),
      );
    }
    this.decorate(this.main);
  }

  /** Switches between the Colours and the Style part (the open part's unsaved changes stay in its draft). */
  private showPart(part: 'colours' | 'style'): void {
    if (part === this.part.peek()) return;
    this.toolbar.close(true);
    this.part.set(part);
    // the style is previewed with the theme open in Colours
    if (part === 'style') this.previewTheme.set(this.draft.id.peek());
    this.renderMain();
    this.renderList();
    this.view.update((n) => n + 1);
  }

  private renderList(): void {
    if (this.part.peek() === 'style') this.styleList.render();
    else this.listView.render();
  }

  /** Unsaved-change marks, field errors and the read-only state of `root`'s elements. */
  private decorate(root: Element): void {
    this.marks(root);
    renderErrors(this.env, root);
    disableIfReadOnly(this.env, root);
  }

  private marks(root: Element): void {
    const els = [...root.querySelectorAll<HTMLElement>('[data-dirty]')];
    if (root instanceof HTMLElement && root.dataset['dirty'] !== undefined) els.push(root);
    for (const e of els) e.classList.toggle('dirty', (e.dataset['dirty'] ?? '').split('|').some((p) => !!p && this.env.draft.isChanged(p)));
  }

  /** The draft's changes since the last time: the tiles they affect, the preview and the selected tile's toolbar. */
  private refreshView(): void {
    clearTimeout(this.viewT);
    const paths = this.env.draft.takeTouched();
    if (![...paths].some((p) => !UNDRAWN.has(p.split('.')[0]!))) return;
    for (const g of [...this.env.galleries]) g.refresh(paths);
    this.view.update((n) => n + 1);
    const s = this.sel.peek();
    if (!s) return;
    // while one of the toolbar's popovers is open (a slider is being dragged) only move the toolbar: rebuilding it
    // would replace the control in the user's hand
    if (this.toolbar.isOpen()) this.toolbar.place();
    else this.toolbar.refresh();
    // the properties follow, unless they are being edited
    if (!s.props.contains(this.shadow.activeElement)) renderProps(this.env);
  }

  private flush(): void {
    this.env.draft.endGroup();
    this.refreshView();
  }

  /** The tile zoom changed: kept in the UI storage; every tile is redrawn. */
  private zoomed(): void {
    this.storage.set('teZoom', this.zoom.peek());
    this.main.style.setProperty('--tz', String(this.zoom.peek()));
    for (const g of [...this.env.galleries]) g.refresh(null);
  }

  private selectTile(s: TileSel | null): void {
    this.sel.set(s);
    this.main.querySelectorAll<HTMLElement>('.te-props').forEach((p) => {
      if (!s || p !== s.props) p.replaceChildren();
    });
    if (s) {
      this.previewType.set(s.type);
      renderProps(this.env);
    }
    this.toolbar.refresh();
  }

  private async importFile(): Promise<void> {
    const f = this.fileInput.files?.[0];
    this.fileInput.value = '';
    if (f) await (this.part.peek() === 'style' ? this.styleLib.importText(await f.text()) : this.lib.importText(await f.text()));
  }

  private async showErrors(title: string, lines: readonly string[]): Promise<void> {
    const t = this.i18n.t;
    const body = h('div', null, h('p', null, t('te.importErrors')), h('ul', { class: 'te-import-errors' }, ...lines.slice(0, 30).map((l) => h('li', null, l))));
    await this.dialogs.choose({ title, body, cancel: null, buttons: [{ label: 'OK', value: null, primary: true }] });
  }
}
