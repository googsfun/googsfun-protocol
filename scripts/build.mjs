// npm run build: write dist/, run every gate on it, then prove each register branch.
import { join } from 'node:path';
import { root } from './lib.mjs';
import { buildSite } from './build-site.mjs';
import { runGates } from './gates.mjs';
import { prove } from './prove.mjs';

const dir = join(root, 'dist');
const mod = await buildSite({ outDir: dir, registerPath: join(root, 'src', 'register.js') });
console.log(`built dist/ (contract: ${mod.register.ca.state}, X: ${mod.register.x.state}, GitHub: ${mod.register.github.state})\n`);

const results = runGates({ dir, reg: mod.register, helpers: mod });
console.log('gates on dist/');
for (const r of results) {
  console.log(`  ${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.note ? ` (${r.note})` : ''}`);
  for (const p of r.problems) console.log(`       ${p}`);
}
const passed = results.filter(r => r.ok).length;
console.log(`\n${passed}/${results.length} gates passed\n\nbranch and mutation proof`);
const proofFailures = await prove();
console.log(proofFailures ? `\n${proofFailures} proof checks failed` : '\nall proof checks passed');
process.exitCode = passed === results.length && !proofFailures ? 0 : 1;
