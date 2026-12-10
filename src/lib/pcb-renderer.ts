/**
 * Canvas renderer for the PCB background.
 *
 *   base canvas  static etched traces, vias and IC footprints. Repainted only
 *                on resize or while the load reveal runs.
 *   fx canvas    gold pulses (ambient layer) and cursor proximity (interaction
 *                layer). Repainted per frame while running.
 *
 * Section intensity is a CSS variable (--pcb-intensity) on the host element
 * that drives each canvas's opacity, so changing it costs no repaint.
 */
import { generateBoard, pointAt, type Board, type Trace } from './pcb';

const COLORS = {
  // Static traces: #131317 mixed with copper (#b0703f) at 15%, then brought
  // back to the original luminance so the tint stays faint, not brighter.
  trace: '#1b1411',
  // Via rings at rest: copper-forward (35% mix), slightly lifted.
  via: '#20140c',
  traceHover: '#2b2b33',
  traceHoverGold: 'rgba(201, 162, 74, 0.22)',
  bg: '#060608',
  // Pulses: --gold-500 halo, --gold-300 core.
  gold: '201, 162, 74',
  goldSoft: '230, 199, 122',
};

const HOVER_RADIUS = 120;
const BUCKET = 120;
const DPR_CAP = 2;
const SEED = 0x41_4b_52_2e; // "AKR."

export interface PcbOptions {
  host: HTMLElement;
  base: HTMLCanvasElement;
  fx: HTMLCanvasElement;
  /** Extra board height below the viewport for the scroll parallax (fraction of vh). */
  overscan?: number;
}

type PulseState = 'travel' | 'ring' | 'wait';

interface Pulse {
  trace: Trace | null;
  s: number;
  dir: 1 | -1;
  speed: number;
  tail: number;
  state: PulseState;
  timer: number;
  ringX: number;
  ringY: number;
}

export class PcbRenderer {
  private host: HTMLElement;
  private base: HTMLCanvasElement;
  private fx: HTMLCanvasElement;
  private bctx: CanvasRenderingContext2D;
  private fctx: CanvasRenderingContext2D;
  private hoverCanvas: HTMLCanvasElement;
  private hctx: CanvasRenderingContext2D;
  private overscan: number;

  private board: Board | null = null;
  private visible: Trace[] = [];
  private routes: Trace[] = [];
  private buckets = new Map<number, Trace[]>();
  private bucketCols = 1;
  private pulses: Pulse[] = [];

  private w = 0;
  private h = 0;
  private dpr = 1;
  private mobile = false;
  private boardKey = '';

  private raf = 0;
  private last = 0;
  private pauseReasons = new Set<string>();
  private reduced = false;
  private interactive = false;
  private pointer = { x: -9999, y: -9999, active: false };
  private hoverDirty = false;

  private reveal = 1;
  private revealStart = 0;
  private revealDuration = 0;
  private revealResolve: (() => void) | null = null;

  private tmp = { x: 0, y: 0 };
  private cleanups: (() => void)[] = [];

  constructor(opts: PcbOptions) {
    this.host = opts.host;
    this.base = opts.base;
    this.fx = opts.fx;
    this.overscan = opts.overscan ?? 0.35;
    this.bctx = this.base.getContext('2d', { alpha: true })!;
    this.fctx = this.fx.getContext('2d', { alpha: true })!;
    this.hoverCanvas = document.createElement('canvas');
    this.hctx = this.hoverCanvas.getContext('2d')!;
  }

  /* ---------------------------------------------------------------- */
  /* Lifecycle                                                         */
  /* ---------------------------------------------------------------- */

