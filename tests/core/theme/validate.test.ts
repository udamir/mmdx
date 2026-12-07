import { describe, expect, it } from 'vitest';
import { BUILTIN_THEMES } from '../../../src/core/theme/builtin.js';
import { createDefaultRegistry } from '../../../src/core/theme/builtin.js';
import { migrateTheme, validateTheme } from '../../../src/core/theme/validate.js';
import type { ThemeFile } from '../../../src/core/theme/types.js';

describe('validateTheme', () => {
  it('accepts every built-in theme unchanged', () => {
    for (const t of BUILTIN_THEMES) {
      const r = validateTheme(t);
      expect(r.diagnostics).toEqual([]);
      expect(r.theme).toEqual(t);
    }
  });

  it('rejects non-themes', () => {
    expect(validateTheme(null).theme).toBeNull();
    expect(validateTheme({ name: 'x' }).diagnostics[0]?.code).toBe('theme.missing-id');
    expect(validateTheme({ id: 'a\nb' }).theme).toBeNull();
  });

  it('drops bad palette entries; anything but colours is reported and dropped', () => {
    const r = validateTheme({
      id: 'evil',
      font: "x;}</style><script>alert(1)</script>",
      appearance: 'sepia',
      palette: { ok: '#123456', bad: 'url(javascript:x)', ref: '@ok', 'no space': '#fff', grid: 'rgba(0,0,0,.1)' },
      canvas: { background: '#fff' },
      flowchart: { node: { radius: 4 } },
      description: 'Blue',
    });
    expect(r.theme).toEqual({ id: 'evil', palette: { ok: '#123456', grid: 'rgba(0,0,0,.1)' }, description: 'Blue' });
    expect(r.diagnostics.map((d) => [d.code, d.params?.['key']])).toEqual([
      ['theme.not-colour', 'font'], ['theme.bad-value', 'appearance'], ['theme.bad-value', 'palette.bad'], ['theme.bad-value', 'palette.ref'],
      ['theme.bad-value', 'palette.no space'], ['theme.not-colour', 'canvas'], ['theme.not-colour', 'flowchart'],
    ]);
  });

  it('the registry validates on register', () => {
    const reg = createDefaultRegistry();
    const d = reg.register({ id: 'evil', extends: 'default-light', palette: { ink: 'red" onload="x' } });
    expect(d.map((x) => x.code)).toEqual(['theme.bad-value']);
    expect(reg.get('evil').flowchart.node.text).toBe(reg.get('default-light').flowchart.node.text);
    expect(reg.register({ nope: 1 })[0]?.severity).toBe('error');
  });

  it('schemaVersion: none is v1; newer is flagged', () => {
    const t: ThemeFile = { id: 'a' };
    expect(migrateTheme(t)).toBe(t);
    expect(validateTheme({ id: 'a', schemaVersion: 1 }).diagnostics).toEqual([]);
    expect(validateTheme({ id: 'a', schemaVersion: 2 }).diagnostics).toEqual([]);
    expect(validateTheme({ id: 'a', schemaVersion: 7 }).diagnostics[0]?.code).toBe('theme.newer-version');
    expect(validateTheme({ id: 'a', schemaVersion: 'x' }).diagnostics[0]?.code).toBe('theme.bad-value');
  });
});
