// @mmdx/studio/theme-editor — defines <mmdx-theme-editor> on import (guarded) and exports the imperative class.
import { defineThemeEditor } from './elements/theme-editor.js';

export {
  ThemeEditor, MmdxThemeEditorElement, defineThemeEditor, contrastRatio,
  type ThemeEditorOptions, type ThemeEditorEventMap, type ThemeSamples,
} from './elements/theme-editor.js';
export { configure, type Config } from './platform/config.js';
export { registerStyles, registerThemes, registerBuiltinThemes } from './platform/themes.js';
export {
  fetchThemeSource, isLocalEdit, localStorageThemeStore, memoryThemeStore,
} from './adapters/themes.js';
export {
  localStorageAdapter, memoryStorage, preloadedStorage, type PreloadedStorageOptions,
} from './adapters/storage.js';
export type { SaveResult, StorageAdapter, StyleSaveResult, StyleSource, StyleStore, ThemeSource, ThemeStore } from './ports.js';
export { BUILTIN_THEMES } from './core/theme/builtin.js';
export type { ThemeFile, ThemeInfo } from './core/theme/types.js';

defineThemeEditor();
