// The theme and style dialog (the studio's): the theme editor and the style editor in one dialog, under two tabs in
// its header — Theme and Style. Both editors stay mounted, so switching tabs keeps each one's draft and undo history;
// the header shows the active editor's tools (read only, unsaved status, ⋯ menu) and its footer is the active tab's.
// ⌘S saves the active tab; closing with unsaved changes in either asks once, listing them. Internal: the studio is the
// one user (the editors are embedded through the shell's `embed`).
import { ComponentShell } from '../view/component-shell.js';
import { registerMessages } from '../i18n.js';
import { signal } from '../reactive/signal.js';
import { createTabs, TABS_CSS } from '../ui/blocks/tabs.js';
import { MENU_CSS } from '../ui/blocks/menu.js';
import { DIALOG_CSS, Dialogs } from '../ui/kit/dialog.js';
import { h } from '../ui/kit/h.js';
import { formatKeys } from '../ui/kit/keys.js';
import { ALIASES, adoptStyles, BASE, TOKENS } from '../ui/kit/base.js';
import { ShortcutRegistry } from '../view/keymap.js';
import { ThemeEditor } from './editor.js';
import { THEME_EDITOR_MESSAGES } from './messages.js';
import { StyleEditor } from './style-editor.js';
import { THEME_EDITOR_CSS } from './styles.js';
import type { StyleEditorOptions, ThemeEditorOptions } from './types.js';

export type LookTab = 'theme' | 'style';

export interface LookDialogOptions {
  /** The tab shown first (default Theme). */
  tab?: LookTab;
  ui?: 'light' | 'dark' | 'auto';
  /** The theme editor's options (its presentation is the dialog's). */
  theme?: ThemeEditorOptions;
  /** The style editor's options. */
  style?: StyleEditorOptions;
  /** The dialog closed: the unsaved changes were saved or let go. */
  onClose?: () => void;
}

const LOOK_CSS = /* css */ `
:host { display: contents; }
.lk-head { padding-left: 10px; }
.lk-tabs { gap: 4px; }
.lk-tabs [role=tab] { border: 0; background: none; padding: 5px 12px; border-radius: 7px; font-size: 15px; font-weight: 600; color: var(--muted); }
.lk-tabs [role=tab]:hover { color: var(--ink); background: var(--surface-2); }
.lk-tabs [role=tab][aria-selected=true] { color: var(--accent); background: var(--accent-2); }
.lk-tabs [role=tab].dirty::after { content: ' \\2022'; color: var(--warn-ink); }
.lk-tools { display: flex; align-items: center; gap: 10px; }
.lk-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.lk-tools[hidden], .lk-panel[hidden] { display: none; }
.lk-ed { flex: 1; min-height: 0; height: auto; }
.lk-list { margin: 6px 0 0; padding-left: 18px; }
`;

interface Pane {
  editor: ThemeEditor | StyleEditor;
  panel: HTMLElement;
  tools: HTMLElement;
  /** The draft's name (the unsaved-changes list). */
  name(): string;
}

export class LookDialog {
  readonly theme: ThemeEditor;
  readonly style: StyleEditor;
  /** Resolves when both editors are loaded. */
  readonly ready: Promise<void>;
  private readonly shell: ComponentShell;
  private readonly shadow: ShadowRoot;
  private readonly dialogs: Dialogs;
  private readonly tab = signal<LookTab>('theme');
  private readonly tabs: ReturnType<typeof createTabs<LookTab>>;
  private readonly panes: Record<LookTab, Pane>;
  private readonly head: HTMLElement;
  private readonly dlg: HTMLElement;
  private readonly frame: HTMLElement;
  private readonly keys = new ShortcutRegistry();
  private readonly ac = new AbortController();
  private closing = false;
  private destroyed = false;

