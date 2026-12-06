// The frame both editors share: the component shell (shadow root, i18n, context, popovers, scheme), the dialog or
// inline frame, the header (title, unsaved status, the ⋯ menu of import / export / delete, close), the body split in
// two halves — the controls on the left, the preview on the right — the footer (a note, Reset, Save), the confirm
// dialogs, toasts, the file input for imports and the keyboard shortcuts (⌘S, ⌘Z, ⇧⌘Z, Esc). Embedded in a host's
// dialog (`embed`, internal: the studio's theme and style dialog), it has no header: the header's tools go to the host.
// An editor with pages (the style editor) has a bar across the top of the body, above both halves (`top`), and can put
// a menu button of its own before the ⋯ menu (`openMenu`).
import { ComponentShell } from '../view/component-shell.js';
import type { CoreContext } from '../core/context.js';
import type { StorageAdapter } from '../ports.js';
import { registerMessages, type I18n } from '../i18n.js';
import { placeFixed } from '../ui/blocks/color-picker.js';
import { createMenu, MENU_CSS, type MenuEntry } from '../ui/blocks/menu.js';
import { TABS_CSS } from '../ui/blocks/tabs.js';
import { DIALOG_CSS, Dialogs } from '../ui/kit/dialog.js';
import { h, icon } from '../ui/kit/h.js';
import { I_more } from '../ui/kit/icons.js';
import { formatKeys } from '../ui/kit/keys.js';
import { PopoverManager, Toaster } from '../ui/kit/popover.js';
import { ALIASES, adoptStyles, BASE, TOKENS } from '../ui/kit/base.js';
import { ShortcutRegistry } from '../view/keymap.js';
import { THEME_EDITOR_MESSAGES } from './messages.js';
import { THEME_EDITOR_CSS } from './styles.js';

/** Embedded in a host's dialog (internal): the host's header shows the tabs and closes; the frame is the body and the footer. */
export interface ShellEmbed {
  /** Where the header's tools go (the read-only tag, the unsaved status, the ⋯ menu): an element of the host's header. */
  tools: HTMLElement;
}

export interface ShellOptions {
  product: 'theme-editor' | 'style-editor';
  storage?: StorageAdapter | undefined;
  ctx?: Partial<CoreContext> | undefined;
  ui?: 'light' | 'dark' | 'auto' | undefined;
  /** The title key (`te.themeTitle`). */
  title: string;
  /** Embedded in a host's dialog (internal). */
  embed?: ShellEmbed | undefined;
  /** A bar across the top of the body, above both halves (the style editor's pages). */
  top?: boolean;
  /** What the editor does on the shortcuts and the buttons. */
  actions: {
    save(): void;
    reset(): void;
    undo(): void;
    redo(): void;
    /** The dialog asks to close (Esc, ×, a click outside). */
    close(): void;
    /** The ⋯ menu's entries, built when it opens. */
    menu(): MenuEntry[];
    /** A file picked for import. */
    importText(text: string): void;
  };
}

export class EditorShell {
  readonly shell: ComponentShell;
  readonly i18n: I18n;
  readonly t: I18n['t'];
  readonly ctx: CoreContext;
  readonly shadow: ShadowRoot;
  readonly dialogs: Dialogs;
  readonly pops: PopoverManager;
  readonly toaster: Toaster;
  readonly frame: HTMLElement;
  readonly dlg: HTMLElement;
  /** The left half. */
  readonly controls: HTMLElement;
  /** The right half (the preview pane goes in). */
  readonly side: HTMLElement;
  /** The bar above both halves (`top`; not in the page otherwise). */
  readonly top: HTMLElement;
  /** The footer's note (contrast badge, a hint). */
  readonly note: HTMLElement;
  readonly status: HTMLElement;
  readonly roTag: HTMLElement;
  readonly saveBtn: HTMLButtonElement;
  readonly resetBtn: HTMLButtonElement;
  readonly menuBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly fileInput: HTMLInputElement;
  private readonly keys = new ShortcutRegistry();
  private readonly ac = new AbortController();
  private presentation: 'inline' | 'dialog' = 'inline';
  private laidOut = false;

