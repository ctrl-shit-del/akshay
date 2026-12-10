/**
 * Shared-index dual carousel ("rails").
 *
 * Both rails are native horizontal scrollers (swipe, trackpad and scroll-snap
 * come for free). Programmatic steps tween scrollLeft with snapping disabled.
 *
 *   Rail 1 (projects)      one big card per step.
 *   Rail 2 (recognitions)  `m` small cards per step, where m is chosen so it
 *                          travels further than rail 1 (it feels faster).
 *
 * Every rail renders [clones…][real set][clones…]. After each settled move,
 * both rails are shifted back by whole periods of their own content, which
 * is visually identical, so the loop is seamless in both directions.
 *
 * Whichever rail the user touches becomes the "driver"; the other follows
 * proportionally, frame by frame, so the rails never desync.
 */
import { gsap, EASE, DUR, prefersReducedMotion, hasFinePointer, isMobileViewport } from './motion';

export interface RailsElements {
  root: HTMLElement;
  stage: HTMLElement;
  rail1: HTMLElement;
  rail2: HTMLElement;
  /** Number of real items in each rail. */
  n1: number;
  n2: number;
  /** Clone sets rendered before the real set in each rail. */
  before1: number;
  before2: number;
  dots: HTMLButtonElement[];
  dotFills: HTMLElement[];
  playBtn: HTMLButtonElement;
  prevBtn?: HTMLButtonElement | null;
  nextBtn?: HTMLButtonElement | null;
  live?: HTMLElement | null;
  blur1?: SVGFEGaussianBlurElement | null;
  blur2?: SVGFEGaussianBlurElement | null;
  titles: string[];
}

type Driver = null | 'program' | 'rail1' | 'rail2';

const AUTOPLAY_SECONDS = 5;
const mod = (a: number, n: number) => ((a % n) + n) % n;

export class RailsController {
  private el: RailsElements;
  private cards1: HTMLElement[];
  private cards2: HTMLElement[];
  private inner1: HTMLElement[];

  /** Real index 0..n1-1 shown by rail 1 (and the dots). */
  index = 0;

  private step1 = 0;
  private step2 = 0;
  private m = 1; // rail-2 cards per step
  private base1 = 0;
  private base2 = 0;
  private P2 = 0;

  private driver: Driver = null;
  /** Did the current user gesture actually scroll anything? */
  private userMoved = false;
  private releaseTimer = 0;
  private anchor1 = 0;
  private anchor2 = 0;
  private tween: gsap.core.Tween | null = null;
  private settleTimer = 0;
  private ignore = false;
  private rafPending = false;
  private lastX1 = 0;
  private lastX2 = 0;

  /* autoplay */
  private userPaused: boolean;
  private holds = new Set<string>();
  private progress: gsap.core.Tween | null = null;

  /** Listeners notified whenever the rails start moving (e.g. close panels). */
  private moveListeners: (() => void)[] = [];
  /** Listeners notified when the user pauses or resumes the rails. */
  private pauseListeners: ((paused: boolean) => void)[] = [];

  constructor(el: RailsElements) {
    this.el = el;
    this.cards1 = Array.from(el.rail1.querySelectorAll<HTMLElement>('[data-rail-item]'));
    this.cards2 = Array.from(el.rail2.querySelectorAll<HTMLElement>('[data-rail-item]'));
    this.inner1 = this.cards1.map((c) => c.querySelector<HTMLElement>('[data-rail-inner]') ?? c);
    // Reduced motion: no autoplay until the user explicitly presses play.
    this.userPaused = prefersReducedMotion();
  }

  /* ---------------------------------------------------------------- */
  /* Setup                                                             */
  /* ---------------------------------------------------------------- */

  init() {
    this.measure();
    this.jumpTo(0);
    this.bindScroll();
    this.bindControls();
    this.bindAutoplayHolds();
    this.renderDots();
    this.renderPlay();
    this.restartProgress();

    new ResizeObserver(() => {
      const v = this.index;
      this.measure();
      this.jumpTo(v);
    }).observe(this.el.rail1);
  }

  onMove(fn: () => void) {
    this.moveListeners.push(fn);
  }

