/**
 * Deterministic PCB trace generator.
 *
 * Traces are routed on a square grid at 0°, 45° and 90° only, with vias at
 * their ends. Three kinds of routing are mixed for a believable board:
 *   - single traces wandering with 45°/90° bends
 *   - parallel buses (miter-offset copies of a leader path)
 *   - IC footprints whose pins fan out into traces
 *
 * Output is a plain data structure; rendering lives in pcb-renderer.ts.
 */

export interface Trace {
  /** Flat [x0, y0, x1, y1, ...] polyline in board pixels. */
  pts: Float32Array;
  /** Cumulative length at each vertex (cum[0] = 0). */
  cum: Float32Array;
  len: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Draw-in delay in [0, 1], used for the load reveal. */
  delay: number;
}

export interface Via {
  x: number;
  y: number;
  r: number;
}

export interface Chip {
  x: number;
  y: number;
  w: number;
  h: number;
  pads: { x: number; y: number; horizontal: boolean }[];
}

export interface Board {
  width: number;
  height: number;
  pitch: number;
  traces: Trace[];
  vias: Via[];
  chips: Chip[];
}

export interface BoardOptions {
  width: number;
  height: number;
  seed?: number;
  /** Grid pitch in px. */
  pitch?: number;
  /** Routing attempts per grid cell. ~0.02 desktop, ~0.012 mobile. */
  density?: number;
  /** Number of IC footprints per million px². */
  chipsPerMpx?: number;
}

/* ------------------------------------------------------------------ */
/* Seeded RNG                                                          */
/* ------------------------------------------------------------------ */

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = ReturnType<typeof mulberry32>;
const randInt = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

/* ------------------------------------------------------------------ */
/* Directions: index 0..7, 45° apart, clockwise from +x (screen space). */
/* ------------------------------------------------------------------ */

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];
const rot = (d: number, steps: number) => (((d + steps) % 8) + 8) % 8;

/* ------------------------------------------------------------------ */
/* Occupancy grid                                                      */
/* ------------------------------------------------------------------ */

class Grid {
  readonly cols: number;
  readonly rows: number;
  private cells: Uint8Array;

  constructor(
    width: number,
    height: number,
    readonly pitch: number,
  ) {
    this.cols = Math.ceil(width / pitch) + 1;
    this.rows = Math.ceil(height / pitch) + 1;
    this.cells = new Uint8Array(this.cols * this.rows);
  }

  private idx(x: number, y: number) {
    const c = Math.round(x / this.pitch);
    const r = Math.round(y / this.pitch);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  /** True if every sample along the segment is in bounds and free. */
  segmentFree(x0: number, y0: number, x1: number, y1: number, skipFirst = false) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (this.pitch * 0.5)));
    for (let i = skipFirst ? 1 : 0; i <= steps; i++) {
      const t = i / steps;
      const k = this.idx(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      if (k < 0 || this.cells[k]) return false;
    }
    return true;
  }

  markSegment(x0: number, y0: number, x1: number, y1: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (this.pitch * 0.5)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const k = this.idx(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      if (k >= 0) this.cells[k] = 1;
    }
  }

  markRect(x: number, y: number, w: number, h: number) {
    for (let yy = y; yy <= y + h; yy += this.pitch) {
      for (let xx = x; xx <= x + w; xx += this.pitch) {
        const k = this.idx(xx, yy);
        if (k >= 0) this.cells[k] = 1;
      }
    }
  }

  rectFree(x: number, y: number, w: number, h: number) {
    for (let yy = y; yy <= y + h; yy += this.pitch) {
      for (let xx = x; xx <= x + w; xx += this.pitch) {
        const k = this.idx(xx, yy);
        if (k < 0 || this.cells[k]) return false;
      }
    }
    return true;
  }
}

/* ------------------------------------------------------------------ */
/* Path walking                                                        */
/* ------------------------------------------------------------------ */

interface WalkOptions {
  minSeg: number;
  maxSeg: number;
  minSegments: number;
  maxSegments: number;
  /** Probability that a bend is 90° rather than 45°. */
  rightAngleChance: number;
}

/**
 * Walk a path from (x, y) heading in direction `dir`. Bends stay within ±90°
 * of the starting heading so the path is monotone and cannot cross itself.
 * Returns the vertex list (grid-aligned) or null if too short.
 */
