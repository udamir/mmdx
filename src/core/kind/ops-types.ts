// The ops kind (T01): what the editing ops (core/ops) need from a diagram type — code order, positional ids, the
// clipboard, positions and structure. Only the editor loads it (with its view kind); a missing op means the type does
// not offer it.
import type { MetaIds, DiagramMeta, PageSettings } from '../meta/types.js';
import type { ThemeSlots } from '../theme/types.js';
import type { Direction, SupportedModel } from '../model.js';
import type { CloneInto, CloneResult, CodeResult, LineSpan, SwapResult } from '../ops/types.js';
import type { BoxGeom, EdgeGeom, GeometryIndex } from '../render/types.js';
import type { DrawnItem, Presets } from './types.js';
import type { DiagramType, ItemKind, ItemRef } from '../types.js';

/** The presets of earlier versions (`OpsKind.legacyPresets`): per item kind, and the page presets. */
export interface LegacyPresets {
  readonly items: Readonly<Partial<Record<ItemKind, Presets>>>;
  readonly page: Readonly<Record<string, PageSettings>>;
}

/** A theme slot: `<section>.<slot>` of a theme file (`state.composite`, `flowchart.group`), one of the sections' slots (theme/types.ts ThemeSlots). */
export type ThemeSlot = { [S in keyof ThemeSlots]: `${S}.${ThemeSlots[S]}` }[keyof ThemeSlots];

/**
 * Where a diagram type's item kinds take their theme styles (B6; the first part of the kind's theme section
 * declaration, architecture A11): an item kind's defaults are at its slot, its theme presets at `<slot>Presets`, its
 * per-shape defaults at `<slot>Shapes` (`state.node`, `state.nodePresets`, `state.nodeShapes`).
 */
export interface ThemeSection {
  /**
   * The theme slot of each item kind of the type. A theme preset there may set the metadata registry's look and layout
   * keys (META_KEYS, with values its cleaners accept) and a `label`; tests/core/theme/sections.test.ts checks every
   * theme file against these declarations (the base theme holds every slot's defaults).
   */
  readonly slots: Readonly<Partial<Record<ItemKind, ThemeSlot>>>;
}

/** The code's lines after order steps, each a line of the base code (X11, P2): where an original line is now, and which one a line is. */
export interface LineOrder {
  at(orig: number): number;
  orig(line: number): number;
}

/**
 * What the order slider asks of a type while it walks the code order without parsing (X11, P2; core/ops/order.ts): the
 * answers the type's `unit`, `blocks`, `relocate` and `orderRank` would give for the model of the code with its lines
 * rearranged, worked out from the base model. Each answers undefined when the base model cannot tell (an order the
 * parser resolves by what comes first, which the rearrangement may change, or a ref the type steps its own way with
 * `orderStep`): the walk parses from that step on.
 */
export interface OrderSim {
  unit(order: LineOrder, ref: ItemRef): LineSpan | null | undefined;
  /** The blocks in the order `blocks` lists them. */
  blocks(order: LineOrder): LineSpan[] | undefined;
  /** `relocate` after a move to `line` (null: it gives none). */
  relocate(order: LineOrder, ref: ItemRef, line: number): string | null | undefined;
  rank(order: LineOrder, ref: ItemRef): number | null | undefined;
  /** Runs of base lines that must stay together, in order (a statement or a description over several lines): a move that splits one is parsed. */
  readonly fragile?: readonly (readonly number[])[];
  /** Pairs of base lines whose order the parser reads (an edge id before its data): a move that turns one round is parsed. */
  readonly keep?: readonly (readonly [number, number])[];
}

export interface OpsKind<M extends SupportedModel = SupportedModel, G extends GeometryIndex = GeometryIndex> {
  readonly type: M['type'];

  /** Where the type's item kinds take their theme styles. */
  readonly theme: ThemeSection;
  /**
   * Loads the presets this type's items and page had in mmdx 0.4 and earlier, when themes held presets (design 006):
   * only the Problems list's fixes read them, to write a preset a diagram still names into it (a lazy chunk).
   */
  readonly legacyPresets?: () => Promise<LegacyPresets>;

  // ---- geometry (the editor, item previews) ----
  /**
   * The rendered box (centre and size) of an item. `foot`: a participant's box at the bottom; `activations`: also the
   * boxes of activation bars (the editor; the ops leave them out).
   */
  box(geom: G, ref: ItemRef & { foot?: boolean }, activations?: boolean): (BoxGeom & { hidden?: boolean }) | null;
  /** The routed geometry of a connector with bend points and ports (flowchart edges, ER relationships). */
  edge?(geom: G, ref: ItemRef): EdgeGeom | undefined;
  /** Every item a render drew, with its box or its line (the editor's marquee, ⌘A and selection halos). */
  drawn(geom: G): DrawnItem[];

