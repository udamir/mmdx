import type { Meta, StoryObj } from '@storybook/web-components-vite';
import '../../src/style-editor.js';
import { memoryStyleStore } from '../../src/adapters/themes.js';
import { memoryStorage } from '../../src/adapters/storage.js';
import type { MmdxStyleEditorElement } from '../../src/elements/style-editor.js';
import type { StyleFile } from '../../src/core/theme/types.js';
import { BUILTIN_THEMES } from '../../src/core/theme/builtin.js';
import { SMALL_ER, SMALL_FLOW, SMALL_SEQUENCE, THEME_FILES, uiArg } from '../support.js';

type StyleEditorArgs = {
  style: string;
  previewTheme: string;
  canEdit: boolean;
  canDelete: boolean;
  presentation: 'inline' | 'dialog';
  ui: 'light' | 'dark' | 'auto';
  customSamples: boolean;
  savedStyle: boolean;
  page: 'global' | 'flowchart' | 'sequence' | 'er' | 'state' | 'mindmap';
};

/** The shipped themes besides the built-ins, as a host's theme source (the strip shows the style in each). */
const SHIPPED = THEME_FILES.filter((t) => !BUILTIN_THEMES.some((b) => b.id === t.id));
const themeSource = { list: async () => SHIPPED.map((t) => ({ id: t.id, name: t.name ?? t.id, appearance: t.appearance === 'dark' ? ('dark' as const) : ('light' as const), extends: t.extends ?? null })), get: async (id: string) => SHIPPED.find((t) => t.id === id)! };
/** A saved style with settings of its own: hand-drawn and dotted, square flowchart nodes, ER tables as tables with column types. */
const TEAM: StyleFile = { id: 'team', name: 'Team', extends: 'clean', look: { handDrawn: 25, fillStyle: 'dots' }, flowchart: { node: { radius: 2 } }, er: { entity: { mode: 'table', showTypes: true, fill: '@sky' } } };

function styleEditor(a: Partial<StyleEditorArgs>): HTMLElement {
  const el = document.createElement('mmdx-style-editor') as MmdxStyleEditorElement;
  // saved styles in memory (nothing is written anywhere)
  el.store = memoryStyleStore(a.savedStyle ? [TEAM] : []);
  el.themeSource = themeSource;
  el.storage = memoryStorage();
  if (a.customSamples) el.samples = { flowchart: SMALL_FLOW, sequence: SMALL_SEQUENCE, er: SMALL_ER };
  if (a.style) el.setAttribute('style-id', a.style);
  if (a.previewTheme) el.setAttribute('preview-theme', a.previewTheme);
  el.setAttribute('can-edit', String(a.canEdit ?? true));
  el.setAttribute('can-delete', String(a.canDelete ?? true));
  if (a.presentation) el.setAttribute('presentation', a.presentation);
  if (a.ui) el.setAttribute('ui', a.ui);
  el.style.cssText = 'display:block;height:760px;';
  if (a.page && a.page !== 'global') void el.ready.then(() => el.instance?.showPage(a.page!));
  for (const type of ['mmdx-style-save', 'mmdx-style-saved', 'mmdx-style-dirty', 'mmdx-style-select', 'mmdx-style-close'])
    el.addEventListener(type, (e) => console.info(type, (e as CustomEvent).detail));
  return el;
}

const meta: Meta<StyleEditorArgs> = {
  title: 'Elements/Style editor',
  tags: ['autodocs'],
  parameters: {
    schemeTheme: true,
    docs: {
      story: { inline: false, iframeHeight: 800 },
      description: {
        component:
          '`<mmdx-style-editor>` edits a style, how the items of every diagram type look. It opens a draft with stock ' +
          'Mermaid’s look; **Use style** (in the header) loads a built-in, host or saved style into it, or **Import…** a ' +
          'file, then you edit and **Save** (a saved style is edited in place, anything else saved as a new style; **Save ' +
          'as new** in the ⋯ menu copies a saved one). **Global** has the name, then hand-drawn %, fill style, corner ' +
          'radius, line weight, font and text size, connectors, arrow heads and the hand-drawn font for every diagram ' +
          'type, its preview going through the types (arrows, dots, ←/→); a page per diagram type holds only that type’s ' +
          'own settings by item (fills, lines, layout options; a dot on its tab once one differs) and previews that type ' +
          'only. The right half previews the style in every theme; a thumbnail makes its theme the large one. Import ' +
          '`@mmdx/studio/style-editor`.',
      },
    },
  },
  render: (a) => styleEditor(a),
  argTypes: {
    style: { control: 'select', options: ['', 'clean', 'sketch', 'mermaid', 'team'], description: 'A style loaded into the draft (`style-id`); empty: a new draft with stock Mermaid’s look.' },
    previewTheme: { control: 'select', options: THEME_FILES.map((t) => t.id) },
    presentation: { control: 'inline-radio', options: ['inline', 'dialog'] },
    ui: uiArg,
    customSamples: { control: 'boolean', description: 'Pass small custom `samples` for the preview instead of the defaults.' },
    savedStyle: { control: 'boolean', description: 'A saved style (Team) in the store: it is edited in place.' },
    page: { control: 'select', options: ['global', 'flowchart', 'sequence', 'er', 'state', 'mindmap'], description: 'The page shown first (`showPage()`).' },
  },
  args: { canEdit: true, canDelete: true, presentation: 'inline', customSamples: false, savedStyle: false, page: 'global' },
};
export default meta;

type Story = StoryObj<StyleEditorArgs>;

export const Default: Story = {};

export const Sketch: Story = { name: 'Sketch loaded (style-id), previewed in Dracula', args: { style: 'sketch', previewTheme: 'dracula', ui: 'dark' } };

export const SavedStyle: Story = { name: 'A saved style, edited in place', args: { savedStyle: true, style: 'team' } };

export const TypePage: Story = {
  name: 'A diagram type’s page',
  args: { savedStyle: true, style: 'team', page: 'er' },
  parameters: { docs: { description: { story: 'The ER page of a saved style: only the settings of ER diagrams — tables (fill, layout, column types and comments, underlined keys) and the relationship line; the preview shows ER diagrams only.' } } },
};

export const ReadOnly: Story = { name: 'Read-only (can-edit=false)', args: { canEdit: false, canDelete: false } };

export const CustomSamples: Story = { name: 'Custom samples', args: { customSamples: true } };

export const Dialog: Story = {
  name: 'Dialog presentation',
  args: { presentation: 'dialog' },
  parameters: { docs: { description: { story: 'Shown as a modal over the page, as the studio opens it; Esc or the close button asks about unsaved changes.' } } },
};