  constructor(host: HTMLElement, private readonly o: LookDialogOptions = {}) {
    registerMessages(THEME_EDITOR_MESSAGES);
    const shell = (this.shell = new ComponentShell(host, { product: 'theme-editor', ui: o.ui }));
    this.shadow = shell.shadow;
    adoptStyles(this.shadow, [TOKENS, ALIASES, BASE, DIALOG_CSS, TABS_CSS, MENU_CSS, THEME_EDITOR_CSS, LOOK_CSS]);
    const t = shell.i18n.t;
    const sig = { signal: this.ac.signal };
    const id = (k: string): string => `lk-${k}-${shell.ctx.idPrefix}`;
    this.tab.set(o.tab ?? 'theme');
    this.tabs = createTabs<LookTab>({
      label: t('te.lookTitle'), class: 'lk-tabs', value: this.tab, onChange: (v) => this.select(v),
      tabs: (['theme', 'style'] as const).map((v) => ({ value: v, label: t(v === 'theme' ? 'te.themeTitle' : 'te.styleTitle'), title: t(v === 'theme' ? 'te.themeTab' : 'te.styleTab'), id: id(`tab-${v}`), controls: id(`panel-${v}`) })),
    });
    const pane = (v: LookTab): { mount: HTMLElement; panel: HTMLElement; tools: HTMLElement } => {
      const mount = h('div', { class: 'lk-ed' });
      return { mount, tools: h('span', { class: 'lk-tools' }), panel: h('div', { class: 'lk-panel', role: 'tabpanel', id: id(`panel-${v}`), 'aria-labelledby': id(`tab-${v}`) }, mount) };
    };
    const tp = pane('theme'), sp = pane('style');
    const closeBtn = h('button', { type: 'button', class: 'ed-close', title: t('te.close'), 'aria-label': t('te.close') }, '×');
    this.head = h('header', { class: 'ed-head lk-head' }, this.tabs.el, h('span', { class: 'ed-sp' }), tp.tools, sp.tools, closeBtn);
    this.dlg = h('div', { class: 'ed-dialog lk', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('te.lookTitle'), tabindex: '-1', part: 'panel' }, this.head, tp.panel, sp.panel);
    this.frame = h('div', { class: 'ed-overlay' }, this.dlg);
    this.shadow.append(this.frame);
    this.dialogs = new Dialogs(this.shadow, t);

    // the editors, embedded: no header of their own, their tools in this header
    const ui = o.ui ? { ui: o.ui } : {};
    this.theme = new ThemeEditor(tp.mount, { ...o.theme, ...ui, presentation: 'inline' }, { tools: tp.tools });
    this.style = new StyleEditor(sp.mount, { ...o.style, ...ui, presentation: 'inline' }, { tools: sp.tools });
    this.panes = {
      theme: { editor: this.theme, panel: tp.panel, tools: tp.tools, name: () => this.theme.draftTheme?.name ?? this.theme.themeId },
      style: { editor: this.style, panel: sp.panel, tools: sp.tools, name: () => this.style.draftStyle?.name ?? this.style.styleId },
    };
    this.ready = Promise.all([this.theme.ready, this.style.ready]).then(() => undefined);

    // a tab with unsaved changes is marked
    const mark = (v: LookTab) => (ev: Event): void => {
      this.tabs.el.querySelector(`[data-tab="${v}"]`)?.classList.toggle('dirty', (ev as CustomEvent<{ dirty: boolean }>).detail.dirty);
    };
    tp.mount.addEventListener('mmdx-theme-dirty', mark('theme'), sig);
    sp.mount.addEventListener('mmdx-style-dirty', mark('style'), sig);
    closeBtn.addEventListener('click', () => void this.close(), sig);
    this.frame.addEventListener('pointerdown', (ev) => {
      if (ev.target === this.frame) void this.close();
    }, sig);
    // the editors handle their own keys; what reaches the dialog is from its header, or Esc nothing took
    const inHead = (ev?: Event): boolean => !!ev && ev.composedPath().includes(this.head);
    const run = (f: (p: Pane) => void) => (ev?: Event): boolean | void => {
      if (!inHead(ev)) return false;
      f(this.active);
    };
    this.keys.add(
      { id: 'save', keys: ['mod+s'], label: t('te.saveBtn'), group: 'theme', inText: true, run: run((p) => void p.editor.save()) },
      { id: 'undo', keys: ['mod+z'], label: t('te.undo', { keys: formatKeys('mod+z') }), group: 'theme', run: run((p) => p.editor.undo()) },
      { id: 'redo', keys: ['mod+shift+z', 'mod+y'], label: t('te.redo', { keys: formatKeys('mod+shift+z') }), group: 'theme', run: run((p) => p.editor.redo()) },
      { id: 'esc', keys: ['escape'], label: 'Esc', group: 'theme', inText: true, run: () => void this.close() },
    );
    this.dlg.addEventListener('keydown', (ev) => {
      if (this.shadow.querySelector('.mmdx-dialog-back')) return;
      this.keys.handle(ev, true);
    }, sig);
    shell.owner.effect(() => {
      const v = this.tab();
      for (const k of ['theme', 'style'] as const) {
        this.panes[k].panel.hidden = k !== v;
        this.panes[k].tools.hidden = k !== v;
      }
    });
    shell.owner.effect(() => void host.setAttribute('data-ui', shell.scheme()));
    queueMicrotask(() => this.focusTab());
  }