  /**
   * @param held Start with the board undrawn and wait for playReveal()
   *             (pages whose intro choreography owns the draw-in).
   */
  init({ reduced, interactive, held = false }: { reduced: boolean; interactive: boolean; held?: boolean }) {
    this.reduced = reduced;
    this.interactive = interactive;
    if (held && !reduced) this.reveal = 0;
    this.resize(true);

    let resizeT = 0;
    let lastW = window.innerWidth;
    const onResize = () => {
      window.clearTimeout(resizeT);
      resizeT = window.setTimeout(() => {
        // Ignore height-only changes from mobile browser chrome; overscan covers them.
        if (this.mobile && window.innerWidth === lastW) return;
        lastW = window.innerWidth;
        this.resize();
      }, 150);
    };
    window.addEventListener('resize', onResize, { passive: true });
    this.cleanups.push(() => window.removeEventListener('resize', onResize));

    const onVis = () => (document.hidden ? this.pause('hidden') : this.resume('hidden'));
    document.addEventListener('visibilitychange', onVis);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', onVis));

    const onMove = (e: PointerEvent) => {
      if (!this.interactive || e.pointerType !== 'mouse') return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY - this.shift;
      this.pointer.active = true;
      this.hoverDirty = true;
      this.kick();
    };
    const onLeave = () => {
      this.pointer.active = false;
      this.hoverDirty = true;
      this.kick();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    this.cleanups.push(() => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    });

    if (document.hidden) this.pause('hidden');
    this.kick();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
    this.reveal = 1;
    this.revealResolve?.();
    this.revealResolve = null;
    this.paintBase();
    if (reduced) this.paintStaticFx();
    else this.kick();
  }

  setInteractive(interactive: boolean) {
    this.interactive = interactive;
    if (!interactive) this.pointer.active = false;
    this.hoverDirty = true;
    this.kick();
  }

  /** Pause animation for a named reason (e.g. 'rails', 'hidden'). */
  pause(reason: string) {
    this.pauseReasons.add(reason);
  }

  resume(reason: string) {
    this.pauseReasons.delete(reason);
    this.kick();
  }

  get paused() {
    return this.pauseReasons.size > 0;
  }

  /** True while the board is waiting for playReveal(). */
  get held() {
    return this.reveal < 1 && this.revealDuration === 0;
  }

  /** Section intensity 0–1; drives layer opacity through CSS. */
  setIntensity(v: number) {
    this.host.style.setProperty('--pcb-intensity', v.toFixed(3));
  }

  /**
   * Load reveal: traces draw in (the canvas equivalent of stroke-dashoffset),
   * sweeping left to right. Resolves when done. Instant under reduced motion.
   */
  playReveal(duration = 0.9): Promise<void> {
    if (this.reduced || duration <= 0) {
      this.reveal = 1;
      this.paintBase();
      return Promise.resolve();
    }
    this.reveal = 0;
    this.revealDuration = duration * 1000;
    this.revealStart = performance.now();
    this.paintBase();
    this.kick();
    return new Promise((resolve) => (this.revealResolve = resolve));
  }

  /* ---------------------------------------------------------------- */
  /* Sizing                                                            */
  /* ---------------------------------------------------------------- */

  private shift = 0;

  /**
   * Vertical parallax offset in px (negative moves the board up). Applied as
   * a transform; clamped to the overscan so the edge never shows.
   */
  setShift(px: number) {
    const max = this.h - window.innerHeight;
    this.shift = clamp(px, -max, 0);
    this.host.style.transform = `translate3d(0, ${this.shift.toFixed(1)}px, 0)`;
  }

  private resize(initial = false) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.mobile = vw < 768;
    this.dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    this.w = vw;
    this.h = Math.ceil(vh * (1 + this.overscan));

    for (const c of [this.base, this.fx]) {
      c.width = Math.round(this.w * this.dpr);
      c.height = Math.round(this.h * this.dpr);
      c.style.width = `${this.w}px`;
      c.style.height = `${this.h}px`;
    }

    // A fixed "world" means desktop resizes reveal more of the same board
    // instead of regenerating it. Mobile gets its own sparser board.
    const worldW = this.mobile ? vw : Math.max(2560, vw);
    const worldH = this.mobile ? this.h : Math.max(1700, this.h);
    const key = `${this.mobile ? 'm' : 'd'}:${worldW}x${worldH}`;
    if (key !== this.boardKey) {
      this.boardKey = key;
      this.board = generateBoard({
        width: worldW,
        height: worldH,
        seed: SEED,
        pitch: this.mobile ? 14 : 16,
        density: this.mobile ? 0.012 : 0.02,
        chipsPerMpx: this.mobile ? 1.4 : 0.9,
      });
    }

