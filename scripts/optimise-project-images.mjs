/**
 * One-off: crops the originals in assets-src/ (git-ignored) and writes
 * fallback + .webp + .avif versions to public/images/projects/ and, for the
 * /about timeline, public/images/timeline/.
 * Not part of the build. Run from the project root:
 *
 *   node scripts/optimise-project-images.mjs
 *
 * If a crop changes, update the image's width/height in src/data/projects.ts
 * or src/data/about.ts.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SRC = 'assets-src';
const OUT = 'public/images';
const MAX_WIDTH = 1920;

/** Crops are in source pixels. */
const projects = [
  { file: 'terrain-scout.jpg' },
  // White screenshot border.
  { file: 'namo-rover.png', crop: { left: 9, top: 3, width: 767, height: 595 } },
  // Cuts both gallery arrows, then the left side, so the display, Pi and headset lead.
  { file: 'sparc.png', crop: { left: 330, top: 8, width: 638, height: 676 } },
  // Head to cane tip needs the full height, so 3:4 is the full width. The app's
  // like/comment counters sit on plain floor: filled from the pixels either side.
  {
    file: 'drishti-guide.jpeg',
    crop: { left: 0, top: 0, width: 609, height: 812 },
    fill: [
      { left: 550, top: 650, width: 44, height: 66 },
      { left: 550, top: 738, width: 44, height: 66 },
    ],
  },
  // App only: no browser tabs, address bar or dock. Full width keeps the ROV
  // panel, which a 16:10 crop of the remaining height would cut off.
  { file: 'trident.png', crop: { left: 0, top: 93, width: 1386, height: 740 } },
  { file: 'trident-analytics.png', crop: { left: 0, top: 93, width: 1386, height: 740 } },
  { file: 'trident-alt.png', crop: { left: 101, top: 93, width: 1184, height: 740 } },
  // PCB viewer screenshot: grey/blue window frame on every side.
  { file: 'prf-decoder.png', crop: { left: 32, top: 8, width: 932, height: 730 } },
];

/** Named after the timeline entry ids; the fallback is always .jpg. */
const timeline = [
  // Rounded screenshot corners.
  { file: 'vit.png', crop: { left: 8, top: 8, width: 716, height: 462 } },
  // Gallery arrows, left and right.
  { file: 'terrain-scout.png', crop: { left: 64, top: 0, width: 896, height: 600 } },
  // Torn-paper edge on the left.
  { file: 'namo-nirvana.png', crop: { left: 27, top: 0, width: 720, height: 343 } },
  { file: 'drdo.png', crop: { left: 2, top: 0, width: 470, height: 284 } },
  // Gallery arrows, left and right.
  { file: 'sih-2025.png', crop: { left: 63, top: 77, width: 898, height: 599 } },
  { file: 'national-plastic.png' },
];

const images = [
  ...projects.map((i) => ({ ...i, src: i.file, dir: 'projects' })),
  ...timeline.map((i) => ({ ...i, src: `timeline/${i.file}`, dir: 'timeline', fallbackExt: '.jpg' })),
];

/** Replaces each box, row by row, with a blend from its left edge to its right. */
async function fillBoxes(file, boxes) {
  const { data, info } = await sharp(file).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x, y, c) => (y * info.width + x) * 3 + c;
  const edge = (x, y, c) => {
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += data[at(x + dx, y + dy, c)];
    return sum / 9;
  };
  for (const { left, top, width, height } of boxes) {
    for (let y = top; y < top + height; y++) {
      for (let c = 0; c < 3; c++) {
        const a = edge(left - 2, y, c);
        const b = edge(left + width + 1, y, c);
        for (let x = 0; x < width; x++) data[at(left + x, y, c)] = Math.round(a + ((b - a) * (x + 0.5)) / width);
      }
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
}

const rows = [];

for (const { src, dir, crop, fill, fallbackExt } of images) {
  const { name, ext: srcExt } = path.parse(src);
  const ext = fallbackExt ?? srcExt;
  await fs.mkdir(path.join(OUT, dir), { recursive: true });
  let base = fill ? await fillBoxes(path.join(SRC, src), fill) : sharp(path.join(SRC, src)).rotate();
  if (dir === 'timeline') base = base.flatten({ background: '#fff' });
  if (crop) base = base.extract(crop);
  base = base.resize({ width: MAX_WIDTH, withoutEnlargement: true });

  const fallback = ext === '.png' ? base.clone().removeAlpha().png({ compressionLevel: 9 }) : base.clone().jpeg({ quality: 85, mozjpeg: true });
  const outputs = [
    [ext, fallback],
    ['.webp', base.clone().webp({ quality: 82 })],
    ['.avif', base.clone().avif({ quality: 55 })],
  ];
  for (const [outExt, pipeline] of outputs) {
    const info = await pipeline.toFile(path.join(OUT, dir, name + outExt));
    rows.push({ file: `${dir}/${name}${outExt}`, size: `${info.width}x${info.height}`, KB: +(info.size / 1024).toFixed(1) });
  }
}

console.table(rows);
