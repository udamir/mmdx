// The style library of the theme editor's Style part (design 006, no DOM): the built-in styles (read only) and the
// host's style store, and what is done with them — open (asking about unsaved changes), duplicate, save (validated,
// conflict-checked), revert, import and export. A saved style is registered in the editor's registry and in the
// components' shared one, so open diagrams that name it redraw. Without a store, styles can be looked at, not edited.
import type { StyleStore } from '../ports.js';
import { BASE_STYLE_ID, BUILTIN_STYLES, validateStyle } from '../core/theme/style.js';
import type { ThemeRegistry } from '../core/theme/registry.js';
import { STYLE_SCHEMA_VERSION, type StyleFile } from '../core/theme/types.js';
import { signal, type ReadSignal } from '../reactive/signal.js';
import type { Draft } from './draft.js';
import type { LibraryPorts } from './library.js';
import { clone, slug, type Obj } from './util.js';

/** A style of the library: the file, whether it is built in, and its store version. */
export interface StyleEntry {
  file: StyleFile;
  builtin: boolean;
  version?: string;
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const BUILTIN = new Set(BUILTIN_STYLES.map((s) => s.id));

export class StyleLibrary {
  /** The styles: the built-in ones first, then the store's. */
  readonly files = signal<ReadonlyMap<string, StyleEntry>>(new Map(BUILTIN_STYLES.map((s) => [s.id, { file: s, builtin: true }])));
  private destroyed = false;
  private unsub: (() => void) | undefined;

  constructor(public store: StyleStore | undefined, private readonly draft: Draft, private readonly reg: ReadSignal<ThemeRegistry>, private readonly ports: Omit<LibraryPorts, 'emit'>) {}

  /** The open style can be changed: a store saves it and it is not built in. */
  canEdit(): boolean {
    return !!this.store && this.ports.options().canEdit !== false && !BUILTIN.has(this.draft.id.peek());
  }

  /** A style can be added (duplicated, imported): there is a store. */
  canAdd(): boolean {
    return !!this.store && this.ports.options().canEdit !== false;
  }

  /** Loads the store's styles and opens `want`, the open style or the base style. */
  async load(want?: string): Promise<void> {
    this.unsub?.();
    this.unsub = this.store?.subscribe?.(() => void this.refresh());
    await this.refresh();
    if (this.destroyed) return;
    const files = this.files.peek();
    const open = this.draft.current() ? this.draft.id.peek() : undefined;
    await this.select(want && files.has(want) ? want : open && files.has(open) ? open : BASE_STYLE_ID, true);
  }

  private async refresh(): Promise<void> {
    const out = new Map<string, StyleEntry>(BUILTIN_STYLES.map((s) => [s.id, { file: s, builtin: true }]));
    const store = this.store;
    if (store) {
      const infos = await store.list().catch(() => []);
      await Promise.all(infos.map(async (i) => {
        const f = await store.get(i.id).catch(() => null);
        if (!f || BUILTIN.has(f.id)) return;
        const e: StyleEntry = { file: f, builtin: false };
        const v = (i as { version?: string }).version;
        if (v !== undefined) e.version = v;
        out.set(f.id, e);
      }));
    }
    if (this.destroyed) return;
    for (const e of out.values()) if (!e.builtin) this.register(e.file);
    this.files.set(out);
  }

  /** In the editor's registry (previews) and the shared one (every component). */
  private register(file: StyleFile): void {
    this.reg.peek().registerStyle(file);
    this.ports.ctx.themes.registerStyle(file);
  }

  destroy(): void {
    this.destroyed = true;
    this.unsub?.();
  }

  /** Opens a style (asking about unsaved changes unless `force`). Resolves false when the user stays. */
  async select(id: string, force: boolean): Promise<boolean> {
    const d = this.draft;
    if (!force && d.current() && id === d.id.peek()) return true;
    if (!force && d.current() && !(await this.confirmLeave())) return false;
    if (this.destroyed) return false;
    const e = this.files.peek().get(id) ?? this.files.peek().get(BASE_STYLE_ID)!;
    d.open(e.file.id, e.file as unknown as Obj);
    return true;
  }

  /** Leaving a style with unsaved changes: save, discard or stay. */
  async confirmLeave(): Promise<boolean> {
    const d = this.draft, t = this.ports.t;
    d.endGroup();
    if (!d.current() || !d.dirty.peek()) return true;
    const r = await this.ports.dialogs.choose<'save' | 'discard' | 'cancel'>({
      title: t('te.unsavedTitle'),
      message: t('te.saveChanges', { name: d.name() }),
      cancel: 'cancel',
      buttons: [{ label: t('te.cancel'), value: 'cancel' }, { label: t('te.dontSave'), value: 'discard', danger: true }, ...(this.canEdit() ? [{ label: t('te.save'), value: 'save' as const, primary: true }] : [])],
    });
    if (r === 'cancel' || this.destroyed) return false;
    if (r === 'save') return this.save();
    d.discard();
    return true;
  }

