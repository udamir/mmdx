// A font stack's name in a picker (the style editor's font fields, the toolbar's "Theme font (…)"): its first family,
// by the name people know.

/** Families whose CSS name is not the name people know. */
const KNOWN: Readonly<Record<string, string>> = { 'trebuchet ms': 'Trebuchet', 'segoe ui': 'Segoe UI', 'comic sans ms': 'Comic Sans', 'helvetica neue': 'Helvetica', 'sans-serif': 'Sans serif' };

/** The first family of a font stack: a known one by its name (`"trebuchet ms", verdana` → Trebuchet), else with each word capitalised (`fira code` → Fira Code). */
export function fontLabel(font: string): string {
  const fam = (font.split(',')[0] ?? '').replace(/['"]/g, '').trim();
  return KNOWN[fam.toLowerCase()] ?? fam.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}
