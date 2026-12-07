// @vitest-environment jsdom
// The diff samples (the docs, Storybook and the tests compare them) open without problems (see check.ts).
import { checkSamples } from './check.js';
import { diffSamples } from './sources.js';

checkSamples([
  ['diff samples', diffSamples],
]);