  /** Calls back now and on every press of the play/pause button. */
  onPause(fn: (paused: boolean) => void) {
    this.pauseListeners.push(fn);
    fn(this.userPaused);
  }

  private measure() {
    const c1 = this.cards1;
    const c2 = this.cards2;
    this.step1 = c1[1].offsetLeft - c1[0].offsetLeft;
    this.step2 = c2[1].offsetLeft - c2[0].offsetLeft;
    // offsetLeft of the first card = the track's leading padding (snap inset).
    this.base1 = c1[this.el.before1 * this.el.n1].offsetLeft - c1[0].offsetLeft;
    this.base2 = c2[this.el.before2 * this.el.n2].offsetLeft - c2[0].offsetLeft;
    this.P2 = this.el.n2 * this.step2;
    // Rail 2 must travel visibly further than rail 1 each step.
    this.m = Math.max(1, Math.ceil((this.step1 * 1.2) / this.step2));
    if (this.m % this.el.n2 === 0) this.m += 1; // never a whole period (would look static)
  }

  private get ratio() {
    return (this.m * this.step2) / this.step1;
  }

  /** Instantly place both rails for a real index (no animation). */
  private jumpTo(v: number) {
    this.index = mod(v, this.el.n1);
    this.setScroll(this.base1 + this.index * this.step1, this.normalize2(this.el.rail2.scrollLeft || this.base2));
    this.applyDepth();
  }

  private normalize2(x: number) {
    // Keep rail 2 inside its real set, aligned to whole cards.
    const rel = Math.round((x - this.base2) / this.step2) * this.step2;
    return this.base2 + mod(rel, this.P2);
  }

  private setScroll(x1: number, x2: number) {
    this.ignore = true;
    this.el.rail1.scrollLeft = x1;
    this.el.rail2.scrollLeft = x2;
    this.lastX1 = x1;
    this.lastX2 = x2;
    requestAnimationFrame(() => (this.ignore = false));
  }

  /* ---------------------------------------------------------------- */
  /* Navigation                                                        */
  /* ---------------------------------------------------------------- */

  next(fromAutoplay = false) {
    this.goBy(1, fromAutoplay);
  }

  prev() {
    this.goBy(-1);
  }

  goTo(target: number) {
    const k = target - this.index;
    if (k !== 0) this.goBy(k);
  }

  private goBy(k: number, fromAutoplay = false) {
    if (k === 0) return;
    // Complete any move in flight (settles into the real set) before the next.
    this.finishTween(true);
    const r2 = this.el.rail2;

    // Rail 1: one big card per step, using the clone sets for wrap-around.
    const t = this.index + k;
    const to1 = this.base1 + t * this.step1;

    // Rail 2: m cards per step. Multi-step jumps (dots) are folded into one
    // period so rail 2 never runs past its clone sets.
    const cards = k * this.m;
    const folded = Math.abs(k) > 1 ? Math.sign(k) * (mod(Math.abs(cards), this.el.n2) || this.el.n2) : cards;
    const to2 = this.normalize2(r2.scrollLeft) + folded * this.step2;

    const nextIndex = mod(t, this.el.n1);
    this.emitMove();
    if (!fromAutoplay) this.announce(nextIndex);
    this.index = nextIndex;
    this.renderDots();
    this.animate(to1, to2, prefersReducedMotion() ? 0 : DUR.railStep, () => this.settle());
  }

  private animate(to1: number, to2: number, duration: number, done: () => void) {
    const r1 = this.el.rail1;
    const r2 = this.el.rail2;
    this.driver = 'program';
    this.el.stage.classList.add('is-animating');
    this.holdProgress(true);

    if (duration <= 0) {
      this.setScroll(to1, to2);
      done();
      return;
    }

    const state = { x1: r1.scrollLeft, x2: r2.scrollLeft };
    const blur = this.blurEnabled();
    if (blur) this.setBlurTargets(true);

    this.tween = gsap.to(state, {
      x1: to1,
      x2: to2,
      duration,
      ease: EASE.rail,
      onUpdate: () => {
        this.ignore = true;
        r1.scrollLeft = state.x1;
        r2.scrollLeft = state.x2;
        if (blur) this.updateBlur(state.x1, state.x2);
        this.lastX1 = state.x1;
        this.lastX2 = state.x2;
        this.applyDepth();
        this.ignore = false;
      },
      onComplete: () => {
        this.tween = null;
        done();
      },
    });
  }

