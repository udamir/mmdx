// @vitest-environment jsdom
// The shipped examples and every version of their histories open without problems (see check.ts).
import { checkSamples } from './check.js';
import { exampleFiles, exampleHistories } from './sources.js';

checkSamples([
  ['examples', exampleFiles],
  ['example histories (every version)', exampleHistories],
]);