function walk(
  rng: Rng,
  grid: Grid,
  x: number,
  y: number,
  dir: number,
  o: WalkOptions,
  firstSegMin = o.minSeg,
): number[] | null {
  const p = grid.pitch;
  const pts = [x, y];
  const segments = randInt(rng, o.minSegments, o.maxSegments);
  let heading = dir;
  let turn = 0; // cumulative bend in 45° units, clamped to [-2, 2]
  let cx = x;
  let cy = y;
  let total = 0;

  for (let s = 0; s < segments; s++) {
    if (s > 0) {
      const mag = rng() < o.rightAngleChance ? 2 : 1;
      let delta = rng() < 0.5 ? -mag : mag;
      if (Math.abs(turn + delta) > 2) delta = -delta;
      if (Math.abs(turn + delta) > 2) delta = Math.sign(delta);
      turn += delta;
      heading = rot(dir, turn);
    }
    const [dx, dy] = DIRS[heading];
    const want = randInt(rng, s === 0 ? firstSegMin : o.minSeg, o.maxSeg);
    // Advance cell by cell so a blocked route truncates rather than aborts.
    let n = 0;
    while (n < want && grid.segmentFree(cx + dx * p * n, cy + dy * p * n, cx + dx * p * (n + 1), cy + dy * p * (n + 1), true)) {
      n++;
    }
    if (n === 0) break;
    cx += dx * p * n;
    cy += dy * p * n;
    total += n;
    pts.push(cx, cy);
    if (n < want) break; // hit something: end here
  }

  if (pts.length < 4 || total < o.minSeg * 2) return null;
  return pts;
}

/** Offset a polyline by `d` px along its left normal, mitred at corners. */
function offsetPolyline(pts: number[], d: number): number[] {
  const n = pts.length / 2;
  const normals: [number, number][] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i * 2 + 2] - pts[i * 2];
    const dy = pts[i * 2 + 3] - pts[i * 2 + 1];
    const l = Math.hypot(dx, dy) || 1;
    normals.push([-dy / l, dx / l]);
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = normals[Math.max(0, i - 1)];
    const b = normals[Math.min(normals.length - 1, i)];
    let mx = a[0] + b[0];
    let my = a[1] + b[1];
    const ml = Math.hypot(mx, my) || 1;
    mx /= ml;
    my /= ml;
    const scale = d / Math.max(0.35, mx * b[0] + my * b[1]);
    out.push(pts[i * 2] + mx * scale, pts[i * 2 + 1] + my * scale);
  }
  return out;
}

function pathFree(grid: Grid, pts: number[]) {
  for (let i = 0; i < pts.length - 2; i += 2) {
    if (!grid.segmentFree(pts[i], pts[i + 1], pts[i + 2], pts[i + 3])) return false;
  }
  return true;
}

function markPath(grid: Grid, pts: number[]) {
  for (let i = 0; i < pts.length - 2; i += 2) grid.markSegment(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
}

function toTrace(pts: number[], boardW: number): Trace {
  const n = pts.length / 2;
  const cum = new Float32Array(n);
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2];
    const y = pts[i * 2 + 1];
    if (i > 0) cum[i] = cum[i - 1] + Math.hypot(x - pts[i * 2 - 2], y - pts[i * 2 - 1]);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return {
    pts: Float32Array.from(pts),
    cum,
    len: cum[n - 1],
    minX,
    minY,
    maxX,
    maxY,
    // Reveal sweeps left → right with a little jitter.
    delay: Math.min(0.6, Math.max(0, (minX / Math.max(1, boardW)) * 0.55 + ((pts[1] * 7) % 13) / 260)),
  };
}

/* ------------------------------------------------------------------ */
/* Board                                                               */
/* ------------------------------------------------------------------ */

