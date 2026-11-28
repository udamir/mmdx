// Theme and style file model (A.8 row 69, §8.3; design 006). A theme is colours only: a palette, with the role
// colours of PALETTE_ROLES. A style is how the standard elements of every diagram type look: its `look` (font,
// hand-drawn %, fill style), the canvas and one section per diagram type. Both are JSON; `extends` chains are merged by
// ThemeRegistry, which composes a theme with a style into the ResolvedTheme the renderers read.
import type { PageSettings } from '../meta/types.js';
import type { StyleProps } from '../style.js';

export const THEME_SCHEMA_VERSION = 2;
export const STYLE_SCHEMA_VERSION = 1;

/**
 * Palette names the styles draw with that a theme sets for its own page (design 006): `page` the page presets'
 * background, `canvas` the default background of every diagram (absent: none), `grid` the page grid, `border` the
 * outlines of nodes, participants, notes and tables, `lifeline` the sequence lifelines.
 */
export const PALETTE_ROLES = ['page', 'canvas', 'grid', 'border', 'lifeline'] as const;
export type PaletteRole = (typeof PALETTE_ROLES)[number];

export type Presets = Record<string, StyleProps>;
export type PagePresets = Record<string, PageSettings & { label?: string }>;

/**
 * The item slots of each built-in theme section (A11a): a slot holds an item kind's defaults (`<slot>`) and its theme presets (`<slot>Presets`). The kinds' theme declarations (OpsKind.theme.slots) can name only these (kind/ops-types.ts ThemeSlot), and each section type below takes its slot keys from here (SlotSection), so a declaration and its section cannot drift apart; tests/core/theme/sections.test.ts checks the theme files against the declarations.
 */
export interface ThemeSlots {
  flowchart: 'node' | 'group' | 'edge';
  sequence: 'participant' | 'message' | 'note' | 'block' | 'activation' | 'box';
  er: 'entity' | 'rel';
  mindmap: 'node';
  state: 'node' | 'composite' | 'transition' | 'note';
}

/** A section's slot keys: each slot's defaults and theme presets. */
export type SlotSection<S extends keyof ThemeSlots> = { [K in ThemeSlots[S]]?: StyleProps } & { [K in ThemeSlots[S] as `${K}Presets`]?: Presets };

export interface FlowchartTheme extends SlotSection<'flowchart'> {
  nodeShapes?: Record<string, StyleProps>;
  pagePresets?: PagePresets;
}

export interface SequenceLayout {
  gap?: number;
  top?: number;
  rowH?: number;
  lineH?: number;
  blockGapTop?: number;
  blockGapBottom?: number;
  blockPad?: number;
  mirror?: boolean;
  margin?: number;
  /** Block width: across every participant (`full`) or only the ones it touches. */
  blockSpan?: 'full' | 'touched';
}

export interface SequenceTheme extends SlotSection<'sequence'> {
  participantShapes?: Record<string, StyleProps>;
  lifeline?: StyleProps;
  layout?: SequenceLayout;
  pagePresets?: PagePresets;
}

export interface ErTheme extends SlotSection<'er'> {
  pagePresets?: PagePresets;
}

export interface MindmapTheme extends SlotSection<'mindmap'> {
  /** The root node (its shape when the code gives none: `rounded`). */
  root?: StyleProps;
  /** Every other node (the `node` slot); a node without delimiters is its label over an underline in the section's colour. */
  node?: StyleProps;
  nodeShapes?: Record<string, StyleProps>;
  /** The lines from a parent to its children: `width` of a first-level branch (deeper ones taper: 11 / 8 / 5 / 3). */
  branch?: StyleProps;
  /**
   * The section colours, `"0"` … `"11"`: `fill` and `text` of shaped nodes, `color` of the branch and the underline.
   * Each child of the root starts a section (Mermaid's `i % 11`), or each depth (`colorBy: depth`).
   */
  sections?: Record<string, StyleProps>;
  pagePresets?: PagePresets;
}

