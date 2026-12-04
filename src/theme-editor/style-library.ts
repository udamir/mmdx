// The style library of the style editor (design 006, no DOM): the built-in styles, the host's source and the store,
// and what is done with them — load, save (validated, conflict-checked), import, export and delete. Built-in and
// source styles are read only: the editor starts a copy of them. A saved style is registered in the editor's registry
// and in the components' shared one, so open diagrams that name it redraw. The registry also holds the themes the
// preview shows the style in.
import type { StyleStore } from '../ports.js';
import type { CoreContext } from '../core/context.js';
import { BUILTIN_THEMES } from '../core/theme/builtin.js';
import { ThemeRegistry } from '../core/theme/registry.js';
import { BASE_STYLE_ID, BUILTIN_STYLES, validateStyle } from '../core/theme/style.js';
import { STYLE_SCHEMA_VERSION, type StyleFile, type ThemeFile } from '../core/theme/types.js';
import type { Translate } from '../ui/blocks/block.js';
import type { Dialogs } from '../ui/kit/dialog.js';
import { signal } from '../reactive/signal.js';
import type { Entry, StyleEditorEventMap, StyleEditorOptions } from './types.js';
import { clone, message, slug } from './util.js';

export type StyleEntry = Entry<StyleFile>;

export interface StyleLibraryPorts {
  dialogs: Pick<Dialogs, 'choose' | 'confirm'>;
  toast(text: string, error?: boolean): void;
  showErrors(title: string, lines: readonly string[]): Promise<void>;
  download(name: string, text: string): void;
  emit<K extends keyof StyleEditorEventMap & string>(type: K, detail: StyleEditorEventMap[K]['detail'], cancelable?: boolean): boolean;
  options(): Readonly<StyleEditorOptions>;
  /** The themes the preview shows besides the built-in ones. */
  themes(): readonly ThemeFile[];
  ctx: CoreContext;
  t: Translate;
}

const BUILTIN = new Set(BUILTIN_STYLES.map((s) => s.id));
const builtins = (): Map<string, StyleEntry> => new Map(BUILTIN_STYLES.map((s) => [s.id, { file: s, inStore: false, inSource: false, readOnly: true }]));

export class StyleLibrary {
  /** The styles: the built-in ones first, then the source's and the store's. */
  readonly files = signal<ReadonlyMap<string, StyleEntry>>(builtins());
  /** Every style and the preview's themes. */
  readonly reg = signal(new ThemeRegistry(BUILTIN_THEMES));
  loaded = false;
  private destroyed = false;
  private loadSeq = 0;
  private unsub: (() => void) | undefined;

  constructor(public store: StyleStore, private readonly ports: StyleLibraryPorts) {}

  canEdit(): boolean {
    return this.ports.options().canEdit !== false;
  }

  async load(): Promise<void> {
    const seq = ++this.loadSeq;
    this.unsub?.();
    this.unsub = this.store.subscribe?.(() => void this.refresh());
    const files = await this.fetch();
    if (seq !== this.loadSeq || this.destroyed) return;
    this.setFiles(files);
    this.loaded = true;
  }

  destroy(): void {
    this.destroyed = true;
    this.unsub?.();
  }

  /** The registry again with the current themes (a theme source loaded). */
  rethemed(): void {
    this.setFiles(this.files.peek());
  }

  private async fetch(): Promise<Map<string, StyleEntry>> {
    const out = builtins();
    const src = this.ports.options().source;
    if (src) {
      const infos = await src.list().catch(() => []);
      await Promise.all(infos.map(async (i) => {
        const f = await src.get(i.id).catch(() => null);
        if (f && !BUILTIN.has(f.id)) out.set(f.id, { file: f, inStore: false, inSource: true, readOnly: true, sourceFile: f });
      }));
    }
    const store = this.store;
    const infos = await store.list().catch(() => []);
    await Promise.all(infos.map(async (i) => {
      const f = await store.get(i.id).catch(() => null);
      if (!f || BUILTIN.has(f.id)) return;
      const prev = out.get(f.id);
      const e: StyleEntry = { file: f, inStore: true, inSource: !!prev, readOnly: false };
      const v = (i as { version?: string }).version;
      if (v !== undefined) e.version = v;
      if (prev?.sourceFile) e.sourceFile = prev.sourceFile;
      out.set(f.id, e);
    }));
    return out;
  }

