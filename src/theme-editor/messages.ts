// English strings of <mmdx-theme-editor> and <mmdx-style-editor>. Registered on first use (registerMessages), so the
// viewer does not ship them.
import type { Messages } from '../i18n.js';

export const THEME_EDITOR_MESSAGES: Messages = {
  // ---- the frame
  'te.themeTitle': 'Theme', 'te.styleTitle': 'Style', 'te.close': 'Close (Esc)', 'te.more': 'More', 'te.readOnly': 'Read only',
  'te.unsaved': 'Unsaved changes', 'te.newFrom': 'New, from {name}', 'te.loading': 'Loading…',
  'te.reset': 'Reset', 'te.resetTitle': 'Back to how it was when opened', 'te.saveBtn': 'Save', 'te.saveTitle': 'Save ({keys}); diagrams use it right away',
  'te.undo': 'Undo ({keys})', 'te.redo': 'Redo ({keys})',
  // ---- the theme and style dialog (the studio's: both editors under two tabs)
  'te.lookTitle': 'Theme and style', 'te.themeTab': 'The colours diagrams are drawn in', 'te.styleTab': 'How diagrams look: hand-drawn, fills, corners, lines, fonts',
  'te.unsavedList': 'Save the changes before closing?', 'te.unsavedTheme': 'Theme "{name}"', 'te.unsavedStyle': 'Style "{name}"',
  // ---- the ⋯ menu
  'te.import': 'Import…', 'te.importTitle': 'Load a .theme.json file', 'te.importStyleTitle': 'Load a .style.json file',
  'te.export': 'Export', 'te.exportTitle': 'Download as a .theme.json file', 'te.exportStyleTitle': 'Download as a .style.json file',
  'te.revert': 'Revert to file', 'te.revertTitle': 'Drop the changes made on top of the theme file',
  'te.publish': 'Publish', 'te.publishTitle': 'Publish the saved theme', 'te.published': 'Published "{name}"',
  'te.delete': 'Delete', 'te.deleteTitle': 'Delete this theme', 'te.deleteStyleTitle': 'Delete this style',
  // ---- dialogs and messages
  'te.unsavedTitle': 'Unsaved changes', 'te.saveChanges': 'Save the changes to "{name}"?', 'te.save': 'Save', 'te.dontSave': "Don't save", 'te.cancel': 'Cancel',
  'te.revertQ': 'Discard the changes made to "{name}" on top of the theme file?', 'te.revertFailed': 'Could not revert: {msg}',
  'te.deleteQ': 'Delete "{name}"?', 'te.deleteMsg': 'Diagrams that use it fall back to Default Light.', 'te.deleteStyleMsg': 'Diagrams that use it fall back to Clean.',
  'te.deleteFailed': 'Could not delete: {msg}',
  'te.nameDefault': 'My theme', 'te.styleNameDefault': 'My style', 'te.copyName': '{name} copy',
  'te.invalidTitle': 'Not a valid theme file', 'te.invalidStyle': 'Not a valid style file', 'te.invalidJson': 'Not JSON: {msg}',
  'te.importErrors': 'Nothing was imported. Fix these values in the file:',
  'te.builtinId': 'A built-in theme is called "{id}": give the file another id.', 'te.styleBuiltinId': 'A built-in style is called "{id}": give the file another id.',
  'te.saveErrorsTitle': 'The theme cannot be saved', 'te.saveStyleErrorsTitle': 'The style cannot be saved',
  'te.conflictTitle': 'The theme was changed elsewhere', 'te.conflictStyleTitle': 'The style was changed elsewhere',
  'te.conflictMsg': '"{name}" was saved by someone else since it was opened here.', 'te.overwrite': 'Overwrite', 'te.reload': 'Load theirs',
  'te.saved': 'Saved "{name}"', 'te.saveFailed': 'Could not save: {msg}', 'te.saveCancelled': 'Saving was cancelled',
  // ---- shared controls
  'te.startFrom': 'Start from', 'te.name': 'Name', 'te.advanced': 'Advanced',
  'te.group.light': 'Light', 'te.group.dark': 'Dark', 'te.group.builtin': 'Built in', 'te.group.host': 'From this site', 'te.group.yours': 'Saved',
  // ---- theme controls
  'te.appearance': 'Appearance', 'te.light': 'Light', 'te.dark': 'Dark', 'te.darkVersion': 'Dark version', 'te.lightVersion': 'Light version',
  'te.counterpartNone': 'None (Default Light / Default Dark)',
  'te.colours': 'Colours', 'te.accents': 'Accents', 'te.accentsNote': 'pale fills and strong strokes are derived',
  'te.sw.bg': 'Background', 'te.sw.bgHint': 'The page behind the diagram', 'te.sw.surface': 'Surface', 'te.sw.surfaceHint': 'Fill of nodes, tables, participants',
  'te.sw.text': 'Text', 'te.sw.textHint': 'Labels and titles', 'te.sw.lines': 'Lines', 'te.sw.linesHint': 'Connectors and outlines',
  'te.sw.blue': 'Blue', 'te.sw.orange': 'Orange', 'te.sw.green': 'Green', 'te.sw.purple': 'Purple', 'te.sw.red': 'Red', 'te.sw.yellow': 'Yellow',
  'te.paleOf': '{name}: pale fill @{pale} (derived)',
  'te.advancedTheme': 'role colours, every named colour', 'te.roles': 'Role colours', 'te.roleUnset': 'not set',
  'te.role.page': 'Page colour of page settings', 'te.role.canvas': 'Background of every diagram (not set: none)',
  'te.role.grid': 'Grid lines', 'te.role.border': 'Outlines of nodes, notes, tables', 'te.role.lifeline': 'Sequence lifelines',
  'te.allColours': 'All {n} named colours', 'te.allColoursNote': 'derived from the swatches above; pick one to pin it',
  'te.colorTitle': '@{name}: {value}', 'te.pinnedTitle': '@{name}: {value} (pinned)', 'te.clearPinned': 'Clear pinned colours',
  'te.contrast': 'Text on surface {ratio}:1', 'te.aa': 'AA', 'te.low': 'low',
  // ---- style controls
  'te.handDrawn': 'Hand-drawn', 'te.crisp': 'Crisp', 'te.sketchy': 'Sketchy', 'te.fillStyle': 'Fill style',
  'te.fill.solid': 'Solid', 'te.fill.hachure': 'Hatched', 'te.fill.cross-hatch': 'Cross-hatched', 'te.fill.dots': 'Dotted', 'te.fill.zigzag': 'Zigzag', 'te.fill.none': 'None',
  'te.radius': 'Corner radius', 'te.square': 'Square', 'te.round': 'Round', 'te.weight': 'Line weight', 'te.hairline': 'Hairline', 'te.bold': 'Bold',
  'te.font': 'Font', 'te.textSize': 'Text size', 'te.connectors': 'Connectors', 'te.curved': 'Curved', 'te.straight': 'Straight',
  'te.arrow': 'Arrow', 'te.arrow.open': 'Open', 'te.arrow.filled': 'Filled', 'te.arrow.none': 'None',
  'te.advancedStyle': 'per diagram type overrides', 'te.perType': 'Per diagram type', 'te.perTypeNote': 'a few item settings; the rest follow the controls above',
  'te.handFont': 'Hand-drawn font', 'te.sameFont': 'Same as the font', 'te.clearItems': 'Clear item overrides',
  'te.styleNote': 'A style draws with the colours of whatever theme a diagram uses.',
  'te.if.nodeFill': 'Node fill', 'te.if.groupFill': 'Group fill', 'te.if.edgeDash': 'Connector line', 'te.if.participantFill': 'Participant fill',
  'te.if.noteFill': 'Note fill', 'te.if.mirror': 'Participants at the bottom too', 'te.if.entityFill': 'Table fill', 'te.if.entityMode': 'Table layout',
  'te.if.showTypes': 'Show column types', 'te.if.stateFill': 'State fill', 'te.if.transitionDash': 'Transition line', 'te.if.rootFill': 'Root fill',
  'te.if.branchWidth': 'Branch width',
  'te.dash.solid': 'Solid', 'te.dash.dashed': 'Dashed', 'te.dash.dotted': 'Dotted', 'te.mode.compact': 'Compact', 'te.mode.table': 'Table',
  'te.rf.paper': 'Surface', 'te.rf.sky': 'Blue tint', 'te.rf.mint': 'Green tint', 'te.rf.lavender': 'Purple tint', 'te.rf.peach': 'Orange tint',
  'te.rf.butter': 'Yellow tint', 'te.rf.rose': 'Red tint', 'te.rf.charcoal': 'Text colour',
  // ---- preview
  'te.preview': 'Preview', 'te.previewOf': 'Preview in {name}', 'te.diagramType': 'Diagram type',
  'te.flowchart': 'Flowchart', 'te.sequence': 'Sequence', 'te.er': 'ER', 'te.state': 'State', 'te.mindmap': 'Mindmap',
  'te.inEachStyle': 'Your theme in each style', 'te.inEachTheme': 'Your style in each theme',
  'te.previewErr': 'Preview: {msg}', 'te.notDiagram': 'not a diagram',
};