export interface StateTheme extends SlotSection<'state'> {
  /** A state (the `node` slot): a rounded box, its title centred (with description rows: title, divider, rows). */
  node?: StyleProps;
  /** Per-shape defaults of states given an mmdx-only shape (metadata `shape`). */
  nodeShapes?: Record<string, StyleProps>;
  /** The start pseudo-state: a filled dot (`fill`, `w`). */
  start?: StyleProps;
  /** The end pseudo-state: a dot in a ring (`fill` the dot, `stroke` the ring, `w`). */
  end?: StyleProps;
  /** `<<choice>>`: a diamond (`w`). */
  choice?: StyleProps;
  /** `<<fork>>` / `<<join>>`: a filled bar across the flow (`fill`, `w` its length, `h` its thickness). */
  fork?: StyleProps;
  /** A composite state (the `composite` slot): its frame and title band (`pad`, `padTop`, `titleSize`…). */
  composite?: StyleProps;
  /**
   * The colours of composites under the page setting `composites: "palette"` (the "Coloured composites" page preset,
   * Mermaid 12's redux-color look): `"0"`, `"1"`… in turn, by the composite's place in the code.
   */
  compositeColors?: Record<string, StyleProps>;
  /** A note (the `note` slot): a folded-corner box beside its state, joined by a dashed line (`color` of the line). */
  note?: StyleProps;
  /** A transition (the `transition` slot): an arrow with a label (`color`, `width`, `arrow`, `labelSize`…). */
  transition?: StyleProps;
  pagePresets?: PagePresets;
}

/** A theme file: identity and colours only. */
export interface ThemeFile {
  id: string;
  name?: string;
  extends?: string;
  appearance?: 'light' | 'dark';
  /** The theme of the same family with the other appearance (shown when the UI switches between light and dark). */
  counterpart?: string;
  schemaVersion?: number;
  palette?: Record<string, string>;
  description?: string;
  /** Where a generated theme comes from (its scheme and licence). */
  source?: string;
}

/** How a fill is painted: solid, a pattern of lines or dots, or not at all (the outline alone). */
export type FillStyle = 'solid' | 'hachure' | 'cross-hatch' | 'dots' | 'zigzag' | 'none';

/** The style's drawing settings for every diagram type. */
export interface LookSettings {
  /** The font stack of every text, unless an item sets its own. */
  font?: string;
  /** How hand-drawn the lines are: 0 (crisp) to 100. */
  handDrawn?: number;
  /** The default fill of every item that has one. */
  fillStyle?: FillStyle;
  /** The font used while `handDrawn` is above 0 (optional). */
  handFont?: string;
}

/** The sections a style holds for the diagram types (a kind plugin's type adds its own). */
export interface StyleSections {
  canvas?: PageSettings;
  flowchart?: FlowchartTheme;
  sequence?: SequenceTheme;
  er?: ErTheme;
  mindmap?: MindmapTheme;
  state?: StateTheme;
}

/** A style file: how the standard elements of every diagram type look. Colours are palette names only. */
export interface StyleFile extends StyleSections {
  id: string;
  name?: string;
  extends?: string;
  schemaVersion?: number;
  description?: string;
  look?: LookSettings;
}

export interface StyleInfo {
  id: string;
  name: string;
  extends: string | null;
}

/** A style merged with a theme, before colour references are resolved (what `ThemeRegistry.composed` returns). */
export interface ComposedTheme extends ThemeFile, StyleSections {
  /** The style it was composed with. */
  style: string;
  font?: string;
  look?: LookSettings;
}

export interface ThemeInfo {
  id: string;
  name: string;
  appearance: 'light' | 'dark';
  extends: string | null;
  version?: string;
}

/**
 * A merged theme with every colour reference resolved, ready for rendering. All sections exist (baseline defines
 * every one); `basePalette` is the baseline palette (fallback for names a theme lacks).
 */
export interface ResolvedTheme {
  id: string;
  name: string;
  appearance: 'light' | 'dark';
  palette: Record<string, string>;
  basePalette: Record<string, string>;
  /** The style the theme was composed with. */
  style: string;
  font: string;
  /** The style's drawing settings (font aside). */
  look: { handDrawn: number; fillStyle: FillStyle; handFont?: string };
  canvas: PageSettings & { pad: number };
  flowchart: Required<Omit<FlowchartTheme, 'nodeShapes'>> & Pick<FlowchartTheme, 'nodeShapes'>;
  sequence: Required<Omit<SequenceTheme, 'participantShapes'>> & Pick<SequenceTheme, 'participantShapes'>;
  er: Required<ErTheme>;
  mindmap: Required<Omit<MindmapTheme, 'nodeShapes'>> & Pick<MindmapTheme, 'nodeShapes'>;
  state: Required<Omit<StateTheme, 'nodeShapes'>> & Pick<StateTheme, 'nodeShapes'>;
}
