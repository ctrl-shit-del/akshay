/**
 * Shared handle to the page's PCB renderer so other components (hero load
 * choreography, rails, contact) can drive it without importing the component.
 */
import type { PcbRenderer } from './pcb-renderer';

type Listener = (r: PcbRenderer) => void;

let instance: PcbRenderer | null = null;
const waiting: Listener[] = [];

export const pcb = {
  set(r: PcbRenderer) {
    instance = r;
    waiting.splice(0).forEach((fn) => fn(r));
  },
  get(): PcbRenderer | null {
    return instance;
  },
  /** Run `fn` once the renderer exists (immediately if it already does). */
  ready(fn: Listener) {
    if (instance) fn(instance);
    else waiting.push(fn);
  },
};
