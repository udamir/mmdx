// The document as a whole (R9, task 5.7): a new diagram or a type switch, the direction (rows 52, 85), page settings
// (rows 63, 64, 86), and positional metadata following code changes.
import { starterSource } from '../starter.js';
import type { DiagramMeta } from '../meta/types.js';
import type { Direction, DiagramModel } from '../model.js';
import { withOps } from '../kinds/registry.js';
import { type DiagramType } from '../types.js';
import { cloneMeta } from './meta-util.js';
import type { CodeResult, MetaResult } from './types.js';


// ---- diagram type, direction, autonumber (rows 52, 85) ------------------------------------------------------------

/**
 * Type switch: Mermaid diagram types cannot be converted into each other, so another type starts a new diagram
 * (the editor confirms first, and resets the file name and view). Returns the new document.
 */
export function newDiagram(type: DiagramType): { code: string; meta: DiagramMeta } {
  return { code: starterSource(type), meta: { canvas: {}, styles: {} } };
}

/** Empty Mermaid (no header): the chosen type is written as the first line; theme and layout settings stay. */
export function startDiagram(code: string, type: DiagramType): CodeResult {
  return { code: starterSource(type) + code.replace(/^\s+/, '') };
}

/**
 * Direction: the flowchart header (`flowchart LR`), or an ER diagram's `direction LR` line (rewritten, or added
 * after the header). Sequence diagrams have none.
 */
export function setDirection(code: string, model: DiagramModel, dir: Direction): CodeResult {
  return withOps(model, (k, m) => k.setDirection?.(code, m, dir)) ?? { code };
}


// ---- page settings (rows 63, 64, 86) ------------------------------------------------------------------------------

/** Sets a page value; the value that means "not set" (`dflt`) is not stored. */
export function setPage(meta: DiagramMeta, k: string, v: unknown, dflt?: unknown): MetaResult {
  const out = cloneMeta(meta);
  if (v === undefined || v === dflt) delete out.canvas[k];
  else out.canvas[k] = v;
  return { meta: out };
}

// ---- positional ids follow code changes ----------------------------------------------------------------------------

/** Metadata carried over to new positional ids after a code change (types with stable ids: unchanged). */
export function remapMeta(oldModel: DiagramModel, oldCode: string, model: DiagramModel, newCode: string, meta: DiagramMeta): DiagramMeta {
  if (!model.type || model.type !== oldModel.type) return meta;
  return withOps(model, (k, m) => k.remapMeta?.(meta, oldModel as typeof m, oldCode, m, newCode)) ?? meta;
}
