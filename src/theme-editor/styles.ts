// <mmdx-theme-editor> and <mmdx-style-editor> (§8.3, design 006): the split dialog — controls on the left half, the
// preview on the right half — scoped to the element's shadow root. Variable names come from ALIASES (ui/kit/base.ts).
export const THEME_EDITOR_CSS = /* css */ `
:host { display: block; position: relative; height: 100%; min-height: 480px; }
:host([presentation="dialog"]) { display: contents; }
:host([hidden]) { display: none; }
button.link { border: 0; background: none; padding: 4px 0; color: var(--accent); font-size: 12.5px; align-self: flex-start; justify-self: start; }
.ed-overlay { position: fixed; inset: 0; z-index: var(--mmdx-z-popover); background: var(--mmdx-backdrop); display: grid; place-items: center; padding: 16px; }
.ed-inline { height: 100%; }
.ed-overlay, .ed-inline { container: ed / inline-size; }
.ed-dialog { width: min(1220px, 100%); height: min(760px, calc(100vh - 32px)); background: var(--panel); color: var(--ink); border-radius: 12px;
  box-shadow: var(--mmdx-shadow-card); border: 1px solid var(--line); display: flex; flex-direction: column; overflow: hidden; outline: none; position: relative; }
.ed-dialog.inline { width: 100%; height: 100%; box-shadow: none; }
.ed-dialog.embedded { border: 0; border-radius: 0; }
.ed-head { display: flex; align-items: center; gap: 10px; padding: 8px 10px 8px 16px; border-bottom: 1px solid var(--line); min-height: 48px; }
.ed-title { font-size: 15px; }
.ed-sp { flex: 1; }
.ed-ro { font-size: 11px; color: var(--warn-ink); background: var(--warn-bg); border-radius: 10px; padding: 1px 8px; }
.ed-status { color: var(--muted); font-size: 12px; }
.ed-status.dirty { color: var(--warn-ink); }
.ed-menu, .ed-close { border: 0; background: none; color: var(--ink-2); padding: 4px 8px; border-radius: 6px; line-height: 1; }
.ed-close { font-size: 20px; }
.ed-menu:hover, .ed-close:hover { background: var(--surface-2); color: var(--ink); }
.ed-menu-list [role=menuitem].danger { color: var(--mmdx-danger); }
/* the two halves: controls left, preview right, each exactly half */
.ed-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.ed-controls { padding: 14px 18px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 0; }
.ed-side { min-width: 0; min-height: 0; display: flex; border-left: 1px solid var(--line); }
.ed-foot { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-top: 1px solid var(--line); }
.ed-foot button { padding: 5px 14px; }
.ed-note { font-size: 12px; color: var(--muted); min-width: 0; }
.ed-hint { color: var(--muted); }
.ed-badge { font-size: 12px; padding: 2px 8px; border-radius: 99px; color: var(--mmdx-ok); background: color-mix(in srgb, var(--mmdx-ok) 12%, transparent); white-space: nowrap; }
.ed-badge.bad { color: var(--warn-ink); background: var(--warn-bg); }
.ed-loading { padding: 24px; color: var(--muted); }
.ed-file { display: none; }
.ed-errors { margin: 6px 0 0; padding-left: 18px; font-size: 12.5px; }
/* fields */
.ed-row { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
.ed-row > .ed-f { flex: 1 1 140px; }
.ed-row > .ed-f.ed-grow { flex: 2 1 170px; }
.ed-f { display: grid; gap: 5px; min-width: 0; }
.ed-f > label, .ed-label, .ed-slider-h label { font-size: 12px; font-weight: 600; color: var(--ink-2); }
.ed-f select, .ed-f input[type=text] { width: 100%; min-width: 0; padding: 5px 8px; }
.ed-h { margin: 6px 0 -2px; font-size: 11.5px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); font-weight: 600; }
.ed-h small { text-transform: none; letter-spacing: 0; font-weight: 400; }
.ed-seg { display: inline-flex; background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 2px; gap: 2px; max-width: 100%; flex-wrap: wrap; justify-self: start; }
.ed-seg button { border: 0; background: none; padding: 3px 10px; border-radius: 6px; white-space: nowrap; color: var(--ink-2); font-size: 12.5px; }
.ed-seg button.on { background: var(--accent-2); color: var(--accent); font-weight: 600; }
.ed-slider-h { display: flex; justify-content: space-between; align-items: baseline; }
.ed-slider-h output { font: 12px var(--mmdx-mono); color: var(--muted); }
.ed-slider input[type=range] { width: 100%; accent-color: var(--accent); margin: 0; }
.ed-ends { display: flex; justify-content: space-between; font-size: 11px; color: var(--faint); margin-top: -2px; }
/* colour chips */
.ed-chip { position: relative; display: inline-block; width: 30px; height: 30px; border-radius: 7px; background: var(--c); box-shadow: inset 0 0 0 1px var(--mmdx-swatch-ring); cursor: pointer; flex: none; }
.ed-chip.round { border-radius: 50%; width: 34px; height: 34px; }
.ed-chip.sm { width: 22px; height: 22px; border-radius: 5px; }
.ed-chip.dot { width: 20px; height: 20px; border-radius: 50%; }
.ed-chip.dot.pinned { outline: 2px solid var(--accent); outline-offset: 1px; }
.ed-chip.unset { background: repeating-linear-gradient(45deg, var(--surface-2) 0 4px, var(--surface) 4px 8px); }
.ed-chip:focus-within { box-shadow: inset 0 0 0 1px var(--mmdx-swatch-ring), var(--mmdx-focus); }
.ed-chip input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; border: 0; padding: 0; }
.ed-swatches { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; }
.ed-swatch { display: flex; gap: 9px; align-items: center; min-width: 0; }
.ed-sw-t { display: grid; min-width: 0; line-height: 1.25; }
.ed-sw-t b { font-size: 12.5px; }
.ed-sw-t span { font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ed-sw-t code { font: 11px var(--mmdx-mono); color: var(--faint); }
.ed-accents { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
.ed-acc { display: grid; justify-items: center; gap: 4px; font-size: 11px; color: var(--muted); }
.ed-pale { display: block; width: 26px; height: 9px; border-radius: 3px; box-shadow: inset 0 0 0 1px var(--mmdx-swatch-ring); }
/* advanced */
.ed-disc { border: 1px solid var(--line); border-radius: 10px; background: var(--surface); }
.ed-disc > summary { cursor: pointer; padding: 9px 12px; display: flex; gap: 8px; align-items: baseline; list-style: none; font-weight: 600; }
.ed-disc > summary::-webkit-details-marker { display: none; }
.ed-disc > summary::before { content: '\\25B8'; color: var(--muted); font-size: 11px; transition: transform .15s; }
.ed-disc[open] > summary::before { transform: rotate(90deg); }
.ed-disc > summary small { color: var(--muted); font-weight: 400; font-size: 12px; }
.ed-adv { padding: 2px 12px 12px; display: grid; gap: 8px; }
.ed-adv-h { font-size: 12px; font-weight: 600; color: var(--ink-2); margin-top: 4px; }
.ed-adv-h small { font-weight: 400; color: var(--muted); }
.ed-roles { display: grid; gap: 4px; }
.ed-role { display: grid; grid-template-columns: 22px 70px 1fr auto; gap: 8px; align-items: center; font-size: 12.5px; }
.ed-role small { color: var(--muted); font-size: 11.5px; }
.ed-role code { font: 11px var(--mmdx-mono); color: var(--faint); }
.ed-dots { display: flex; flex-wrap: wrap; gap: 5px; }
.ed-adv-fields { display: grid; gap: 6px; }
.ed-adv-f { display: grid; grid-template-columns: 1fr minmax(120px, 160px); gap: 10px; align-items: center; font-size: 12.5px; }
/* the style editor's pages: Start from and the name, then a tab per page, across both halves */
.ed-top { display: grid; gap: 6px; padding: 10px 18px 0; border-bottom: 1px solid var(--line); min-width: 0; }
.ed-meta { display: flex; gap: 8px 18px; flex-wrap: wrap; }
.ed-meta .ed-f { flex: 0 1 300px; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px; }
.ed-pages { gap: 2px; overflow-x: auto; scrollbar-width: thin; margin-bottom: -1px; }
.ed-pages [role=tab] { flex: none; display: inline-flex; align-items: center; gap: 6px; border: 0; border-bottom: 2px solid transparent; border-radius: 6px 6px 0 0;
  background: none; padding: 7px 12px 6px; color: var(--ink-2); font-size: 13px; font-weight: 600; white-space: nowrap; }
.ed-pages [role=tab]:hover { color: var(--ink); background: var(--surface-2); }
.ed-pages [role=tab][aria-selected=true] { color: var(--accent); border-bottom-color: var(--accent); }
.ed-pages [role=tab][data-tab=global] { margin-right: 10px; }
.ed-count { min-width: 16px; padding: 0 5px; border-radius: 8px; background: var(--accent-2); color: var(--accent); font-size: 10.5px; line-height: 16px; text-align: center; }
.ed-pnote { margin: 0; font-size: 12.5px; color: var(--muted); }
.ed-ph { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.ed-ph .ed-h { margin: 0; }
/* a type's control: following Global or overridden (a bar on its left, a reset to Global) */
.ed-ov-h { display: flex; align-items: center; gap: 8px; min-height: 18px; }
.ed-ov-f { padding-left: 10px; border-left: 2px solid transparent; }
.ed-ov-f.over { border-left-color: var(--accent); }
.ed-ov-f .ed-slider-h { justify-content: flex-start; align-items: center; gap: 8px; }
.ed-ov-f .ed-slider-h output { margin-left: auto; }
.ed-mark { display: inline-flex; align-items: center; gap: 2px; }
.ed-tag { font-size: 10.5px; font-weight: 600; line-height: 16px; padding: 0 6px; border-radius: 8px; color: var(--muted); background: var(--surface-2); white-space: nowrap; }
.ed-mark.over .ed-tag { color: var(--accent); background: var(--accent-2); }
.ed-unset { border: 0; background: none; color: var(--ink-2); padding: 0 5px; border-radius: 5px; font-size: 14px; line-height: 18px; }
.ed-unset:hover { background: var(--surface-2); color: var(--accent); }
.ed-unset[hidden] { display: none; }
.ed-items .ed-adv-f { grid-template-columns: 1fr minmax(120px, 160px) 22px; padding-left: 10px; border-left: 2px solid transparent; }
.ed-items .ed-adv-f.over { border-left-color: var(--accent); }
.ed-check { justify-self: start; accent-color: var(--accent); width: 16px; height: 16px; }
/* fill styles */
.ed-fills { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
.ed-fillb { display: grid; justify-items: center; gap: 2px; padding: 6px 2px 5px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink-2); font-size: 11px; min-width: 0; }
.ed-fillb span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ed-fillb.on { border-color: var(--accent); background: var(--accent-2); color: var(--accent); }
.ed-fill-ic { display: block; }
/* preview half */
.ed-preview { flex: 1; display: flex; flex-direction: column; gap: 10px; padding: 12px; background: var(--surface-2); min-width: 0; min-height: 0; }
.ed-pbar { display: flex; align-items: center; gap: 8px; }
.ed-tabs [role=tab] { border: 0; background: none; padding: 4px 10px; border-radius: 6px; color: var(--ink-2); font-size: 12.5px; }
.ed-tabs [role=tab][aria-selected=true] { background: var(--surface); box-shadow: var(--mmdx-shadow-raised); color: var(--accent); font-weight: 600; }
.ed-tile { position: relative; border-radius: 8px; overflow: hidden; border: 1px solid var(--line); background: var(--surface); display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 0; }
.ed-tile-svg { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
.ed-tile-svg svg { width: 100%; height: 100%; display: block; }
.ed-tile-err { color: var(--mmdx-danger); font-size: 12px; padding: 8px; }
.ed-big { flex: 1; }
/* the style editor's preview: the type's name and position dots, arrows over the sides of the large picture */
.ed-cycle { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 26px; }
.ed-cycle.single { justify-content: flex-start; }
.ed-ctype { font-weight: 600; font-size: 13px; }
.ed-cdots { display: inline-flex; gap: 6px; }
.ed-cdots[hidden] { display: none; }
.ed-cdot { width: 8px; height: 8px; border-radius: 50%; border: 0; padding: 0; background: var(--line); }
.ed-cdot:hover { background: var(--faint); }
.ed-cdot.on { background: var(--accent); }
.ed-stage { position: relative; flex: 1; min-height: 0; display: flex; }
.ed-stage .ed-big:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.ed-arrow { position: absolute; top: 50%; transform: translateY(-50%); z-index: 1; width: 32px; height: 32px; border-radius: 50%; padding: 0 0 2px;
  border: 1px solid var(--line); background: var(--panel); color: var(--ink-2); font-size: 20px; line-height: 1; box-shadow: var(--mmdx-shadow-raised); }
.ed-arrow.prev { left: 8px; }
.ed-arrow.next { right: 8px; }
.ed-arrow:hover { color: var(--accent); border-color: var(--accent); }
.ed-arrow[hidden] { display: none; }
.ed-strip-h { font-size: 11.5px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
.ed-strip { display: flex; gap: 8px; height: 118px; flex: none; overflow-x: auto; padding-bottom: 2px; }
.ed-thumb { flex: 0 0 140px; text-align: left; cursor: pointer; }
.ed-thumb:hover { border-color: var(--faint); }
.ed-thumb.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.ed-cap { font-size: 11.5px; padding: 3px 8px; border-top: 1px solid var(--line); background: var(--surface); color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ed-thumb.on .ed-cap { color: var(--accent); font-weight: 600; }
/* narrow: the halves stack, the preview first */
@container ed (max-width: 760px) {
  .ed-dialog { height: 100%; }
  .ed-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto; overflow-y: auto; }
  .ed-side { order: -1; border-left: 0; border-bottom: 1px solid var(--line); height: 56vh; min-height: 360px; }
  .ed-controls { overflow: visible; }
  .ed-top { padding: 8px 12px 0; }
  .ed-meta .ed-f { flex: 1 1 220px; }
  .ed-swatches { grid-template-columns: 1fr; }
  .ed-fills { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .ed-strip { height: 92px; }
  .ed-thumb { flex-basis: 112px; }
}
`;
