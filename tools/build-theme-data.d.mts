// Types of tools/build-theme-data.mjs (tests/core/theme).
export const BUNDLED: readonly { id: string; name: string }[];
export const BUNDLED_STYLES: readonly { id: string; name: string }[];
export function themeModule(id: string, name: string, root?: string): string;
export function styleModule(id: string, name: string, root?: string): string;
