// @mmdx/studio/style-editor — defines <mmdx-style-editor> on import (guarded) and exports the imperative class.
import { defineStyleEditor } from './elements/style-editor.js';

export {
  StyleEditor, MmdxStyleEditorElement, defineStyleEditor,
  type StyleEditorOptions, type StyleEditorEventMap, type ThemeSamples,
} from './elements/style-editor.js';
export { configure, type Config } from './platform/config.js';
export { registerStyles, registerThemes, registerBuiltinThemes } from './platform/themes.js';
export { fetchThemeSource, localStorageStyleStore, memoryStyleStore } from './adapters/themes.js';
export {
  localStorageAdapter, memoryStorage, preloadedStorage, type PreloadedStorageOptions,
} from './adapters/storage.js';
export type { StorageAdapter, StyleSaveResult, StyleSource, StyleStore, ThemeSource } from './ports.js';
export { BUILTIN_STYLES } from './core/theme/style.js';
export type { StyleFile, StyleInfo } from './core/theme/types.js';

defineStyleEditor();
