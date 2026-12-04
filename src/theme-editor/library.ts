// The theme library of the theme editor (no DOM): the built-in themes, the source's and the store's, and what is done
// with them — load, save (validated, conflict-checked, light / dark links kept mutual), import, export, revert, delete
// and publish. Built-in themes and source-only ones are read only: the editor starts a copy of them. Its private
// registry holds every theme and the styles the preview draws with. Dialogs, toasts, downloads and events go through
// the ports the editor passes in.
import type { ThemeStore } from '../ports.js';
import type { CoreContext } from '../core/context.js';
import { BUILTIN_IDS, BUILTIN_THEMES } from '../core/theme/builtin.js';
import { BASELINE, ThemeRegistry } from '../core/theme/registry.js';
import { BUILTIN_STYLES } from '../core/theme/style.js';
import { THEME_SCHEMA_VERSION, type StyleFile, type ThemeFile } from '../core/theme/types.js';
import { validateTheme } from '../core/theme/validate.js';
import type { Translate } from '../ui/blocks/block.js';
import type { Dialogs } from '../ui/kit/dialog.js';
import { signal } from '../reactive/signal.js';
import type { Entry, ThemeEditorEventMap, ThemeEditorOptions } from './types.js';
import { clone, message, slug } from './util.js';

export type ThemeEntry = Entry<ThemeFile>;

/** What the library asks of its host: dialogs, messages, a download, events. */
export interface LibraryPorts {
  dialogs: Pick<Dialogs, 'choose' | 'confirm'>;
  toast(text: string, error?: boolean): void;
  /** An import that failed: the reasons, in a dialog. */
  showErrors(title: string, lines: readonly string[]): Promise<void>;
  download(name: string, text: string): void;
  emit<K extends keyof ThemeEditorEventMap & string>(type: K, detail: ThemeEditorEventMap[K]['detail'], cancelable?: boolean): boolean;
  options(): Readonly<ThemeEditorOptions>;
  /** The styles the preview shows besides the built-in ones. */
  styles(): readonly StyleFile[];
  /** A conflict was resolved by taking the store's copy: the editor opens it again. */
  reopen(id: string): void;
  ctx: CoreContext;
  t: Translate;
}

const BUILTIN = new Set(BUILTIN_IDS);

export class ThemeLibrary {
  /** The themes: the built-in ones first, then the source's and the store's. */
  readonly files = signal<ReadonlyMap<string, ThemeEntry>>(new Map(BUILTIN_THEMES.map((f) => [f.id, { file: f, inStore: false, inSource: false, readOnly: true }])));
  /** Every theme and the preview's styles. */
  readonly reg = signal(new ThemeRegistry(BUILTIN_THEMES));
  /** The list is in. */
  loaded = false;
  private destroyed = false;
  private loadSeq = 0;
  private unsubStore: (() => void) | undefined;

  constructor(public store: ThemeStore, private readonly ports: LibraryPorts) {}

  canEdit(): boolean {
    return this.ports.options().canEdit !== false;
  }