  private setFiles(files: ReadonlyMap<string, StyleEntry>): void {
    this.files.set(files);
    this.reg.set(new ThemeRegistry([...BUILTIN_THEMES, ...this.ports.themes()], [...BUILTIN_STYLES, ...[...files.values()].filter((e) => !BUILTIN.has(e.file.id)).map((e) => e.file)]));
  }

  private async refresh(): Promise<void> {
    const files = await this.fetch();
    if (!this.destroyed) this.setFiles(files);
  }

  isReadOnly(id: string): boolean {
    const e = this.files.peek().get(id);
    return !e || BUILTIN.has(id) || e.inSource;
  }

  uniqueId(name: string): string {
    let id = slug(name), n = 2;
    while (this.files.peek().has(id)) id = `${slug(name)}-${n++}`;
    return id;
  }

  /** Validates `file` and writes it through the store. Resolves false when nothing was saved. */
  async save(file: StyleFile): Promise<boolean> {
    if (!this.canEdit()) return false;
    const { style, diagnostics } = validateStyle({ ...clone(file), schemaVersion: STYLE_SCHEMA_VERSION });
    const bad = diagnostics.filter((x) => x.severity !== 'info');
    if (!style || bad.length) {
      await this.ports.showErrors(this.ports.t('te.saveStyleErrorsTitle'), bad.map((x) => x.message));
      return false;
    }
    return this.persist(style);
  }

  private async persist(file: StyleFile, force = false): Promise<boolean> {
    const { t, toast, emit } = this.ports;
    const saved = clone(file);
    if (!emit('mmdx-style-save', { style: saved }, true)) {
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
      const r = await this.ports.dialogs.choose<'overwrite' | 'cancel'>({
        title: t('te.conflictStyleTitle'),
        message: t('te.conflictMsg', { name: file.name ?? file.id }),
        cancel: 'cancel',
        buttons: [{ label: t('te.cancel'), value: 'cancel' }, { label: t('te.overwrite'), value: 'overwrite', danger: true }],
      });
      return r === 'overwrite' && !this.destroyed ? this.persist(file, true) : false;
    }
    this.setFiles(new Map(this.files.peek()).set(file.id, { ...(entry ?? { inSource: false }), file: saved, inStore: true, readOnly: false, version: res.version }));
    // diagrams that name the style redraw through the shared registry
    this.ports.ctx.themes.registerStyle(saved);
    emit('mmdx-style-saved', { style: saved, version: res.version });
    toast(t('te.saved', { name: file.name ?? file.id }));
    return true;
  }

  async remove(id: string, name: string): Promise<boolean> {
    const { t, dialogs } = this.ports;
    if (!(await dialogs.confirm(t('te.deleteQ', { name }), t('te.deleteStyleMsg'), { ok: t('te.delete'), cancel: t('te.cancel'), danger: true })) || this.destroyed) return false;
    try {
      await this.store.delete?.(id);
    } catch (e) {
      this.ports.toast(t('te.deleteFailed', { msg: message(e) }), true);
      return false;
    }
    this.ports.ctx.themes.unregisterStyle(id);
    await this.refresh();
    return !this.destroyed;
  }

  /** A style file's text, validated: the file, or null after showing why not. */
  async parseImport(text: string): Promise<StyleFile | null> {
    const t = this.ports.t;
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (e) {
      await this.ports.showErrors(t('te.invalidStyle'), [t('te.invalidJson', { msg: message(e) })]);
      return null;
    }
    const { style, diagnostics } = validateStyle(json);
    const bad = diagnostics.filter((x) => x.severity !== 'info');
    if (!style || bad.length || BUILTIN.has(style.id)) {
      await this.ports.showErrors(t('te.invalidStyle'), style && BUILTIN.has(style.id) ? [t('te.styleBuiltinId', { id: style.id })] : bad.map((x) => x.message));
      return null;
    }
    if (!style.extends) style.extends = BASE_STYLE_ID;
    style.schemaVersion = STYLE_SCHEMA_VERSION;
    return style;
  }

  importFile(file: StyleFile): Promise<boolean> {
    return this.canEdit() ? this.persist(file, true) : Promise.resolve(false);
  }

  exportFile(file: StyleFile): void {
    const out = { ...clone(file), schemaVersion: STYLE_SCHEMA_VERSION };
    this.ports.download(`${file.id}.style.json`, JSON.stringify(out, null, 2) + '\n');
  }
}