export function generateBoard(opts: BoardOptions): Board {
  const { width, height, seed = 0x0a4b5c1d, pitch = 16, density = 0.02, chipsPerMpx = 0.9 } = opts;
  const rng = mulberry32(seed);
  const grid = new Grid(width, height, pitch);
  const traces: Trace[] = [];
  const vias: Via[] = [];
  const chips: Chip[] = [];
  const margin = pitch * 2;

  const snap = (v: number) => Math.round(v / pitch) * pitch;
  const addTrace = (pts: number[], viaStart = true, viaEnd = true) => {
    markPath(grid, pts);
    traces.push(toTrace(pts, width));
    const last = pts.length - 2;
    if (viaStart) vias.push({ x: pts[0], y: pts[1], r: 2.6 });
    if (viaEnd) vias.push({ x: pts[last], y: pts[last + 1], r: rng() < 0.18 ? 3.6 : 2.6 });
  };

  /* --- IC footprints with fan-out ---------------------------------- */
  const chipCount = Math.max(1, Math.round(((width * height) / 1e6) * chipsPerMpx));
  for (let c = 0, tries = 0; c < chipCount && tries < chipCount * 12; tries++) {
    const wCells = randInt(rng, 3, 7);
    const hCells = randInt(rng, 3, 7);
    const w = wCells * pitch;
    const h = hCells * pitch;
    const x = snap(margin * 3 + rng() * (width - w - margin * 6));
    const y = snap(margin * 3 + rng() * (height - h - margin * 6));
    if (!grid.rectFree(x - pitch * 2, y - pitch * 2, w + pitch * 4, h + pitch * 4)) continue;
    grid.markRect(x - pitch, y - pitch, w + pitch * 2, h + pitch * 2);

    const chip: Chip = { x, y, w, h, pads: [] };
    // Pins on all four sides; dir = outward heading.
    const sides: { px: number; py: number; dir: number; horizontal: boolean }[] = [];
    for (let i = 1; i < wCells; i++) {
      sides.push({ px: x + i * pitch, py: y - pitch, dir: 6, horizontal: false });
      sides.push({ px: x + i * pitch, py: y + h + pitch, dir: 2, horizontal: false });
    }
    for (let i = 1; i < hCells; i++) {
      sides.push({ px: x - pitch, py: y + i * pitch, dir: 4, horizontal: true });
      sides.push({ px: x + w + pitch, py: y + i * pitch, dir: 0, horizontal: true });
    }
    for (const s of sides) {
      chip.pads.push({ x: s.px, y: s.py, horizontal: s.horizontal });
      if (rng() > 0.72) continue;
      const pts = walk(
        rng,
        grid,
        s.px,
        s.py,
        s.dir,
        { minSeg: 2, maxSeg: 14, minSegments: 2, maxSegments: 5, rightAngleChance: 0.15 },
        2,
      );
      if (pts) addTrace(pts, false, true);
    }
    chips.push(chip);
    c++;
  }

  /* --- Buses and single traces ------------------------------------- */
  const attempts = Math.round(grid.cols * grid.rows * density);
  for (let a = 0; a < attempts; a++) {
    const x = snap(margin + rng() * (width - margin * 2));
    const y = snap(margin + rng() * (height - margin * 2));
    if (!grid.segmentFree(x, y, x, y)) continue;
    // Orthogonal starts are more common on real boards.
    const dir = rng() < 0.7 ? randInt(rng, 0, 3) * 2 : randInt(rng, 0, 3) * 2 + 1;

    if (rng() < 0.28) {
      // Bus: a leader with 2–4 parallel lanes, one pitch apart.
      const leader = walk(rng, grid, x, y, dir, {
        minSeg: 4,
        maxSeg: 22,
        minSegments: 2,
        maxSegments: 5,
        rightAngleChance: 0.1,
      });
      if (!leader) continue;
      const lanes = randInt(rng, 2, 4);
      const side = rng() < 0.5 ? 1 : -1;
      const paths = [leader];
      for (let k = 1; k <= lanes; k++) {
        const lane = offsetPolyline(leader, side * k * pitch);
        if (!pathFree(grid, lane)) break;
        paths.push(lane);
      }
      if (paths.length < 2) {
        addTrace(leader);
        continue;
      }
      // Mark everything before adding so lanes don't block each other.
      for (const pth of paths) addTrace(pth);
    } else {
      const pts = walk(rng, grid, x, y, dir, {
        minSeg: 2,
        maxSeg: 16,
        minSegments: 1,
        maxSegments: 5,
        rightAngleChance: 0.2,
      });
      if (pts) addTrace(pts, true, rng() < 0.85);
    }
  }

  return { width, height, pitch, traces, vias, chips };
}

/* ------------------------------------------------------------------ */
/* Geometry helpers for pulses                                         */
/* ------------------------------------------------------------------ */

/** Point at distance `s` along a trace (clamped). Writes into `out`. */
export function pointAt(t: Trace, s: number, out: { x: number; y: number }) {
  const n = t.cum.length;
  if (s <= 0) {
    out.x = t.pts[0];
    out.y = t.pts[1];
    return out;
  }
  if (s >= t.len) {
    out.x = t.pts[(n - 1) * 2];
    out.y = t.pts[(n - 1) * 2 + 1];
    return out;
  }
  let lo = 0,
    hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t.cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const seg = t.cum[hi] - t.cum[lo] || 1;
  const f = (s - t.cum[lo]) / seg;
  out.x = t.pts[lo * 2] + (t.pts[hi * 2] - t.pts[lo * 2]) * f;
  out.y = t.pts[lo * 2 + 1] + (t.pts[hi * 2 + 1] - t.pts[lo * 2 + 1]) * f;
  return out;
}
