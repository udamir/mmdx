// Undo and redo of an editor's model: whole snapshots (the models are a few dozen values), a burst of edits (a slider
// dragged, a colour picked, a name typed) being one step.
import { clone } from './util.js';

const STEPS = 200;
const PAUSE = 500;

export class ModelHistory<T> {
  private past: T[] = [];
  private future: T[] = [];
  private open = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly read: () => T, private readonly write: (v: T) => void) {}

  /** Call before an edit: the state is recorded unless the edit continues the current step. */
  record(): void {
    if (!this.open) {
      this.past.push(clone(this.read()));
      if (this.past.length > STEPS) this.past.shift();
      this.future = [];
    }
    this.open = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.endStep(), PAUSE);
  }

  /** Ends the current step (a slider released). */
  endStep(): void {
    clearTimeout(this.timer);
    this.open = false;
  }

  undo(): boolean {
    this.endStep();
    const prev = this.past.pop();
    if (prev === undefined) return false;
    this.future.push(clone(this.read()));
    this.write(prev);
    return true;
  }

  redo(): boolean {
    this.endStep();
    const next = this.future.pop();
    if (next === undefined) return false;
    this.past.push(clone(this.read()));
    this.write(next);
    return true;
  }

  /** Forgets every step (another theme or style opened, saved). */
  reset(): void {
    this.endStep();
    this.past = [];
    this.future = [];
  }
}
