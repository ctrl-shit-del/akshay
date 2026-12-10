/**
 * Motion system: GSAP + ScrollTrigger + SplitText registration, Lenis smooth
 * scroll (desktop only), easing/duration tokens and reduced-motion helpers.
 *
 * Every module that animates imports from here so plugins register once and
 * all motion shares the same tokens and preferences.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase);

/* ------------------------------------------------------------------ */
/* Tokens                                                              */
/* ------------------------------------------------------------------ */

export const BEZIER = {
  /** Entrances. */
  out: [0.16, 1, 0.3, 1],
  /** Rails and page transitions. */
  rail: [0.65, 0, 0.35, 1],
} as const;

const toCurve = ([x1, y1, x2, y2]: readonly number[]) => `M0,0 C${x1},${y1} ${x2},${y2} 1,1`;

export const EASE = {
  out: CustomEase.create('akr-out', toCurve(BEZIER.out)),
  rail: CustomEase.create('akr-rail', toCurve(BEZIER.rail)),
  /** Plain fades and opacity-only fallbacks. */
  fade: 'power1.out',
} as const;

/** Seconds, as GSAP expects. */
export const DUR = {
  micro: 0.2,
  ui: 0.45,
  section: 1,
  sectionShort: 0.8,
  sectionLong: 1.2,
  railStep: 0.7,
} as const;

export const STAGGER = {
  cards: 0.06,
  panel: 0.06,
  lines: 0.08,
} as const;

/* ------------------------------------------------------------------ */
/* Environment queries                                                 */
/* ------------------------------------------------------------------ */

const isBrowser = typeof window !== 'undefined';

export const MQ = {
  reduced: '(prefers-reduced-motion: reduce)',
  /** Fine pointer that can hover: mouse / trackpad. */
  desktopPointer: '(hover: hover) and (pointer: fine)',
  mobile: '(max-width: 767px)',
} as const;

const mql = (q: string) => (isBrowser ? window.matchMedia(q) : null);

export const prefersReducedMotion = (): boolean => mql(MQ.reduced)?.matches ?? false;
export const hasFinePointer = (): boolean => mql(MQ.desktopPointer)?.matches ?? false;
export const isMobileViewport = (): boolean => mql(MQ.mobile)?.matches ?? false;

/** Parallax/scrub strength multiplier: 1 desktop, 0.5 mobile, 0 reduced. */
export const parallaxStrength = (): number =>
  prefersReducedMotion() ? 0 : isMobileViewport() ? 0.5 : 1;

/** Subscribe to reduced-motion changes. Returns an unsubscribe function. */
export function onReducedMotionChange(cb: (reduced: boolean) => void): () => void {
  const m = mql(MQ.reduced);
  if (!m) return () => {};
  const handler = (e: MediaQueryListEvent) => cb(e.matches);
  m.addEventListener('change', handler);
  return () => m.removeEventListener('change', handler);
}

/**
 * gsap.matchMedia with the project's standard conditions. Put scroll-linked
 * or decorative animation in here so it reverts automatically when the user
 * toggles reduced motion or crosses breakpoints.
 *
 *   motionMatch((ctx) => {
 *     const { reduced, desktop } = ctx.conditions!;
 *   });
 */
export function motionMatch(
  setup: (ctx: gsap.Context) => void | (() => void),
  scope?: Element | string,
): gsap.MatchMedia {
  const mm = gsap.matchMedia(scope);
  mm.add(
    {
      reduced: MQ.reduced,
      motion: '(prefers-reduced-motion: no-preference)',
      desktop: '(min-width: 768px)',
      mobile: MQ.mobile,
      finePointer: MQ.desktopPointer,
    },
    setup,
  );
  return mm;
}

/* ------------------------------------------------------------------ */
/* Lenis                                                               */
/* ------------------------------------------------------------------ */

let lenis: Lenis | null = null;
let lenisTicker: ((time: number) => void) | null = null;

/** The active Lenis instance, or null on touch devices / reduced motion. */
export const getLenis = (): Lenis | null => lenis;