  /** Loads the list (again, e.g. for another store). */
  async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.unsubStore?.();
    this.unsubStore = this.store.subscribe?.(() => void this.refresh());
    const files = await this.fetch();
    if (seq !== this.loadSeq || this.destroyed) return;
    this.setFiles(files);
    this.loaded = true;
  }

  destroy(): void {
    this.destroyed = true;
    this.unsubStore?.();
  }

  /** The registry again with the current styles (a style source loaded). */
  restyle(): void {
    this.setFiles(this.files.peek());
  }

  private async fetch(): Promise<Map<string, ThemeEntry>> {
    const files = new Map<string, ThemeEntry>(BUILTIN_THEMES.map((f) => [f.id, { file: f, inStore: false, inSource: false, readOnly: true }]));
    const src = this.ports.options().source;
    if (src) {
      const infos = await src.list().catch(() => []);
      await Promise.all(infos.map(async (i) => {
        const f = await src.get(i.id).catch(() => null);
        if (f && !BUILTIN.has(f.id)) files.set(f.id, { file: f, inStore: false, inSource: true, readOnly: true, sourceFile: f });
      }));
    }
    const store = this.store;
    // one bulk read when the store has it (P19), else the list, then each theme's file
    const bulk = store.listWithUsage ? await store.listWithUsage().catch(() => null) : null;
    const infos = bulk ? bulk.map((x) => x.info) : await store.list().catch(() => []);
    const add = (version: string | undefined, f: ThemeFile): void => {
      const prev = files.get(f.id);
      // a built-in theme the store holds a copy of (earlier versions saved edits there): what diagrams show, still read
      // only; Revert to file drops the copy
      if (BUILTIN.has(f.id)) {
        const builtin = BUILTIN_THEMES.find((b) => b.id === f.id)!;
        files.set(f.id, { file: f, inStore: true, inSource: false, readOnly: true, sourceFile: builtin, ...(version !== undefined ? { version } : {}) });
        return;
      }
      const e: ThemeEntry = { file: f, inStore: true, inSource: !!prev?.inSource, readOnly: false };
      if (version !== undefined) e.version = version;
      if (prev?.sourceFile) e.sourceFile = prev.sourceFile;
      files.set(f.id, e);
    };
    if (bulk) for (const x of bulk) add(x.info.version, x.file);
    else
      await Promise.all(infos.map(async (i) => {
        const f = await store.get(i.id).catch(() => null);
        if (f) add(i.version, f);
      }));
    return files;
  }

  private setFiles(files: ReadonlyMap<string, ThemeEntry>): void {
    this.files.set(files);
    this.reg.set(new ThemeRegistry([...BUILTIN_THEMES, ...[...files.values()].map((e) => e.file)], [...BUILTIN_STYLES, ...this.ports.styles()]));
  }

  private setEntry(e: ThemeEntry): void {
    this.setFiles(new Map(this.files.peek()).set(e.file.id, e));
  }

  private async refresh(): Promise<void> {
    const files = await this.fetch();
    if (!this.destroyed) this.setFiles(files);
  }

  /** A store theme that changes a source theme. */
  isEdited(e: ThemeEntry): boolean {
    return e.inStore && !!e.sourceFile && JSON.stringify(e.sourceFile) !== JSON.stringify(e.file);
  }

  /** Opening it starts a copy: built in, or a source theme. */
  isReadOnly(id: string): boolean {
    const e = this.files.peek().get(id);
    return !e || BUILTIN.has(id) || e.inSource;
  }

  /** An id for a new theme called `name`, not taken by any theme. */
  uniqueId(name: string): string {
    let id = slug(name), n = 2;
    while (this.files.peek().has(id) || id === BASELINE) id = `${slug(name)}-${n++}`;
    return id;
  }

  /** Validates `file` and writes it through the store (light / dark links kept mutual). Resolves false when nothing was saved. */
  async save(file: ThemeFile): Promise<boolean> {
    if (!this.canEdit()) return false;
    const out = { ...clone(file), schemaVersion: THEME_SCHEMA_VERSION };
    const { theme, diagnostics } = validateTheme(out);
    const bad = diagnostics.filter((x) => x.severity !== 'info');
    if (!theme || bad.length) {
      await this.ports.showErrors(this.ports.t('te.saveErrorsTitle'), bad.map((x) => x.message));
      return false;
    }
    const before = this.files.peek().get(out.id)?.file.counterpart;
    const ok = await this.persist(out);
    if (ok) await this.syncLink(out, before);
    return ok;
  }

  /** Writes a validated file through the store (mmdx-theme-save first; conflict dialog on a version clash). */
  private async persist(file: ThemeFile, force = false): Promise<boolean> {
    const { t, emit, toast } = this.ports;
    // one copy of the file for the event, the store, the library entry and the registry
    const saved = clone(file);
    if (!emit('mmdx-theme-save', { theme: saved }, true)) {
      toast(t('te.saveCancelled'));
      return false;
    }
    const entry = this.files.peek().get(file.id);
    let res;
    try {
      res = await this.store.save(saved, !force && entry?.inStore && entry.version !== undefined ? { version: entry.version } : {});
    } catch (e) {
      toast(t('te.saveFailed', { msg: message(e) }), true);
      return false;
    }
    if (this.destroyed) return false;
    if ('conflict' in res) {
      const theirs = res.conflict;
      const r = await this.ports.dialogs.choose<'overwrite' | 'reload' | 'cancel'>({
        title: t('te.conflictTitle'),
        message: t('te.conflictMsg', { name: file.name ?? file.id }),
        cancel: 'cancel',
        buttons: [{ label: t('te.cancel'), value: 'cancel' }, { label: t('te.reload'), value: 'reload' }, { label: t('te.overwrite'), value: 'overwrite', danger: true }],
      });
      if (this.destroyed) return false;
      if (r === 'overwrite') return this.persist(file, true);
      if (r === 'reload') {
        const e: ThemeEntry = { ...(entry ?? { inStore: true, inSource: false, readOnly: false }), file: theirs, inStore: true };
        const info = (await this.store.list().catch(() => [])).find((i) => i.id === theirs.id);
        if (info?.version !== undefined) e.version = info.version;
        this.setEntry(e);
        this.ports.ctx.themes.register(theirs);
        this.ports.reopen(theirs.id);
      }
      return false;
    }
    this.setEntry({ ...(entry ?? { inSource: false }), file: saved, inStore: true, readOnly: false, version: res.version });
    // open viewers and editors pick the saved theme up through the shared registry
    this.ports.ctx.themes.register(saved);
    emit('mmdx-theme-saved', { theme: saved, version: res.version });
    toast(t('te.saved', { name: file.name ?? file.id }));
    return true;
  }

  /**
   * Keeps light / dark links mutual: the newly linked theme links back to this one, and a theme that linked here
   * before is unlinked — only themes of the store (a built-in or source theme keeps its own link).
   */
  private async syncLink(file: ThemeFile, before: string | undefined): Promise<void> {
    const now = file.counterpart;
    const files = (): ReadonlyMap<string, ThemeEntry> => this.files.peek();
    const write = async (id: string, counterpart: string | undefined): Promise<void> => {
      const e = files().get(id);
      if (!e || this.isReadOnly(id) || e.file.counterpart === counterpart) return;
      const next = clone(e.file);
      if (counterpart === undefined) delete next.counterpart;
      else next.counterpart = counterpart;
      next.schemaVersion = THEME_SCHEMA_VERSION;
      await this.persist(next);
    };
    if (now) {
      // the partner's old partner loses its link: a theme has one counterpart
      const prev = files().get(now)?.file.counterpart;
      if (prev && prev !== file.id && files().get(prev)?.file.counterpart === now) await write(prev, undefined);
      await write(now, file.id);
    }
    if (before && before !== now && files().get(before)?.file.counterpart === file.id) await write(before, undefined);
  }

  /** Drops the store's changes on top of a source theme. Resolves true when it was reverted. */
  async revert(id: string, name: string): Promise<boolean> {
    const { t, dialogs } = this.ports;
    if (!(await dialogs.confirm(t('te.revert'), t('te.revertQ', { name }), { ok: t('te.revert'), cancel: t('te.cancel'), danger: true })) || this.destroyed) return false;
    try {
      await this.store.delete?.(id);
    } catch (e) {
      this.ports.toast(t('te.revertFailed', { msg: message(e) }), true);
      return false;
    }
    const e = this.files.peek().get(id);
    if (e?.sourceFile) this.ports.ctx.themes.register(e.sourceFile);
    await this.refresh();
    return !this.destroyed;
  }

  /** Deletes a store theme. Resolves true when it was deleted. */
  async remove(id: string, name: string): Promise<boolean> {
    const { t, dialogs } = this.ports;
    if (!(await dialogs.confirm(t('te.deleteQ', { name }), t('te.deleteMsg'), { ok: t('te.delete'), cancel: t('te.cancel'), danger: true })) || this.destroyed) return false;
    try {
      await this.store.delete?.(id);
    } catch (e) {
      this.ports.toast(t('te.deleteFailed', { msg: message(e) }), true);
      return false;
    }
    this.ports.ctx.themes.unregister(id);
    await this.refresh();
    return !this.destroyed;
  }

  async publish(id: string, name: string): Promise<void> {
    try {
      await this.store.publish?.(id);
      this.ports.toast(this.ports.t('te.published', { name }));
    } catch (e) {
      this.ports.toast(message(e), true);
    }
  }

  /** A theme file's text, validated: the file, or null after showing why not. */
  async parseImport(text: string): Promise<ThemeFile | null> {
    const t = this.ports.t;
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (e) {
      await this.ports.showErrors(t('te.invalidTitle'), [t('te.invalidJson', { msg: message(e) })]);
      return null;
    }
    const { theme, diagnostics } = validateTheme(json);
    const bad = diagnostics.filter((x) => x.severity !== 'info');
    if (!theme || bad.length || BUILTIN.has(theme.id)) {
      await this.ports.showErrors(t('te.invalidTitle'), theme && BUILTIN.has(theme.id) ? [t('te.builtinId', { id: theme.id })] : bad.map((x) => x.message));
      return null;
    }
    if (!theme.extends) theme.extends = BASELINE;
    theme.schemaVersion = THEME_SCHEMA_VERSION;
    return theme;
  }

  /** Writes an imported file through the store (it may replace a theme of the same id). */
  importFile(file: ThemeFile): Promise<boolean> {
    return this.canEdit() ? this.persist(file, true) : Promise.resolve(false);
  }

  /** Downloads a theme as a .theme.json file. */
  exportFile(file: ThemeFile): void {
    const out = { ...clone(file), schemaVersion: THEME_SCHEMA_VERSION };
    this.ports.download(`${file.id}.theme.json`, JSON.stringify(out, null, 2) + '\n');
  }
}
