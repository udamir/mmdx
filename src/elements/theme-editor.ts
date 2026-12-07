// <mmdx-theme-editor> (§8.3, UC3; design 006): edits a theme's colours — four base colours and six accents (Colours),
// the role colours and every named colour (All colours) — with the preview of the theme in every style on the right
// half. It opens a draft with stock Mermaid's colours; Use theme (or `theme`) loads a theme into it, Import a file.
// Saving validates the draft, writes it through the ThemeStore and registers it in the shared ThemeRegistry so open
// viewers and editors pick it up. Behind the element is the ThemeEditor class (theme-editor/editor.ts), which can also
// be mounted into any element.
import type { StorageAdapter, StyleSource, ThemeSource, ThemeStore } from '../ports.js';
import { BASELINE } from '../core/theme/registry.js';
import { parseSamples } from '../theme-editor/constants.js';
import { ThemeEditor } from '../theme-editor/editor.js';
import type { ThemeEditorOptions, ThemeSamples } from '../theme-editor/types.js';
import { attr, MmdxElement, warnOnce, type AttrSpec, type Patch } from './base.js';

export { ThemeEditor } from '../theme-editor/editor.js';
export { contrastRatio } from '../core/theme/contrast.js';
export type { ThemeEditorEventMap, ThemeEditorOptions, ThemeSamples } from '../theme-editor/types.js';

const flag = attr.bool;

/** Attributes and the option each one sets. */
const ATTRS: Readonly<Record<string, AttrSpec<ThemeEditorOptions>>> = {
  theme: ['theme', attr.nonEmpty], 'preview-style': ['previewStyle', attr.nonEmpty], 'can-edit': ['canEdit', flag], 'can-publish': ['canPublish', flag], 'can-delete': ['canDelete', flag],
  presentation: ['presentation', attr.oneOf(['dialog', 'inline'])],
  ui: ['ui', attr.ui],
  samples: ['samples', parseSamples],
};

export class MmdxThemeEditorElement extends MmdxElement<ThemeEditorOptions, ThemeEditor> {
  static override readonly schema = { attrs: ATTRS };

  protected create(o: ThemeEditorOptions): ThemeEditor {
    return new ThemeEditor(this, o);
  }

  protected apply(te: ThemeEditor, patch: Patch<ThemeEditorOptions>): void {
    if ('ctx' in patch) warnOnce('theme editor: `ctx` is read when the theme editor is created');
    // a switch the user cancels (unsaved changes) keeps the open theme: the attribute follows what is open
    void te.set(patch as Partial<ThemeEditorOptions>).then((id) => {
      if (patch.theme && this.getAttribute('theme') !== null && this.getAttribute('theme') !== id) this.setAttribute('theme', id);
    });
  }

  get store(): ThemeStore | undefined {
    return this.live?.options.store ?? this.props.store;
  }
  set store(v: ThemeStore | undefined) {
    if (v) this.setOpt({ store: v });
  }
  get source(): ThemeSource | undefined {
    return this.live?.options.source ?? this.props.source;
  }
  set source(v: ThemeSource | undefined) {
    this.setOpt({ source: v });
  }
  /** Styles the preview shows the theme in, besides the built-in ones and those registered in the shared registry. */
  get styleSource(): StyleSource | undefined {
    return this.live?.options.styleSource ?? this.props.styleSource;
  }
  set styleSource(v: StyleSource | undefined) {
    this.setOpt({ styleSource: v });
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
   * The theme the draft was loaded from: setting it loads that theme into the draft, like Use theme. Without it the
   * editor opens a new draft with stock Mermaid's colours (`mermaid-default`, or `mermaid-dark` while the UI is dark,
   * when the source has them; else `default-light` / `default-dark`).
   */
  get theme(): string {
    return this.live?.startedFrom ?? this.getAttribute('theme') ?? BASELINE;
  }
  set theme(v: string) {
    this.setAttribute('theme', v);
  }
  /** True while the theme has unsaved changes. */
  get dirty(): boolean {
    return this.live?.dirty ?? false;
  }
  /** Resolves when the theme list is loaded. */
  get ready(): Promise<void> {
    return this.live?.ready ?? Promise.resolve();
  }
  save(): Promise<boolean> {
    return this.live?.save() ?? Promise.resolve(false);
  }
  /** Loads a theme into the draft (Use theme). */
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

export function defineThemeEditor(name = 'mmdx-theme-editor'): void {
  if (typeof customElements !== 'undefined' && !customElements.get(name)) customElements.define(name, class extends MmdxThemeEditorElement {});
}

declare global {
  interface HTMLElementTagNameMap {
    'mmdx-theme-editor': MmdxThemeEditorElement;
  }
}
