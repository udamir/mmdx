// Types of the theme editor and the style editor: their public options and events, and the shapes their modules share.
import type { StorageAdapter, StyleSource, StyleStore, ThemeSource, ThemeStore } from '../ports.js';
import type { CoreContext } from '../core/context.js';
import type { StyleFile, ThemeFile } from '../core/theme/types.js';
import type { DiagramType } from '../core/types.js';

export type ThemeSamples = Partial<Record<DiagramType, string>>;

/** What both editors take. */
interface LookEditorOptions {
  canEdit?: boolean;
  canDelete?: boolean;
  /** Mermaid samples per diagram type for the preview. */
  samples?: ThemeSamples;
  presentation?: 'inline' | 'dialog';
  /** UI preferences (the colour scheme picked). */
  storage?: StorageAdapter;
  ui?: 'light' | 'dark' | 'auto';
  ctx?: Partial<CoreContext>;
}

export interface ThemeEditorOptions extends LookEditorOptions {
  /** Where themes are read and saved (default: in memory, with the built-in themes). */
  store?: ThemeStore;
  /** Read-only themes to load into the draft (e.g. the shipped theme files), besides the built-in ones. */
  source?: ThemeSource;
  /**
   * A theme loaded into the draft on start (Use theme): a saved theme is edited in place, a built-in or source one
   * starts a copy. Without it the draft has stock Mermaid's colours (Mermaid Default, or Mermaid Dark while the UI is
   * dark, when the source has them; else Default Light / Default Dark) and saves as a new theme.
   */
  theme?: string;
  /** Styles the preview shows the theme in, besides the built-in ones and those registered in the shared registry. */
  styleSource?: StyleSource;
  /** The style of the large preview (default: Clean). */
  previewStyle?: string;
  canPublish?: boolean;
}

export interface StyleEditorOptions extends LookEditorOptions {
  /** Where styles are read and saved (default: in memory). */
  store?: StyleStore;
  /** Read-only styles to start from (the host's), besides the built-in ones. */
  source?: StyleSource;
  /**
   * A style loaded into the draft on start (Use style): a saved style is edited in place, a built-in or source one
   * starts a copy. Without it the draft has stock Mermaid's look (the built-in `mermaid` style) and saves as a new style.
   */
  style?: string;
  /** Themes the preview shows the style in, besides the built-in ones and those registered in the shared registry. */
  themeSource?: ThemeSource;
  /** The theme of the large preview (default: Default Light). */
  previewTheme?: string;
}

export interface ThemeEditorEventMap {
  /** Before a theme is written to the store; cancelable. */
  'mmdx-theme-save': CustomEvent<{ theme: ThemeFile }>;
  'mmdx-theme-saved': CustomEvent<{ theme: ThemeFile; version: string }>;
  /** The draft became dirty or clean. */
  'mmdx-theme-dirty': CustomEvent<{ id: string; dirty: boolean }>;
  /** A theme (or an imported file) was loaded into the draft, or a new draft opened (`mermaid-default`…). */
  'mmdx-theme-select': CustomEvent<{ id: string }>;
  /** Dialog presentation closed. */
  'mmdx-theme-close': CustomEvent<{ id: string }>;
}

export interface StyleEditorEventMap {
  /** Before a style is written to the store; cancelable. */
  'mmdx-style-save': CustomEvent<{ style: StyleFile }>;
  'mmdx-style-saved': CustomEvent<{ style: StyleFile; version: string }>;
  /** The draft became dirty or clean. */
  'mmdx-style-dirty': CustomEvent<{ id: string; dirty: boolean }>;
  /** A style (or an imported file) was loaded into the draft, or a new draft opened (`mermaid`). */
  'mmdx-style-select': CustomEvent<{ id: string }>;
  /** Dialog presentation closed. */
  'mmdx-style-close': CustomEvent<{ id: string }>;
}

/** A theme or style of a library: the file, where it comes from, and its store version. */
export interface Entry<F> {
  file: F;
  version?: string;
  inStore: boolean;
  inSource: boolean;
  /** Built in, or only in the source: opening it starts a copy. */
  readOnly: boolean;
  sourceFile?: F;
}