  // ---- styles the code gives, items (the editor's style environment, code filter, ids) ----
  /**
   * The preset an item is drawn with when its Mermaid classes name one of the diagram's presets (`:::core`): the item's
   * own preset first, as the renderer does. Undefined for kinds whose preset is only their own.
   */
  codePreset?(model: M, meta: DiagramMeta, ref: ItemRef): string | undefined;
  /** The shape the Mermaid code gives an item (undefined: none, the theme decides). */
  codeShape?(model: M, ref: ItemRef): string | undefined;
  /** The link the Mermaid code gives an item (`click`). */
  codeLink?(model: M, ref: ItemRef): string | undefined;
  /** The arrow heads the Mermaid code gives a connector (null: not a connector with heads). */
  codeEnds?(model: M, ref: ItemRef): { start: string; end: string } | null;
  /** The item whose id is exactly `id`, any kind (the code filter). */
  find(model: M, id: string): ItemRef | null;
  /** Every item with the texts it is found by (the code filter's search), in model order. */
  search(model: M): { ref: ItemRef; texts: (string | undefined)[] }[];
  exists(model: M, ref: ItemRef): boolean;
  /** Ids that name items in the code (nodes, groups, tables; participants when `participants`). */
  takenIds(model: M, participants: boolean): Iterable<string>;
  /** Item ids per metadata collection (what `pruneMeta` keeps). */
  usedIds(model: M): MetaIds;
  /** 0-based code lines that define or mention an item, sorted (the editor's code filter). */
  lines(model: M, ref: ItemRef): number[];
  /** The diagram has no items yet. */
  isEmpty(model: M): boolean;

  // ---- code order ----
  /** Multi-line blocks of the code: subgraphs, entity bodies, boxes, sequence blocks. */
  blocks(model: M): LineSpan[];
  /** The line range of an item (null: it has no line of its own). */
  unit(model: M, ref: ItemRef): LineSpan | null;
  /** Why code after a move is refused (sequence: a participant deactivated before it is activated), else null. */
  checkMove?(code: string): string | null;
  /** A step of the code order the type takes its own way (sequence participants trade places); undefined: a statement move. */
  orderStep?(code: string, model: M, ref: ItemRef, dir: -1 | 1): SwapResult | undefined;
  /** The id of a positional item after it moved to `line` (ids that survive a move are not asked). */
  relocate?(model: M, ref: ItemRef, line: number | undefined): string | undefined;
  /** Draw order among the items of one kind (null: the kind has none). */
  orderRank?(model: M, ref: ItemRef): number | null;
  /** Loads the order walk without a parse (the type's `order.ts`, a chunk of its own that only the order slider needs): its `orderSim` gives the walk for a model of `code` (null: it cannot tell for this code, and the walk parses each step). */
  orderSim?(): Promise<{ orderSim(code: string, model: M): OrderSim | null }>;
  /** The order slider's end labels (default: back, front). */
  orderLabels?(ref: ItemRef): [string, string];
  /** Boxes whose hand-placed x positions trade along with an order step (sequence participants). */
  swapBoxes?(geom: G): ReadonlyMap<string, Pick<BoxGeom, 'x'>> | null;
  /** Carries metadata over to new positional ids after a code change (pure). */
  remapMeta?(meta: DiagramMeta, before: M, beforeCode: string, after: M, afterCode: string): DiagramMeta;

  // ---- clipboard ----
  copyable?(model: M, ref: ItemRef): boolean;
  /** The ids whose connectors a copy of `items` keeps, and the items to delete so only the copy is left. */
  copySet?(model: M, items: readonly ItemRef[]): { ends: Set<string>; rest: ItemRef[] };
  remove?(code: string, model: M, items: readonly ItemRef[]): CodeResult;
  clone?(code: string, model: M, items: readonly ItemRef[], into?: CloneInto): CloneResult;
  /** The kind of the item an id names (the metadata collection of a copy). */
  idKind?(model: M, id: string): ItemKind;

  // ---- positions and structure ----
  /** Pins auto-placed items where they are drawn before a manual placement (mutates and returns `meta`). */
  pinAuto?(meta: DiagramMeta, model: M, geom: GeometryIndex | null | undefined): DiagramMeta;
  /** Node and group ids inside a group, any depth; `leaf`: the item kind of `nodes` (default `node`; ER: `entity`). */
  descendants?(model: M, groupId: string): { nodes: string[]; groups: string[]; leaf?: ItemKind };
  /**
   * "Reset positions in this group" (T07): forgets the hand-placed positions inside a group (its descendants' `x` /
   * `y`, nested frames, bend points of the connectors inside), so the compound layout lays the group out again; the
   * group keeps its place (mutates and returns `meta`). Undefined: the type has no groups with positions.
   */
  resetScope?(meta: DiagramMeta, model: M, geom: GeometryIndex | null | undefined, groupId: string): DiagramMeta;
  setDirection?(code: string, model: M, dir: Direction): CodeResult;
}

export type OpsKinds = Partial<Record<DiagramType, OpsKind>>;