  constructor(host: HTMLElement, private readonly o: ShellOptions) {
    registerMessages(THEME_EDITOR_MESSAGES);
    const shell = (this.shell = new ComponentShell(host, { product: o.product, storage: o.storage, ctx: o.ctx, ui: o.ui }));
    this.i18n = shell.i18n;
    this.t = shell.i18n.t;
    this.ctx = shell.ctx;
    this.shadow = shell.shadow;
    adoptStyles(this.shadow, [TOKENS, ALIASES, BASE, DIALOG_CSS, TABS_CSS, MENU_CSS, THEME_EDITOR_CSS]);
    const t = this.t;
    const a = o.actions;
    const sig = { signal: this.ac.signal };
    const titleId = `ed-title-${this.ctx.idPrefix}`;
    this.roTag = h('span', { class: 'ed-ro', hidden: true }, t('te.readOnly'));
    this.status = h('span', { class: 'ed-status', role: 'status' });
    this.menuBtn = h('button', { type: 'button', class: 'ed-menu', title: t('te.more'), 'aria-label': t('te.more'), 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon(I_more, 16));
    this.closeBtn = h('button', { type: 'button', class: 'ed-close', title: t('te.close'), 'aria-label': t('te.close') }, '×');
    // embedded: the tools go to the host's header, which has the title (its tabs) and the close button
    if (o.embed) o.embed.tools.append(this.roTag, this.status, this.menuBtn);
    const head = o.embed ? null : h('header', { class: 'ed-head' }, h('b', { id: titleId, class: 'ed-title' }, t(o.title)), this.roTag, h('span', { class: 'ed-sp' }), this.status, this.menuBtn, this.closeBtn);
    this.controls = h('section', { class: 'ed-controls' });
    this.side = h('div', { class: 'ed-side' });
    this.top = h('div', { class: 'ed-top' });
    this.note = h('span', { class: 'ed-note' });
    this.resetBtn = h('button', { type: 'button', class: 'ed-reset', title: t('te.resetTitle') }, t('te.reset'));
    this.saveBtn = h('button', { type: 'button', class: 'ed-save primary', title: t('te.saveTitle', { keys: formatKeys('mod+s') }) }, t('te.saveBtn'));
    const foot = h('footer', { class: 'ed-foot' }, this.note, h('span', { class: 'ed-sp' }), this.resetBtn, this.saveBtn);
    this.fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'ed-file', tabindex: '-1', 'aria-hidden': 'true' });
    this.dlg = h('div', { class: 'ed-dialog', role: 'region', 'aria-labelledby': head && titleId, tabindex: '-1', part: 'panel' },
      head, o.top ? this.top : null, h('div', { class: 'ed-body' }, this.controls, this.side), foot, this.fileInput);
    this.frame = h('div', { class: 'ed-overlay' });
    this.shadow.append(this.frame);
    this.dialogs = new Dialogs(this.shadow, t);
    this.pops = shell.popovers;
    this.toaster = new Toaster(this.shadow);

