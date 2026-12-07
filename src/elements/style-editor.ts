// <mmdx-style-editor> (design 006): edits a style — how the items of every diagram type look: hand-drawn %, fill
// style, corner radius, line weight, font and text size, connectors (Global), and each diagram type's own settings
// (its page) — with the preview of the style in every theme on the right half. It opens a draft with stock Mermaid's
// look; Use style (or `style-id`) loads a style into it, Import a file. Saving validates the draft, writes it through the
// StyleStore and registers it in the shared registry so open diagrams that use it redraw. Behind the element is the
// StyleEditor class (theme-editor/style-editor.ts), which can also be mounted into any element.
import type { StorageAdapter, StyleSource, StyleStore, ThemeSource } from '../ports.js';
import { parseSamples } from '../theme-editor/constants.js';
import { DRAFT_STYLE_ID, StyleEditor } from '../theme-editor/style-editor.js';
import type { StyleEditorOptions, ThemeSamples } from '../theme-editor/types.js';
import { attr, MmdxElement, warnOnce, type AttrSpec, type Patch } from './base.js';

export { StyleEditor } from '../theme-editor/style-editor.js';
export type { StyleEditorEventMap, StyleEditorOptions, ThemeSamples } from '../theme-editor/types.js';

const flag = attr.bool;

/** Attributes and the option each one sets. */
const ATTRS: Readonly<Record<string, AttrSpec<StyleEditorOptions>>> = {
  'style-id': ['style', attr.nonEmpty], 'preview-theme': ['previewTheme', attr.nonEmpty], 'can-edit': ['canEdit', flag], 'can-delete': ['canDelete', flag],
  presentation: ['presentation', attr.oneOf(['dialog', 'inline'])],
  ui: ['ui', attr.ui],
  samples: ['samples', parseSamples],
};

export class MmdxStyleEditorElement extends MmdxElement<StyleEditorOptions, StyleEditor> {
  static override readonly schema = { attrs: ATTRS };

  protected create(o: StyleEditorOptions): StyleEditor {
    return new StyleEditor(this, o);
  }

  protected apply(se: StyleEditor, patch: Patch<StyleEditorOptions>): void {
    if ('ctx' in patch) warnOnce('style editor: `ctx` is read when the style editor is created');
    // a switch the user cancels (unsaved changes) keeps the open style: the attribute follows what is open
    void se.set(patch as Partial<StyleEditorOptions>).then((id) => {
      if (patch.style && this.getAttribute('style-id') !== null && this.getAttribute('style-id') !== id) this.setAttribute('style-id', id);
    });
  }

  /** Where styles are read and saved. */
  get store(): StyleStore | undefined {
    return this.live?.options.store ?? this.props.store;
  }
  set store(v: StyleStore | undefined) {
    if (v) this.setOpt({ store: v });
  }
  /** Read-only styles to start from (the host's). */
  get source(): StyleSource | undefined {
    return this.live?.options.source ?? this.props.source;
  }
  set source(v: StyleSource | undefined) {
    this.setOpt({ source: v });
  }
  /** Themes the preview shows the style in, besides the built-in ones and those registered in the shared registry. */
  get themeSource(): ThemeSource | undefined {
    return this.live?.options.themeSource ?? this.props.themeSource;
  }
  set themeSource(v: ThemeSource | undefined) {
    this.setOpt({ themeSource: v });
  }
  get storage(): StorageAdapter | undefined {
    return this.props.storage;
  }
  set storage(v: StorageAdapter | undefined) {
    if (v) this.setOpt({ storage: v });
  }
  get samples(): ThemeSamples | undefined {
    return this.live?.options.samples ?? this.props.samples;
  }
  set samples(v: ThemeSamples | undefined) {
    this.setOpt({ samples: v });
  }
  /**
   * The style the draft was loaded from (attribute `style-id`: `style` is the element's CSS): setting it loads that
   * style into the draft, like Use style. Without it the editor opens a new draft with stock Mermaid's look (`mermaid`).
   */
  get styleId(): string {
    return this.live?.startedFrom ?? this.getAttribute('style-id') ?? DRAFT_STYLE_ID;
  }
  set styleId(v: string) {
    this.setAttribute('style-id', v);
  }
  /** True while the style has unsaved changes. */
  get dirty(): boolean {
    return this.live?.dirty ?? false;
  }
  /** Resolves when the style list is loaded. */
  get ready(): Promise<void> {
    return this.live?.ready ?? Promise.resolve();
  }
  save(): Promise<boolean> {
    return this.live?.save() ?? Promise.resolve(false);
  }
  /** Loads a style into the draft (Use style). */
  select(id: string): Promise<boolean> {
    return this.live?.select(id) ?? Promise.resolve(false);
  }
  undo(): void {
    this.live?.undo();
  }
  redo(): void {
    this.live?.redo();
  }
  open(): void {
    this.live?.open();
  }
  close(): Promise<boolean> {
    return this.live?.close() ?? Promise.resolve(true);
  }
}

export function defineStyleEditor(name = 'mmdx-style-editor'): void {
  if (typeof customElements !== 'undefined' && !customElements.get(name)) customElements.define(name, class extends MmdxStyleEditorElement {});
}

declare global {
  interface HTMLElementTagNameMap {
    'mmdx-style-editor': MmdxStyleEditorElement;
  }
}