  /** The tab shown. */
  get current(): LookTab {
    return this.tab.peek();
  }

  /** Shows a tab (the other editor keeps its draft). */
  select(tab: LookTab, focus = false): void {
    this.tab.set(tab);
    if (focus) this.focusTab();
  }

  /** True while either editor has unsaved changes. */
  get dirty(): boolean {
    return this.theme.dirty || this.style.dirty;
  }

  /** Closes after asking once about the unsaved changes of both editors. Resolves false when the user stays. */
  async close(): Promise<boolean> {
    if (this.destroyed) return true;
    if (this.closing) return false;
    this.closing = true;
    try {
      if (!(await this.confirmClose()) || this.destroyed) return false;
    } finally {
      this.closing = false;
    }
    this.o.onClose?.();
    return true;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.ac.abort();
    this.dialogs.destroy();
    this.theme.destroy();
    this.style.destroy();
    this.tabs.destroy();
    this.shell.destroy();
    this.frame.remove();
  }

  private get active(): Pane {
    return this.panes[this.tab.peek()];
  }

  private focusTab(): void {
    if (!this.destroyed) this.tabs.el.querySelector<HTMLElement>(`[data-tab="${this.tab.peek()}"]`)?.focus();
  }

  /** Nothing unsaved, or the user saves (each editor that has changes) or lets them go. */
  private async confirmClose(): Promise<boolean> {
    const t = this.shell.i18n.t;
    const dirty = (['theme', 'style'] as const).filter((k) => this.panes[k].editor.dirty);
    if (!dirty.length) return true;
    const list = h('ul', { class: 'lk-list' }, ...dirty.map((k) => h('li', null, t(k === 'theme' ? 'te.unsavedTheme' : 'te.unsavedStyle', { name: this.panes[k].name() }))));
    const r = await this.dialogs.choose<'save' | 'discard' | 'cancel'>({
      title: t('te.unsavedTitle'), body: h('div', null, h('p', null, t('te.unsavedList')), list), cancel: 'cancel',
      buttons: [{ label: t('te.cancel'), value: 'cancel' }, { label: t('te.dontSave'), value: 'discard', danger: true }, { label: t('te.save'), value: 'save', primary: true }],
    });
    if (r === 'cancel' || this.destroyed) return false;
    if (r === 'discard') return true;
    for (const k of dirty) {
      // a save that fails (invalid, cancelled, a conflict the user stays on) keeps the dialog open on its tab
      if (!(await this.panes[k].editor.save())) {
        if (!this.destroyed) this.select(k, true);
        return false;
      }
    }
    return true;
  }
}