    this.saveBtn.addEventListener('click', () => a.save(), sig);
    this.resetBtn.addEventListener('click', () => a.reset(), sig);
    this.closeBtn.addEventListener('click', () => a.close(), sig);
    this.menuBtn.addEventListener('click', () => this.openMenu(), sig);
    this.fileInput.addEventListener('change', () => {
      const f = this.fileInput.files?.[0];
      this.fileInput.value = '';
      if (f) void f.text().then((text) => a.importText(text));
    }, sig);
    this.frame.addEventListener('pointerdown', (ev) => {
      if (ev.target === this.frame && this.presentation === 'dialog') a.close();
    }, sig);
    this.keys.add(
      { id: 'save', keys: ['mod+s'], label: t('te.saveBtn'), group: 'theme', inText: true, run: () => a.save() },
      { id: 'undo', keys: ['mod+z'], label: t('te.undo', { keys: formatKeys('mod+z') }), group: 'theme', run: () => a.undo() },
      { id: 'redo', keys: ['mod+shift+z', 'mod+y'], label: t('te.redo', { keys: formatKeys('mod+shift+z') }), group: 'theme', run: () => a.redo() },
      {
        id: 'esc', keys: ['escape'], label: 'Esc', group: 'theme', inText: true, run: () => {
          if (this.pops.isOpen) this.pops.close(true);
          else if (this.presentation === 'dialog') a.close();
          else return false;
          return true;
        },
      },
    );
    // keys typed in the editor never reach the page behind it
    this.dlg.addEventListener('keydown', (ev) => {
      if (this.shadow.querySelector('.mmdx-dialog-back')) return;
      this.keys.handle(ev, true);
    }, sig);
    shell.owner.effect(() => void host.setAttribute('data-ui', shell.scheme()));
  }

  /** Opens the file picker (Import…). */
  pickFile(): void {
    this.fileInput.click();
  }

  /** Inline: a region filling the host. Dialog: a modal over the page (a closed one stays closed). */
  layout(presentation: 'inline' | 'dialog'): void {
    // embedded: inline in the host's tab panel, which names it
    if (this.o.embed) presentation = 'inline';
    this.presentation = presentation;
    const dialog = presentation === 'dialog';
    this.dlg.classList.toggle('inline', !dialog);
    this.dlg.classList.toggle('embedded', !!this.o.embed);
    if (this.o.embed) this.dlg.removeAttribute('role');
    else this.dlg.setAttribute('role', dialog ? 'dialog' : 'region');
    if (dialog) this.dlg.setAttribute('aria-modal', 'true');
    else this.dlg.removeAttribute('aria-modal');
    this.closeBtn.hidden = !dialog;
    this.frame.className = dialog ? 'ed-overlay' : 'ed-inline';
    this.frame.append(this.dlg);
    this.frame.hidden = dialog && this.laidOut ? this.frame.hidden : false;
    this.laidOut = true;
  }

  isDialog(): boolean {
    return this.presentation === 'dialog';
  }

  open(): void {
    this.frame.hidden = false;
    queueMicrotask(() => this.dlg.focus());
  }

  hide(): void {
    this.frame.hidden = true;
  }

  /** A failed import: the reasons, in a dialog. */
  async showErrors(title: string, lines: readonly string[]): Promise<void> {
    const t = this.t;
    const body = h('div', null, h('p', null, t('te.importErrors')), h('ul', { class: 'ed-errors' }, ...lines.slice(0, 30).map((l) => h('li', null, l))));
    await this.dialogs.choose({ title, body, cancel: null, buttons: [{ label: 'OK', value: null, primary: true }] });
  }

  destroy(): void {
    this.dialogs.destroy();
    this.ac.abort();
    this.pops.close();
    this.toaster.destroy();
    this.shell.destroy();
    this.frame.remove();
    if (this.o.embed) for (const e of [this.roTag, this.status, this.menuBtn]) e.remove();
  }

  /** A menu under a header button (the ⋯ menu, the style editor's Use style); a second click closes it. */
  openMenu(btn: HTMLElement = this.menuBtn, entries: () => MenuEntry[] = () => this.o.actions.menu(), label = this.t('te.more')): void {
    if (this.pops.isOpenFor(btn)) return this.pops.close();
    const list = entries();
    if (!list.length) return;
    const menu = createMenu({ label, entries: list, class: 'ed-menu-list', onPick: () => this.pops.close(true) });
    // fixed beside the button: the header sits in an inline frame or a dialog overlay alike
    menu.el.style.position = 'fixed';
    this.pops.open(menu.el, btn, { onClose: () => menu.destroy() });
    // under the button, its right edge at the button's
    const r = btn.getBoundingClientRect();
    placeFixed(menu.el, new DOMRect(r.right - (menu.el.offsetWidth || 210), r.top, r.width, r.height));
  }
}
