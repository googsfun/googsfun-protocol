import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const root = join(fileURLToPath(import.meta.url), '..', '..');

export function readTokens() {
  const css = readFileSync(join(root, 'src', 'tokens.css'), 'utf8');
  return Object.fromEntries([...css.matchAll(/(--c-[\w-]+):\s*(#[0-9a-f]{6})\b/g)].map(m => [m[1], m[2]]));
}

export function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
