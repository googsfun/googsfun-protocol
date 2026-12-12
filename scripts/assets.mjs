// Makes metadata-free copies of the brand logo and traces the favicon from them.
// Needs the local brand/ folder; its output in src/assets/ is what the build uses.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import sharp from 'sharp';
import { readTokens } from './lib.mjs';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const out = join(root, 'src', 'assets');
mkdirSync(out, { recursive: true });

const wordmarkSource = join(root, 'brand', 'LOGO GOOGS PNG...png'); // RGBA, transparent pixels are pure black
const squareSource = join(root, 'brand', 'LOGO GOOGS PNG.png');     // RGBA, opaque green square

const { data, info } = await sharp(readFileSync(wordmarkSource)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
let x0 = info.width, x1 = 0, y0 = info.height, y1 = 0;
for (let y = 0; y < info.height; y++) {
  for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] > 8) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
}
const box = { left: x0 - 4, top: y0 - 4, width: x1 - x0 + 9, height: y1 - y0 + 9 };

// sharp premultiplies alpha around resize, so the black behind transparent pixels cannot fringe the edges.
// It also drops EXIF, XMP and ICC unless asked to keep them.
const crop = () => sharp(readFileSync(wordmarkSource)).extract(box);
await crop().resize({ width: 960 }).png({ compressionLevel: 9 }).toFile(join(out, 'logo.png'));
await crop().resize({ width: 320 }).png({ compressionLevel: 9 }).toFile(join(out, 'logo-small.png'));
await sharp(readFileSync(squareSource)).resize(1200, 1200).flatten().png({ compressionLevel: 9 }).toFile(join(out, 'share.png'));

// Favicon: first glyph of the stripped wordmark, sampled onto a 32x32 pixel grid.
const logo = await sharp(join(out, 'logo.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = logo.info.width, H = logo.info.height;
const columnHasInk = x => { for (let y = 0; y < H; y++) if (logo.data[(y * W + x) * 4 + 3] > 96) return true; return false; };
let gx0 = 0; while (!columnHasInk(gx0)) gx0++;
let gx1 = gx0; while (gx1 < W && columnHasInk(gx1)) gx1++;
let gy0 = H, gy1 = 0;
for (let y = 0; y < H; y++) for (let x = gx0; x < gx1; x++) if (logo.data[(y * W + x) * 4 + 3] > 96) { gy0 = Math.min(gy0, y); gy1 = Math.max(gy1, y); }

const glyph = await sharp(join(out, 'logo.png'))
  .extract({ left: gx0, top: gy0, width: gx1 - gx0, height: gy1 - gy0 + 1 })
  .resize({ width: 26, height: 26, fit: 'inside' })
  .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const offX = Math.floor((32 - glyph.info.width) / 2), offY = Math.floor((32 - glyph.info.height) / 2);
const layers = { 1: '', 0.55: '' };
for (let y = 0; y < glyph.info.height; y++) {
  let x = 0;
  while (x < glyph.info.width) {
    const level = a => (a >= 160 ? 1 : a >= 70 ? 0.55 : 0);
    const at = i => level(glyph.data[(y * glyph.info.width + i) * 4 + 3]);
    const l = at(x);
    let end = x + 1; while (end < glyph.info.width && at(end) === l) end++;
    if (l) layers[l] += `M${x + offX} ${y + offY}h${end - x}v1h-${end - x}z`;
    x = end;
  }
}
const t = readTokens();
writeFileSync(join(out, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" shape-rendering="crispEdges">` +
  `<rect width="32" height="32" rx="6" fill="${t['--c-green']}"/>` +
  `<path fill="${t['--c-yellow']}" d="${layers[1]}"/>` +
  `<path fill="${t['--c-yellow']}" fill-opacity=".55" d="${layers[0.55]}"/></svg>\n`);

console.log('crop box', box, '| favicon glyph', glyph.info.width + 'x' + glyph.info.height);