  private finishTween(jump: boolean) {
    if (!this.tween) return;
    if (jump) this.tween.progress(1);
    else {
      this.tween.kill();
      this.tween = null;
      this.clearBlur();
    }
  }

  /** After any move: normalise both rails into their real sets. */
  private settle() {
    this.clearBlur();
    this.jumpTo(this.index);
    this.driver = null;
    this.el.stage.classList.remove('is-animating', 'is-following-1', 'is-following-2');
    this.holdProgress(false);
    this.restartProgress();
  }

  /* ---------------------------------------------------------------- */
  /* Native scrolling (swipe / trackpad)                               */
  /* ---------------------------------------------------------------- */

  private bindScroll() {
    const { rail1, rail2, stage } = this.el;

    const startUser = (which: 'rail1' | 'rail2') => {
      if (this.driver === which) return;
      this.finishTween(false);
      this.driver = which;
      this.userMoved = false;
      this.anchor1 = rail1.scrollLeft;
      this.anchor2 = rail2.scrollLeft;
      stage.classList.remove('is-animating');
      // The follower must not snap while we drive it.
      stage.classList.toggle('is-following-2', which === 'rail1');
      stage.classList.toggle('is-following-1', which === 'rail2');
      this.holdProgress(true);
    };

    // A gesture that never scrolled (a tap, a click, a wheel at the end of
    // the track) must hand control back, or autoplay would stay held.
    const releaseIfIdle = (which: 'rail1' | 'rail2', delay = 0) => {
      window.clearTimeout(this.releaseTimer);
      this.releaseTimer = window.setTimeout(() => {
        if (this.driver === which && !this.userMoved) this.settle();
      }, delay);
    };

    const bindRail = (rail: HTMLElement, which: 'rail1' | 'rail2') => {
      rail.addEventListener('pointerdown', () => startUser(which), { passive: true });
      rail.addEventListener('touchstart', () => startUser(which), { passive: true });
      for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel'] as const) {
        rail.addEventListener(t, () => releaseIfIdle(which, 60), { passive: true });
      }
      rail.addEventListener(
        'wheel',
        (e) => {
          if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
            startUser(which);
            releaseIfIdle(which, 220);
          }
        },
        { passive: true },
      );
      rail.addEventListener('scroll', () => this.onScroll(which), { passive: true });
      rail.addEventListener('scrollend', () => this.onScrollEnd(which));
    };
    bindRail(rail1, 'rail1');
    bindRail(rail2, 'rail2');
  }

  private onScroll(which: 'rail1' | 'rail2') {
    if (this.ignore) return;
    const { rail1, rail2 } = this.el;
    // A scroll we didn't start (e.g. focus scrolling a card into view): treat
    // as user, anchored at the positions *before* this scroll step.
    if (this.driver === null) {
      this.driver = which;
      this.anchor1 = this.lastX1;
      this.anchor2 = this.lastX2;
      this.el.stage.classList.toggle('is-following-2', which === 'rail1');
      this.el.stage.classList.toggle('is-following-1', which === 'rail2');
      this.holdProgress(true);
    }
    if (this.driver !== which) return;
    this.userMoved = true;

    if (Math.abs(rail1.scrollLeft - this.lastX1) > 2 || Math.abs(rail2.scrollLeft - this.lastX2) > 2) this.emitMove();

    this.ignore = true;
    if (which === 'rail1') rail2.scrollLeft = this.anchor2 + (rail1.scrollLeft - this.anchor1) * this.ratio;
    else rail1.scrollLeft = this.anchor1 + (rail2.scrollLeft - this.anchor2) / this.ratio;
    this.ignore = false;
    this.lastX1 = rail1.scrollLeft;
    this.lastX2 = rail2.scrollLeft;

    // Live dot + depth while swiping.
    const v = mod(Math.round((rail1.scrollLeft - this.base1) / this.step1), this.el.n1);
    if (v !== this.index) {
      this.index = v;
      this.renderDots();
    }
    if (!this.rafPending) {
      this.rafPending = true;
      requestAnimationFrame(() => {
        this.rafPending = false;
        this.applyDepth();
      });
    }

    // scrollend fallback (Safari < 26).
    window.clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => this.onScrollEnd(which), 160);
  }

  private onScrollEnd(which: 'rail1' | 'rail2') {
    if (this.driver !== which) return;
    window.clearTimeout(this.settleTimer);
    const r1 = this.el.rail1;
    const r2 = this.el.rail2;
    // Rail 1 snaps natively; when rail 2 drove, settle rail 1 on the nearest card.
    const vf = (r1.scrollLeft - this.base1) / this.step1;
    const t = Math.round(vf);
    const to1 = this.base1 + t * this.step1;
    const to2 = Math.round((r2.scrollLeft + (to1 - r1.scrollLeft) * this.ratio - this.base2) / this.step2) * this.step2 + this.base2;
    const changed = mod(t, this.el.n1) !== mod(Math.round((this.anchor1 - this.base1) / this.step1), this.el.n1);
    this.index = mod(t, this.el.n1);
    if (changed) this.announce(this.index);
    this.renderDots();

    const distance = Math.abs(to1 - r1.scrollLeft) + Math.abs(to2 - r2.scrollLeft);
    if (distance < 1.5) this.settle();
    else this.animate(to1, to2, prefersReducedMotion() ? 0 : 0.35, () => this.settle());
  }

  /* ---------------------------------------------------------------- */
  /* Depth: off-centre cards at ~50% opacity, scale 0.96                */
  /* ---------------------------------------------------------------- */

  private applyDepth() {
    const x = this.el.rail1.scrollLeft;
    const first = this.cards1[0].offsetLeft;
    for (let i = 0; i < this.cards1.length; i++) {
      const pos = this.cards1[i].offsetLeft - first;
      const d = Math.min(1, Math.abs(pos - x) / this.step1);
      const inner = this.inner1[i];
      inner.style.opacity = (1 - 0.5 * d).toFixed(3);
      inner.style.transform = `scale(${(1 - 0.04 * d).toFixed(4)})`;
      // Card chrome fades with distance from the centre (CSS reads --focus).
      inner.style.setProperty('--focus', (1 - d).toFixed(3));
      const card = this.cards1[i];
      const current = d < 0.5;
      const side = current ? '' : pos < x ? 'left' : 'right';
      if (card.dataset.side !== side) card.dataset.side = side;
      if (card.classList.contains('is-current') !== current) {
        card.classList.toggle('is-current', current);
        const t = card.querySelector<HTMLElement>('[data-shade-toggle]');
        if (t) t.tabIndex = current ? 0 : -1;
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Directional motion blur (desktop, transit only)                   */
  /* ---------------------------------------------------------------- */

  private blurEnabled() {
    return !!this.el.blur1 && hasFinePointer() && !isMobileViewport() && !prefersReducedMotion();
  }

  private blurred: HTMLElement[] = [];

  private setBlurTargets(on: boolean) {
    this.clearBlur();
    if (!on) return;
    // Blur only cards that can be on screen during the move, not the whole track.
    const pick = (rail: HTMLElement, cards: HTMLElement[], id: string, reach: number) => {
      const left = rail.scrollLeft - reach;
      const right = rail.scrollLeft + rail.clientWidth + reach;
      for (const c of cards) {
        const a = c.offsetLeft;
        if (a + c.offsetWidth > left && a < right) {
          c.style.filter = `url(#${id})`;
          this.blurred.push(c);
        }
      }
    };
    pick(this.el.rail1, this.cards1, 'rail-blur-1', this.step1 * 1.2);
    pick(this.el.rail2, this.cards2, 'rail-blur-2', this.step2 * (this.m + 1));
  }

  private updateBlur(x1: number, x2: number) {
    // Velocity-driven: 0 at rest, peaking mid-move.
    const v1 = Math.abs(x1 - this.lastX1);
    const v2 = Math.abs(x2 - this.lastX2);
    this.el.blur1?.setAttribute('stdDeviation', `${Math.min(5, v1 * 0.11).toFixed(2)} 0`);
    this.el.blur2?.setAttribute('stdDeviation', `${Math.min(6, v2 * 0.09).toFixed(2)} 0`);
  }

  private clearBlur() {
    for (const c of this.blurred) c.style.filter = '';
    this.blurred = [];
    this.el.blur1?.setAttribute('stdDeviation', '0 0');
    this.el.blur2?.setAttribute('stdDeviation', '0 0');
  }

  /* ---------------------------------------------------------------- */
  /* Controls                                                          */
  /* ---------------------------------------------------------------- */

  private bindControls() {
    const { dots, playBtn, prevBtn, nextBtn, stage } = this.el;
    dots.forEach((d, i) => d.addEventListener('click', () => this.goTo(i)));
    prevBtn?.addEventListener('click', () => this.prev());
    nextBtn?.addEventListener('click', () => this.next());
    playBtn.addEventListener('click', () => {
      this.userPaused = !this.userPaused;
      this.renderPlay();
      this.syncProgress();
      this.pauseListeners.forEach((fn) => fn(this.userPaused));
    });

    // Tabbing to an off-centre card (its Details button) brings that card to
    // the active position, so focus never sits on a card outside the view.
    this.el.rail1.addEventListener('focusin', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-pcard]');
      const i = card ? Number(card.dataset.index) : NaN;
      if (Number.isFinite(i) && i !== this.index) this.goTo(i);
    });

    stage.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      const onCard = !!(document.activeElement as HTMLElement | null)?.closest('[data-pcard]');
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.prev();
      } else return;
      // Keyboard focus follows the centred card.
      if (onCard) this.currentToggle()?.focus({ preventScroll: true });
    });
  }

  /** The centred real card's shade toggle. */
  private currentToggle() {
    const card = this.cards1[this.el.before1 * this.el.n1 + this.index];
    return card?.querySelector<HTMLElement>('[data-shade-toggle]') ?? null;
  }

  private renderDots() {
    this.el.dots.forEach((d, i) => {
      if (i === this.index) d.setAttribute('aria-current', 'true');
      else d.removeAttribute('aria-current');
    });
  }

  private renderPlay() {
    const b = this.el.playBtn;
    const playing = !this.userPaused;
    b.setAttribute('aria-label', playing ? 'Pause autoplay' : 'Play autoplay');
    b.dataset.state = playing ? 'playing' : 'paused';
  }

  private announce(i: number) {
    if (this.el.live) this.el.live.textContent = `Project ${i + 1} of ${this.el.n1}: ${this.el.titles[i]}`;
  }

  private emitMove() {
    this.moveListeners.forEach((fn) => fn());
  }

  /* ---------------------------------------------------------------- */
  /* Autoplay                                                          */
  /* ---------------------------------------------------------------- */

  /** Named holds pause autoplay without touching the user's choice. */
  hold(reason: string, on: boolean) {
    if (on) this.holds.add(reason);
    else this.holds.delete(reason);
    this.syncProgress();
  }

  private holdProgress(on: boolean) {
    this.hold('moving', on);
  }

  private bindAutoplayHolds() {
    const { root, stage } = this.el;

    stage.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.hold('hover', true));
    stage.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.hold('hover', false));
    stage.addEventListener('focusin', () => this.hold('focus', true));
    stage.addEventListener('focusout', (e) => {
      if (!stage.contains(e.relatedTarget as Node | null)) this.hold('focus', false);
    });

    new IntersectionObserver(([entry]) => this.hold('offscreen', !entry.isIntersecting), {
      threshold: 0.25,
    }).observe(root);

    const vis = () => this.hold('hidden', document.hidden);
    document.addEventListener('visibilitychange', vis);
    vis();
  }

  /** The active dot's fill doubles as the autoplay timer. */
  private restartProgress() {
    this.progress?.kill();
    this.el.dotFills.forEach((f) => gsap.set(f, { scaleX: 0 }));
    const fill = this.el.dotFills[this.index];
    this.progress = gsap.to(fill, {
      scaleX: 1,
      duration: AUTOPLAY_SECONDS,
      ease: 'none',
      paused: true,
      onComplete: () => this.next(true),
    });
    this.syncProgress();
  }

  private syncProgress() {
    if (!this.progress) return;
    const run = !this.userPaused && this.holds.size === 0;
    if (run) this.progress.resume();
    else this.progress.pause();
    this.el.root.dataset.autoplay = run ? 'running' : 'paused';
  }
}
