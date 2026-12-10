/**
 * One-off: renders the PRF Decoder card loop (illustrative oscilloscope trace)
 * to public/images/projects/prf-decoder.{webm,mp4,jpg}. Not part of the build.
 *
 *   FFMPEG=/path/to/ffmpeg CHROME=google-chrome node scripts/render-prf-decoder.mjs
 *
 * 1600x1000, 30fps, 4s. Every motion is a function of phase (0..1) with period
 * 1, so frame 120 is frame 0 and the loop has no seam.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const CHROME = process.env.CHROME ?? 'google-chrome';
const OUT = 'public/images/projects/prf-decoder';
const W = 1600;
const H = 1000;
const FPS = 30;
const FRAMES = FPS * 4;
const PORT = 9344;

/** Runs in the page. */
function setup(W, H) {
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = cv.getContext('2d');
  const MONO = '"JetBrains Mono Variable"';
  const BASE = 560;
  const PEAK = 300;
  const PERIOD = 300;
  const FIRST = 200;
  const A = FIRST + PERIOD; // bracketed pulses
  const B = A + PERIOD;
  const TAU = Math.PI * 2;
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  // Pulse leading edges sit at FIRST + k * PERIOD.
  const signal = (x, p) => {
    const u = (((x - FIRST + PERIOD / 2) % PERIOD) + PERIOD) % PERIOD - PERIOD / 2;
    const pulse = smooth(-3, 3, u) * (1 - smooth(38, 50, u));
    const ring = u > 50 ? 12 * Math.exp(-(u - 50) / 14) * Math.sin((u - 50) / 5) : 0;
    const noise = 1.6 * Math.sin(x * 0.31 + TAU * 7 * p) + 1.2 * Math.sin(x * 0.73 - TAU * 11 * p);
    return BASE - pulse * (BASE - PEAK) + ring + noise;
  };

  const text = (s, x, y, size, color, align = 'left', weight = 500) => {
    g.font = `${weight} ${size}px ${MONO}`;
    g.textAlign = align;
    g.fillStyle = color;
    g.fillText(s, x, y);
  };

  window.draw = (p) => {
    p %= 1;
    g.globalAlpha = 1;
    g.shadowBlur = 0;
    g.fillStyle = '#0b0b0e';
    g.fillRect(0, 0, W, H);

    // Graticule
    g.lineWidth = 1;
    for (let x = 0; x <= W; x += 100) {
      g.strokeStyle = x === 800 ? '#2a2a31' : '#1a1a20';
      g.beginPath();
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, H);
      g.stroke();
    }
    for (let y = 60; y <= H; y += 100) {
      g.strokeStyle = y === 460 ? '#2a2a31' : '#1a1a20';
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(W, y + 0.5);
      g.stroke();
    }
    g.strokeStyle = '#2a2a31';
    g.beginPath();
    for (let x = 0; x <= W; x += 20) {
      g.moveTo(x + 0.5, 455);
      g.lineTo(x + 0.5, 466);
    }
    g.stroke();

    // Trace: dim at rest, brightest just behind the sweep.
    const span = W + 120;
    const head = -60 + p * span;
    const STEP = 4;
    g.lineJoin = g.lineCap = 'round';
    for (const [width, color, lo, hi] of [
      [14, '#c9a24a', 0.03, 0.16],
      [4, '#e6c77a', 0.42, 0.58],
    ]) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.lineCap = 'butt';
      for (let x = 0; x < W; x += STEP) {
        const age = ((((head - x) / span) % 1) + 1) % 1;
        g.globalAlpha = lo + hi * Math.exp(-4.5 * age);
        g.beginPath();
        g.moveTo(x, signal(x, p));
        for (let k = 1; k <= STEP; k++) g.lineTo(x + k, signal(x + k, p));
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = '#f6e7b8';
    g.shadowColor = '#e6c77a';
    g.shadowBlur = 28;
    g.beginPath();
    g.arc(head, signal(head, p), 7, 0, TAU);
    g.fill();
    g.shadowBlur = 0;

    // Locks once the sweep has crossed both pulses; holds across the loop point.
    const pB = (B + 60) / span;
    const pA = (A + 60) / span;
    const lock = p > pA ? smooth(pB, pB + 0.06, p) : 1 - smooth(pA - 0.08, pA - 0.02, p);

    // Copper Δt bracket
    const y = 246;
    const grow = ((B - A) / 2) * lock;
    const mid = (A + B) / 2;
    g.globalAlpha = lock;
    g.strokeStyle = '#d08c5b';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(mid - grow, y);
    g.lineTo(mid + grow, y);
    for (const x of [mid - grow, mid + grow]) {
      g.moveTo(x, y - 14);
      g.lineTo(x, y + 30);
    }
    g.stroke();
    text('Δt 50.0 ms', mid, y - 30, 36, '#d08c5b', 'center');

    // Readout (PRF = 1 / Δt)
    g.globalAlpha = 1;
    text('ILLUSTRATION', 1500, 104, 28, '#8e929b', 'right');
    text('PRF', 1170, 196, 36, '#b8964f', 'right');
    g.globalAlpha = lock;
    text('20.0 Hz', 1500, 196, 68, '#f5f5f7', 'right', 600);
    g.globalAlpha = (1 - lock) * 0.5;
    text('--.- Hz', 1500, 196, 68, '#8e929b', 'right', 600);
    g.globalAlpha = 1;
    return cv.toDataURL('image/png');
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'prf-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${tmp}/profile`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });

try {
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    target = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => undefined);
  }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  const pending = new Map();
  let id = 0;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    pending.get(m.id)?.(m);
    pending.delete(m.id);
  };
  const evaluate = async (expression) => {
    const m = await new Promise((r) => {
      pending.set(++id, r);
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    if (m.error || m.result.exceptionDetails) throw new Error(JSON.stringify(m.error ?? m.result.exceptionDetails));
    return m.result.result.value;
  };

  // Latin covers everything but Δ, which lives in the Greek subset.
  const dir = 'node_modules/@fontsource-variable/jetbrains-mono/files';
  for (const subset of ['latin', 'greek']) {
    const font = await fs.readFile(`${dir}/jetbrains-mono-${subset}-wght-normal.woff2`, 'base64');
    const range = subset === 'greek' ? 'U+0370-03FF' : 'U+0000-00FF';
    await evaluate(`new FontFace('JetBrains Mono Variable', 'url(data:font/woff2;base64,${font})', { weight: '100 800', unicodeRange: '${range}' }).load().then((f) => { document.fonts.add(f); })`);
  }
  await evaluate(`(${setup})(${W}, ${H})`);

  const frame = async (i) => Buffer.from((await evaluate(`draw(${i} / ${FRAMES})`)).split(',')[1], 'base64');
  const first = await frame(0);
  for (let i = 0; i < FRAMES; i++) await fs.writeFile(`${tmp}/${String(i).padStart(3, '0')}.png`, await frame(i));
  console.log('Frame 120 identical to frame 0:', first.equals(await frame(FRAMES)));

  const run = (args) => {
    const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 2 ** 30 });
    if (r.status !== 0) throw new Error(r.error?.message ?? r.stderr.toString());
    return r.stdout;
  };
  const input = ['-framerate', String(FPS), '-i', `${tmp}/%03d.png`];
  const colour = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an'];
  run([...input, ...colour, '-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-row-mt', '1', `${OUT}.webm`]);
  run([...input, ...colour, '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-movflags', '+faststart', `${OUT}.mp4`]);
  await sharp(first).jpeg({ quality: 85, mozjpeg: true }).toFile(`${OUT}.jpg`);

  // Seam check on the encoded files: the last→first change must look like any other.
  for (const ext of ['webm', 'mp4']) {
    const raw = run(['-i', `${OUT}.${ext}`, '-vf', 'scale=400:250', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
    const n = raw.length / 100000;
    const diff = (a, b) => {
      let s = 0;
      for (let i = 0; i < 100000; i++) s += Math.abs(raw[a * 100000 + i] - raw[b * 100000 + i]);
      return s / 100000;
    };
    const steps = Array.from({ length: n - 1 }, (_, i) => diff(i, i + 1)).sort((a, b) => a - b);
    console.log(`${ext}: ${n} frames; mean change at seam ${diff(n - 1, 0).toFixed(3)}, between frames median ${steps[n >> 1].toFixed(3)}, max ${steps.at(-1).toFixed(3)} (0-255)`);
  }
  for (const ext of ['webm', 'mp4', 'jpg']) console.log(`prf-decoder.${ext}`, ((await fs.stat(`${OUT}.${ext}`)).size / 1024).toFixed(1), 'KB');
} finally {
  const gone = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await gone;
  await fs.rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(0);