    this.indexVisible();
    this.setupPulses(initial);
    this.paintBase();
    if (this.reduced) this.paintStaticFx();
    else this.kick();
  }

  private indexVisible() {
    const b = this.board!;
    this.visible = b.traces.filter((t) => t.minX < this.w && t.minY < this.h && t.maxX > 0 && t.maxY > 0);

    // Long-ish traces in the viewport become pulse routes; most traces stay static.
    const minLen = this.mobile ? 160 : 260;
    this.routes = this.visible.filter((t) => t.len >= minLen && t.maxY < this.h * 0.92);

    this.buckets.clear();
    this.bucketCols = Math.ceil(this.w / BUCKET) + 1;
    for (const t of this.visible) {
      const c0 = Math.max(0, Math.floor(t.minX / BUCKET));
      const c1 = Math.floor(Math.min(this.w, t.maxX) / BUCKET);
      const r0 = Math.max(0, Math.floor(t.minY / BUCKET));
      const r1 = Math.floor(Math.min(this.h, t.maxY) / BUCKET);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const k = r * this.bucketCols + c;
          let list = this.buckets.get(k);
          if (!list) this.buckets.set(k, (list = []));
          list.push(t);
        }
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Base layer                                                        */
  /* ---------------------------------------------------------------- */

  private paintBase() {
    const ctx = this.bctx;
    const b = this.board;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.base.width, this.base.height);
    if (!b) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const p = this.reveal;
    ctx.strokeStyle = COLORS.trace;
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (p >= 1) {
      ctx.beginPath();
      for (const t of this.visible) this.tracePath(ctx, t);
      ctx.stroke();
    } else {
      for (const t of this.visible) {
        const local = Math.min(1, Math.max(0, (p - t.delay) / (1 - 0.6)));
        if (local <= 0) continue;
        ctx.setLineDash([t.len, t.len]);
        ctx.lineDashOffset = t.len * (1 - easeOutCubic(local));
        ctx.beginPath();
        this.tracePath(ctx, t);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Chips: outline + pads.
    const chipAlpha = clamp01((p - 0.2) / 0.5);
    if (chipAlpha > 0) {
      ctx.globalAlpha = chipAlpha;
      for (const c of b.chips) {
        if (c.x > this.w || c.y > this.h) continue;
        ctx.strokeStyle = COLORS.trace;
        ctx.lineWidth = 1.25;
        roundRect(ctx, c.x + 0.5, c.y + 0.5, c.w, c.h, 3);
        ctx.stroke();
        ctx.fillStyle = COLORS.trace;
        for (const pad of c.pads) {
          if (pad.horizontal) ctx.fillRect(pad.x - 4, pad.y - 1.75, 8, 3.5);
          else ctx.fillRect(pad.x - 1.75, pad.y - 4, 3.5, 8);
        }
        // Pin-1 marker.
        ctx.beginPath();
        ctx.arc(c.x + 7, c.y + 7, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Vias: ring with a drilled centre.
    const viaAlpha = clamp01((p - 0.55) / 0.45);
    if (viaAlpha > 0) {
      ctx.globalAlpha = viaAlpha;
      ctx.fillStyle = COLORS.via;
      ctx.beginPath();
      for (const v of b.vias) {
        if (v.x > this.w + 4 || v.y > this.h + 4) continue;
        ctx.moveTo(v.x + v.r, v.y);
        ctx.arc(v.x, v.y, v.r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.fillStyle = COLORS.bg;
      ctx.beginPath();
      for (const v of b.vias) {
        if (v.x > this.w + 4 || v.y > this.h + 4) continue;
        ctx.moveTo(v.x + v.r * 0.42, v.y);
        ctx.arc(v.x, v.y, v.r * 0.42, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private tracePath(ctx: CanvasRenderingContext2D, t: Trace) {
    const pts = t.pts;
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  }

  /* ---------------------------------------------------------------- */
  /* Ambient pulses                                                    */
  /* ---------------------------------------------------------------- */

  private setupPulses(initial: boolean) {
    const count = this.mobile ? 3 : 5;
    if (initial || this.pulses.length !== count) {
      this.pulses = Array.from({ length: count }, (_, i) => ({
        trace: null,
        s: 0,
        dir: 1 as const,
        speed: 0,
        tail: 0,
        state: 'wait' as PulseState,
        // Stagger the first appearances.
        timer: 400 + i * 900,
        ringX: 0,
        ringY: 0,
      }));
    } else {
      // Routes changed: send every pulse back to waiting.
      for (const p of this.pulses) {
        p.trace = null;
        p.state = 'wait';
        p.timer = 300 + Math.random() * 1500;
      }
    }
  }

  private launch(p: Pulse) {
    if (!this.routes.length) return;
    const busy = new Set(this.pulses.map((q) => q.trace));
    let t: Trace | null = null;
    for (let i = 0; i < 8; i++) {
      const c = this.routes[Math.floor(Math.random() * this.routes.length)];
      if (!busy.has(c)) {
        t = c;
        break;
      }
    }
    if (!t) return;
    p.trace = t;
    p.dir = Math.random() < 0.5 ? 1 : -1;
    p.s = p.dir === 1 ? 0 : t.len;
    p.speed = 70 + Math.random() * 90; // px/s, staggered
    p.tail = 70 + Math.random() * 90;
    p.state = 'travel';
  }

  private stepPulses(dt: number) {
    for (const p of this.pulses) {
      if (p.state === 'wait') {
        p.timer -= dt;
        if (p.timer <= 0) this.launch(p);
        if (p.state === 'wait' && p.timer <= 0) p.timer = 500;
        continue;
      }
      if (p.state === 'ring') {
        p.timer -= dt;
        if (p.timer <= 0) {
          p.state = 'wait';
          p.trace = null;
          p.timer = 900 + Math.random() * 3200;
        }
        continue;
      }
      const t = p.trace!;
      p.s += p.dir * p.speed * (dt / 1000);
      const done = p.dir === 1 ? p.s >= t.len + p.tail * 0.15 : p.s <= -p.tail * 0.15;
      if (done) {
        pointAt(t, p.dir === 1 ? t.len : 0, this.tmp);
        p.ringX = this.tmp.x;
        p.ringY = this.tmp.y;
        p.state = 'ring';
        p.timer = RING_MS;
      }
    }
  }

  private drawPulses(ctx: CanvasRenderingContext2D) {
    ctx.lineCap = 'round';
    for (const p of this.pulses) {
      if (p.state === 'ring') {
        const k = 1 - p.timer / RING_MS;
        const r = 3 + k * 11;
        ctx.strokeStyle = `rgba(${COLORS.goldSoft}, ${(1 - k) * 0.9})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.ringX, p.ringY, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(${COLORS.gold}, ${(1 - k) * 0.85})`;
        ctx.beginPath();
        ctx.arc(p.ringX, p.ringY, 2.6, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      if (p.state !== 'travel' || !p.trace) continue;
      this.drawComet(ctx, p.trace, p.s, p.dir, p.tail);
    }
  }

  /** Comet: tapered tail along the trace + soft head. */
  private drawComet(ctx: CanvasRenderingContext2D, t: Trace, s: number, dir: 1 | -1, tail: number) {
    const STEPS = 14;
    const head = clamp(s, 0, t.len);
    let prevX = 0,
      prevY = 0;
    for (let i = 0; i <= STEPS; i++) {
      const f = i / STEPS; // 0 = tail end, 1 = head
      const pos = clamp(s - dir * tail * (1 - f), 0, t.len);
      pointAt(t, pos, this.tmp);
      if (i > 0) {
        ctx.strokeStyle = `rgba(${COLORS.gold}, ${f * f * 0.95})`;
        ctx.lineWidth = 0.8 + f * 1.2;
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(this.tmp.x, this.tmp.y);
        ctx.stroke();
      }
      prevX = this.tmp.x;
      prevY = this.tmp.y;
    }
    pointAt(t, head, this.tmp);
    const g = ctx.createRadialGradient(this.tmp.x, this.tmp.y, 0, this.tmp.x, this.tmp.y, 9);
    g.addColorStop(0, `rgba(${COLORS.goldSoft}, 1)`);
    g.addColorStop(0.35, `rgba(${COLORS.gold}, 0.45)`);
    g.addColorStop(1, `rgba(${COLORS.gold}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(this.tmp.x, this.tmp.y, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Reduced motion: a few pulses frozen mid-route, no animation. */
  private paintStaticFx() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    const ctx = this.fctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.fx.width, this.fx.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const n = Math.min(this.routes.length, this.mobile ? 2 : 4);
    for (let i = 0; i < n; i++) {
      // Deterministic picks so the static frame is stable.
      const t = this.routes[Math.floor(((i + 1) * this.routes.length) / (n + 1))];
      this.drawComet(ctx, t, t.len * 0.62, 1, 110);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Interaction layer                                                 */
  /* ---------------------------------------------------------------- */

  private drawHover(ctx: CanvasRenderingContext2D) {
    if (!this.interactive || !this.pointer.active || this.mobile) return;
    const { x, y } = this.pointer;
    const R = HOVER_RADIUS;
    const size = R * 2;
    const hc = this.hoverCanvas;
    if (hc.width !== Math.round(size * this.dpr)) {
      hc.width = Math.round(size * this.dpr);
      hc.height = Math.round(size * this.dpr);
    }
    const h = this.hctx;
    h.setTransform(1, 0, 0, 1, 0, 0);
    h.globalCompositeOperation = 'source-over';
    h.clearRect(0, 0, hc.width, hc.height);
    h.setTransform(this.dpr, 0, 0, this.dpr, -(x - R) * this.dpr, -(y - R) * this.dpr);

    // Gather traces from nearby buckets.
    const seen = new Set<Trace>();
    const c0 = Math.max(0, Math.floor((x - R) / BUCKET));
    const c1 = Math.floor((x + R) / BUCKET);
    const r0 = Math.max(0, Math.floor((y - R) / BUCKET));
    const r1 = Math.floor((y + R) / BUCKET);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const list = this.buckets.get(r * this.bucketCols + c);
        if (list) for (const t of list) seen.add(t);
      }
    }
    if (!seen.size) return;

    h.lineJoin = 'round';
    h.lineCap = 'round';
    h.lineWidth = 1.25;
    h.strokeStyle = COLORS.traceHover;
    h.beginPath();
    for (const t of seen) this.tracePath(h, t);
    h.stroke();
    h.strokeStyle = COLORS.traceHoverGold;
    h.stroke();

    // Radial falloff mask.
    h.globalCompositeOperation = 'destination-in';
    const g = h.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    h.fillStyle = g;
    h.fillRect(x - R, y - R, size, size);
    h.globalCompositeOperation = 'source-over';

    ctx.drawImage(hc, x - R, y - R, size, size);
  }

  /* ---------------------------------------------------------------- */
  /* Loop                                                              */
  /* ---------------------------------------------------------------- */

  /** Ensure the loop is running if there is anything to animate. */
  private kick() {
    if (this.raf || this.reduced) return;
    if (this.paused && this.reveal >= 1 && !this.hoverDirty) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    const dt = Math.min(64, now - this.last);
    this.last = now;

    if (this.reveal < 1 && this.revealDuration > 0) {
      this.reveal = clamp01((now - this.revealStart) / this.revealDuration);
      this.paintBase();
      if (this.reveal >= 1) {
        this.revealResolve?.();
        this.revealResolve = null;
      }
    }

    const running = !this.paused && !this.reduced;
    if (running) this.stepPulses(dt);

    if (running || this.hoverDirty) {
      const ctx = this.fctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.fx.width, this.fx.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.drawHover(ctx);
      // Pulses only after the reveal has mostly finished.
      if (this.reveal > 0.7) this.drawPulses(ctx);
      this.hoverDirty = false;
    }

    const revealing = this.reveal < 1 && this.revealDuration > 0;
    if (running || revealing) this.raf = requestAnimationFrame(this.frame);
  };
}

const RING_MS = 700;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const clamp01 = (v: number) => clamp(v, 0, 1);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
