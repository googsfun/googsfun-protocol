// Assembles one copy of the site from src/ and a register file.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, readTokens } from './lib.mjs';
import { render } from './render.mjs';

const FONTS = [
  ['poppins', 'Poppins', [400, 500, 600, 700]],
  ['barlow-condensed', 'Barlow Condensed', [700]],
];
// Listed one by one so nothing else can slip into the published folder.
const ASSETS = ['logo.png', 'logo-small.png', 'share.png', 'favicon.svg'];

export async function buildSite({ outDir, registerPath }) {
  const out = resolve(outDir);
  if (relative(root, out).startsWith('..') || out === root) throw new Error(`refusing to write to ${out}`);
  const src = join(root, 'src');
  // Cache-busting query lets one process load several register variants.
  const mod = await import(`${pathToFileURL(registerPath).href}?v=${Math.random()}`);

  rmSync(out, { recursive: true, force: true });
  for (const dir of ['js', 'assets', 'fonts']) mkdirSync(join(out, dir), { recursive: true });

  const template = readFileSync(join(src, 'index.html'), 'utf8');
  writeFileSync(join(out, 'index.html'), render(template, mod.register, mod, readTokens()['--c-green']));
  copyFileSync(registerPath, join(out, 'register.js'));
  copyFileSync(join(src, 'tokens.css'), join(out, 'tokens.css'));
  copyFileSync(join(src, 'styles.css'), join(out, 'styles.css'));
  for (const file of readdirSync(join(src, 'js'))) copyFileSync(join(src, 'js', file), join(out, 'js', file));
  for (const file of ASSETS) copyFileSync(join(src, 'assets', file), join(out, 'assets', file));

  let css = '';
  for (const [pkg, family, weights] of FONTS) {
    const base = join(root, 'node_modules', '@fontsource', pkg);
    for (const w of weights) {
      copyFileSync(join(base, 'files', `${pkg}-latin-${w}-normal.woff2`), join(out, 'fonts', `${pkg}-${w}.woff2`));
      css += `@font-face { font-family: "${family}"; font-style: normal; font-weight: ${w}; font-display: swap; src: url("${pkg}-${w}.woff2") format("woff2"); }\n`;
    }
    copyFileSync(join(base, 'LICENSE'), join(out, 'fonts', `${pkg}-LICENSE.txt`));
  }
  writeFileSync(join(out, 'fonts', 'fonts.css'), css);
  return mod;
}