  private checkValid(file: unknown): StyleFile | null {
    const { style, diagnostics } = validateStyle(file);
    const bad = diagnostics.filter((x) => x.severity !== 'info');
    this.draft.errors.set(new Map(bad.map((x) => [String(x.params?.['key'] ?? x.code), x.message])));
    if (!style || bad.length) {
      this.ports.toast(this.ports.t('te.saveErrorsTitle'), true);
      return null;
    }
    return style;
  }

  /** Validates and saves the draft through the store. Resolves false when nothing was saved. */
  async save(): Promise<boolean> {
    const d = this.draft;
    d.endGroup();
    if (!d.current() || !this.canEdit()) return false;
    if (!d.dirty.peek()) return true;
    const file = this.checkValid({ ...d.snapshot()!, schemaVersion: STYLE_SCHEMA_VERSION });
    if (!file) return false;
    const ok = await this.persist(file);
    if (ok && !this.destroyed && d.id.peek() === file.id) d.markSaved(file as unknown as Obj);
    return ok;
  }

  private async persist(file: StyleFile, force = false): Promise<boolean> {
    const { t, toast } = this.ports;
    const store = this.store;
    if (!store) return false;
    const entry = this.files.peek().get(file.id);
    let res;
    try {
      res = await store.save(clone(file), !force && entry?.version !== undefined ? { version: entry.version } : {});
    } catch (e) {
      toast(t('te.saveFailed', { msg: message(e) }), true);
      return false;
    }
    if (this.destroyed) return false;
    if ('conflict' in res) {
      const r = await this.ports.dialogs.choose<'overwrite' | 'cancel'>({
        title: t('te.conflictTitle'),
        message: t('te.conflictMsg', { name: file.name ?? file.id }),
        cancel: 'cancel',
        buttons: [{ label: t('te.cancel'), value: 'cancel' }, { label: t('te.overwrite'), value: 'overwrite', danger: true }],
      });
      return r === 'overwrite' && !this.destroyed ? this.persist(file, true) : false;
    }
    this.files.set(new Map(this.files.peek()).set(file.id, { file: clone(file), builtin: false, version: res.version }));
    this.register(file);
    toast(t('te.saved', { name: file.name ?? file.id }));
    return true;
  }

  private uniqueId(name: string): string {
    let id = slug(name), n = 2;
    while (this.files.peek().has(id)) id = `${slug(name)}-${n++}`;
    return id;
  }

  /** A new style extending the open one (Duplicate): asks for a name, saves it, opens it. */
  async create(): Promise<void> {
    const { t, dialogs } = this.ports;
    if (!this.canAdd() || !(await this.confirmLeave())) return;
    const from = this.files.peek().get(this.draft.id.peek())?.file;
    const name = await dialogs.prompt(t('te.nameTitle'), { label: t('te.nameTitle'), value: t('te.copyName', { name: from?.name ?? from?.id ?? 'Clean' }), ok: t('te.save') });
    if (!name || this.destroyed) return;
    const id = this.uniqueId(name);
    // a built-in style is extended (it keeps its updates); a style of the store is copied
    const raw: Obj = from && !BUILTIN.has(from.id) ? { ...(clone(from) as unknown as Obj), id, name } : { id, name, extends: from?.id ?? BASE_STYLE_ID };
    raw['schemaVersion'] = STYLE_SCHEMA_VERSION;
    const file = this.checkValid(raw);
    if (file && (await this.persist(file, true))) await this.select(id, true);
  }

  /** Back to the saved copy. */
  async revert(): Promise<void> {
    const t = this.ports.t;
    if (await this.ports.dialogs.confirm(t('te.discard'), t('te.discardQ', { name: this.draft.name() }), { ok: t('te.discard'), cancel: t('te.cancel'), danger: true }))
      if (!this.destroyed) this.draft.discard();
  }

  /** Imports a style file's text: validated first; an invalid file is reported and nothing is saved. */
  async importText(text: string): Promise<boolean> {
    const t = this.ports.t;
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (e) {
      await this.ports.showErrors(t('te.invalidStyle'), [t('te.invalidJson', { msg: message(e) })]);
      return false;
    }
    const { style, diagnostics } = validateStyle(json);
    const bad = diagnostics.filter((x) => x.severity !== 'info');
    if (!style || bad.length || BUILTIN.has(style.id)) {
      await this.ports.showErrors(t('te.invalidStyle'), style && BUILTIN.has(style.id) ? [t('te.styleBuiltinId', { id: style.id })] : bad.map((x) => x.message));
      return false;
    }
    if (!style.extends) style.extends = BASE_STYLE_ID;
    style.schemaVersion = STYLE_SCHEMA_VERSION;
    if (!this.canAdd() || !(await this.confirmLeave()) || !(await this.persist(style, true))) return false;
    await this.select(style.id, true);
    return true;
  }

  /** Downloads the open style as a .style.json file (the draft, unsaved changes included). */
  exportStyle(): void {
    const d = this.draft;
    const out = { ...clone(d.current() ?? {}), schemaVersion: STYLE_SCHEMA_VERSION };
    this.ports.download(`${d.id.peek()}.style.json`, JSON.stringify(out, null, 2) + '\n');
  }
}
