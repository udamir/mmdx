// The look a diagram type is drawn with (design 006): a style's `look` (font, hand-drawn %, fill style, hand-drawn
// font) for every type, and a type section's own `look` over it (`"flowchart": { "look": { "handDrawn": 40 } }`).
// Style validation (style.ts) cleans a section's `look` as the style's; this only reads what is there.
import type { FillStyle } from '../style.js';
import type { ResolvedTheme } from './types.js';

export interface TypeLook {
  font: string;
  handDrawn: number;
  fillStyle: FillStyle;
  handFont?: string;
}

/** The look of `type` in a resolved theme: its section's `look` over the style's. */
export function lookOfType(theme: ResolvedTheme, type: string | null | undefined): TypeLook {
  const sec = type ? (theme as unknown as Record<string, unknown>)[type] : undefined;
  const own = sec && typeof sec === 'object' ? (sec as Record<string, unknown>)['look'] : undefined;
  const o = own && typeof own === 'object' ? (own as Record<string, unknown>) : {};
  const handFont = typeof o['handFont'] === 'string' && o['handFont'] ? o['handFont'] : theme.look.handFont;
  return {
    font: typeof o['font'] === 'string' && o['font'] ? o['font'] : theme.font,
    handDrawn: typeof o['handDrawn'] === 'number' ? o['handDrawn'] : theme.look.handDrawn,
    fillStyle: typeof o['fillStyle'] === 'string' ? (o['fillStyle'] as FillStyle) : theme.look.fillStyle,
    ...(handFont ? { handFont } : {}),
  };
}
