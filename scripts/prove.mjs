// Builds the site under each register state, then breaks copies on purpose to show the gates notice.
// Overrides are appended to whatever src/register.js currently says, so they work in any state.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib.mjs';
import { buildSite } from './build-site.mjs';
import { runGates } from './gates.mjs';

const work = join(root, '.internal', 'prove');
const TEST_CA = 'So11111111111111111111111111111111111111112'; // wrapped SOL, used only in these throwaway builds

const records = state => {
  const on = state !== 'absent';
  return {
    ca: { state, value: on ? TEST_CA : null },
    x: { state, url: on ? 'https://x.com/googs_fixture' : null },
    github: { state, url: on ? 'https://github.com/googs-fixture/site' : null },
  };
};

const SITE_GATES = ['register-shape', 'social-links', 'contract-slot', 'address-scan', 'references-exist', 'logo-in-dist',
  'image-metadata', 'no-originals', 'no-dates', 'original-copy', 'modest-claims', 'official-icons', 'motion-and-layout', 'animations'];

export async function prove() {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  const base = readFileSync(join(root, 'src', 'register.js'), 'utf8');
  let failed = 0;
  const report = (ok, text) => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); };
  const built = {};

  for (const state of ['absent', 'stated', 'unconfirmed']) {
    const registerPath = join(work, `register-${state}.mjs`);
    const overrides = Object.entries(records(state)).map(([k, v]) => `Object.assign(register.${k}, ${JSON.stringify(v)});`).join('\n');
    writeFileSync(registerPath, `${base}\n${overrides}\n`);
    const outDir = join(work, state);
    const mod = await buildSite({ outDir, registerPath });
    const results = runGates({ dir: outDir, reg: mod.register, helpers: mod }, SITE_GATES);
    const bad = results.filter(r => !r.ok);
    report(!bad.length, `branch ${state}: ${results.length - bad.length}/${results.length} gates`);
    for (const r of bad) for (const p of r.problems) console.log(`       ${r.name}: ${p}`);
    const html = readFileSync(join(outDir, 'index.html'), 'utf8');
    const live = state === 'stated';
    report(html.includes(TEST_CA) === live, `branch ${state}: address ${live ? 'shown' : 'not shown'}`);
    report(/<a [^>]*data-social="x"/.test(html) === live && /<a [^>]*data-social="github"/.test(html) === live, `branch ${state}: social icons ${live ? 'linked' : 'inert'}`);
    built[state] = { outDir, mod };
  }

  // Each mutation anchors on markup that exists whatever the register says.
  const edit = (dir, file, change) => writeFileSync(join(dir, file), change(readFileSync(join(dir, file), 'utf8')));
  const mutations = [
    ['href forced onto an inert icon', 'absent', 'social-links', d => edit(d, 'index.html', h => h.replace('data-social="x"', 'data-social="x" href="https://x.com/someone"'))],
    ['contract slot force-enabled', 'absent', 'contract-slot', d => edit(d, 'index.html', h => h.replace(/(<button[^>]*id="ca"[^>]*?)\sdisabled/, '$1'))],
    ['stranger address injected', 'stated', 'address-scan', d => edit(d, 'index.html', h => h.replace('</body>', '<p>7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU</p></body>'))],
    ['logo deleted', 'absent', 'logo-in-dist', d => rmSync(join(d, 'assets', 'logo.png'))],
    ['broken script path', 'absent', 'references-exist', d => edit(d, 'index.html', h => h.replace('js/app.js', 'js/gone.js'))],
    ['date added to page', 'absent', 'no-dates', d => edit(d, 'index.html', h => h.replace('</body>', '<p>As of 2031</p></body>'))],
    ['animation detached from its element', 'absent', 'animations', d => edit(d, 'styles.css', c => c.replace('animation: rise', 'animation: none-such'))],
    ['icon path altered', 'absent', 'official-icons', d => edit(d, 'index.html', h => h.replace('M714.163', 'M714.000'))],
  ];
  for (const [label, state, gate, sabotage] of mutations) {
    const dir = join(work, 'mutant');
    rmSync(dir, { recursive: true, force: true });
    cpSync(built[state].outDir, dir, { recursive: true });
    sabotage(dir);
    const [result] = runGates({ dir, reg: built[state].mod.register, helpers: built[state].mod }, [gate]);
    report(!result.ok, `mutation caught by ${gate}: ${label}`);
  }
  rmSync(join(work, 'mutant'), { recursive: true, force: true });
  return failed;
}