function startLenis() {
  if (lenis) return;
  lenis = new Lenis({
    autoRaf: false,
    lerp: 0.1,
    smoothWheel: true,
    syncTouch: false,
    anchors: { offset: 0 },
  });
  lenis.on('scroll', ScrollTrigger.update);
  lenisTicker = (time) => lenis?.raf(time * 1000);
  gsap.ticker.add(lenisTicker);
  gsap.ticker.lagSmoothing(0);
}

function stopLenis() {
  if (!lenis) return;
  if (lenisTicker) gsap.ticker.remove(lenisTicker);
  lenis.destroy();
  lenis = null;
  lenisTicker = null;
  gsap.ticker.lagSmoothing(500, 33);
}

/**
 * True when this page was reached from another page of the site by a
 * cross-document view transition. Such pages skip their load choreography:
 * the transition already carries the change, and replaying it would double up.
 */
export function viewTransitionArrival(): boolean {
  if (!isBrowser || prefersReducedMotion() || !('PageRevealEvent' in window)) return false;
  type Activation = { from?: { url?: string | null } | null };
  const activation = (window as unknown as { navigation?: { activation?: Activation } }).navigation?.activation;
  const from = activation ? activation.from?.url : document.referrer;
  if (!from) return false;
  try {
    const u = new URL(from);
    return u.origin === location.origin && u.pathname !== location.pathname;
  } catch {
    return false;
  }
}

/**
 * One-shot entrance: plays when `trigger` crosses `start`, or as soon as
 * keyboard focus enters `focusRoot` (default: trigger), whichever is first.
 * Focusing an element only scrolls it just into view, which may not reach the
 * start line, so without this a keyboard user could land on content that is
 * still invisible.
 */
export function onceInView(trigger: Element, start: string, play: () => void, focusRoot: Element = trigger): void {
  let done = false;
  let st: ScrollTrigger | null = null;
  const run = () => {
    if (done) return;
    done = true;
    st?.kill();
    focusRoot.removeEventListener('focusin', run);
    play();
  };
  st = ScrollTrigger.create({ trigger, start, onEnter: run });
  focusRoot.addEventListener('focusin', run);
}

const wantsLenis = () => hasFinePointer() && !prefersReducedMotion();

let motionInitialised = false;

/**
 * Initialise page-level motion: Lenis on fine-pointer desktops without
 * reduced motion, native scroll otherwise. Safe to call more than once.
 */
export function initMotion(): void {
  if (!isBrowser || motionInitialised) return;
  motionInitialised = true;

  document.documentElement.classList.toggle('reduced-motion', prefersReducedMotion());

  const sync = () => {
    document.documentElement.classList.toggle('reduced-motion', prefersReducedMotion());
    if (wantsLenis()) startLenis();
    else stopLenis();
    ScrollTrigger.refresh();
  };

  if (wantsLenis()) startLenis();
  mql(MQ.reduced)?.addEventListener('change', sync);
  mql(MQ.desktopPointer)?.addEventListener('change', sync);

  // Fonts change line boxes; re-measure triggers once they settle.
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}

/**
 * Scroll to an element or y-offset, through Lenis when active, otherwise
 * natively (instant under reduced motion).
 */
export function scrollToTarget(
  target: string | HTMLElement | number,
  opts: { offset?: number; easing?: (t: number) => number } = {},
): void {
  const offset = opts.offset ?? 0;
  if (lenis) {
    lenis.scrollTo(target, { offset, duration: 1.2, easing: opts.easing ?? ((t) => 1 - Math.pow(1 - t, 4)) });
    return;
  }
  const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
  if (typeof target === 'number') {
    window.scrollTo({ top: target + offset, behavior });
    return;
  }
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY + offset;
  window.scrollTo({ top, behavior });
}

/** Stop / start scrolling, e.g. while the mobile menu is open. */
export function lockScroll(locked: boolean): void {
  if (lenis) {
    if (locked) lenis.stop();
    else lenis.start();
  }
  document.documentElement.style.overflow = locked ? 'hidden' : '';
}

export { gsap, ScrollTrigger, SplitText, Lenis };
