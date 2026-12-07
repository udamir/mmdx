// @vitest-environment jsdom
// The docs' diagrams, the demo site's pages, the theme and style editors' samples and Storybook's samples open
// without problems (see check.ts).
import { checkSamples } from './check.js';
import { docsBlocks, editorSamples, sitePages, storySamples } from './sources.js';

checkSamples([
  ['docs: live blocks and whole-diagram code samples', () => docsBlocks(true)],
  ['demo site pages', sitePages],
  ['theme and style editor samples', editorSamples],
  ['Storybook samples', storySamples],
]);
