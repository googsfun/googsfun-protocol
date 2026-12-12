// Checks run against a built folder. Each gate returns a list of problems; empty means pass.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, relative, extname, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { root, walk, readTokens } from './lib.mjs';

const read = p => readFileSync(p, 'utf8');
const textFiles = dir => walk(dir).filter(p => ['.html', '.js', '.css', '.svg', '.json'].includes(extname(p)));
const rel = p => relative(root, p).replaceAll('\\', '/');

/** Human-readable strings: HTML text and labels, plus JS string literals that contain a space. */
function visibleStrings(dir) {
  const html = read(join(dir, 'index.html'))
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '\n')
    .replace(/<meta name="viewport"[^>]*>/g, '\n'); // browser syntax, not copy
  const out = [];
  for (const m of html.matchAll(/\s(?:alt|aria-label|title|content)="([^"]*)"/g)) out.push(m[1]);
  out.push(...html.replace(/<[^>]*>/g, '\n').split('\n'));
  for (const file of [join(dir, 'register.js'), ...walk(join(dir, 'js'))]) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
      const s = m[1] ?? m[2] ?? m[3];
      if (/^[#.\[]/.test(s)) continue; // CSS selectors
      if (/[A-Za-z] [A-Za-z]/.test(s) || /^[A-Z][a-z]+$/.test(s)) out.push(s);
    }
  }
  return out.map(s => s.replace(/&amp;/g, '&').trim()).filter(Boolean);
}

// Everyday wording any two sites about this subject would share. Everything else must differ.
export const COMMON_PHRASES = new Set(['contract address', 'video chat', 'live video', 'the other', 'are not', 'calls are',
  'from the', 'on this', 'and its', 'and no', 'they have', 'your first']);

const words = s => s.toLowerCase().replaceAll('’', "'").match(/[a-z0-9']+/g) ?? [];
const bigrams = s => { const w = words(s); return w.slice(1).map((x, i) => `${w[i]} ${x}`); };

export const GATES = {
  'register-shape': ({ reg, helpers }) => {
    const bad = [];
    for (const [key, r] of Object.entries(reg)) {
      if (!['stated', 'absent', 'unconfirmed'].includes(r.state)) bad.push(`${key}: unknown state ${r.state}`);
      if (r.state === 'stated' && !(r.value ?? r.url)) bad.push(`${key}: stated without a value`);
    }
    if (reg.ca.state === 'stated' && !helpers.statedCa(reg)) bad.push('ca: stated but not a Solana address');
    for (const k of ['x', 'github']) if (reg[k].state === 'stated' && !helpers.statedUrl(reg[k])) bad.push(`${k}: stated URL must be https`);
    return bad;
  },

  'social-links': ({ dir, reg, helpers }) => {
    const html = read(join(dir, 'index.html'));
    const bad = [];
    for (const key of ['x', 'github']) {
      const tags = [...html.matchAll(new RegExp(`<(a|span)\\b[^>]*data-social="${key}"[^>]*>`, 'g'))];
      if (tags.length !== 1) { bad.push(`${key}: expected one icon, found ${tags.length}`); continue; }
      const [tag, name] = tags[0];
      const url = helpers.statedUrl(reg[key]);
      if (url && !tag.includes(`href="${url}"`)) bad.push(`${key}: stated but not linked`);
      if (!url && (name === 'a' || /href=/.test(tag))) bad.push(`${key}: ${reg[key].state} record has an href`);
    }
    return bad;
  },

  'contract-slot': ({ dir, reg, helpers }) => {
    const html = read(join(dir, 'index.html'));
    const tag = html.match(/<button[^>]*id="ca"[^>]*>/)?.[0];
    if (!tag) return ['contract slot missing'];
    const ca = helpers.statedCa(reg);
    if (ca) return [
      ...(/\sdisabled/.test(tag) ? ['stated address but slot disabled'] : []),
      ...(html.includes(`<span class="ca-value">${ca}</span>`) ? [] : ['full address not shown']),
      ...(html.includes('data-own="stated"') ? [] : ['own row not in stated mode']),
    ];
    return [
      ...(/\sdisabled/.test(tag) ? [] : ['slot is clickable without an address']),
      ...(/data-ca="/.test(tag) ? ['slot carries an address'] : []),
      ...(/data-own="absent"[\s\S]{0,400}assets\/logo-small\.png/.test(html) ? [] : ['placeholder row lacks the brand logo']),
    ];
  },

  // Only address-shaped strings are looked at, and anything the register states is allowed.
  'address-scan': ({ dir, reg }) => {
    // The contract record is exempt in every state: it is the one place an address is meant to be.
    const stated = Object.entries(reg).filter(([key, r]) => key === 'ca' || r.state === 'stated').map(([, r]) => `${r.value ?? ''} ${r.url ?? ''}`).join(' ');
    const bad = [];
    for (const file of textFiles(dir)) {
      for (const [hit] of read(file).matchAll(/(?<![A-Za-z0-9])(?:0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})(?![A-Za-z0-9])/g)) {
        const looksLikeAddress = hit.startsWith('0x') || (/\d/.test(hit) && /[a-z]/.test(hit) && /[A-Z]/.test(hit));
        if (looksLikeAddress && !stated.includes(hit)) bad.push(`${rel(file)}: unregistered address ${hit}`);
      }
    }
    return bad;
  },

  'palette': ({ dir }) => {
    const bad = [];
    const sources = walk(join(root, 'src')).filter(p => ['.html', '.js', '.css'].includes(extname(p)) && !p.endsWith('tokens.css'));
    for (const file of [...sources, join(root, 'scripts', 'render.mjs')]) {
      for (const [hit] of read(file).matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgba?|hsla?|oklch)\(/g)) bad.push(`${rel(file)}: colour literal ${hit}`);
    }
    const allowed = Object.values(readTokens());
    for (const [hit] of read(join(dir, 'assets', 'favicon.svg')).matchAll(/#[0-9a-f]{6}\b/g)) if (!allowed.includes(hit)) bad.push(`favicon colour ${hit} is not a token`);
    return bad;
  },

  'references-exist': ({ dir }) => {
    const bad = [];
    const need = (from, target) => {
      if (/^(https?:|data:|#|mailto:)/.test(target) || !target) return;
      if (!existsSync(join(from, target.split(/[?#]/)[0]))) bad.push(`missing ${target}`);
    };
    const html = read(join(dir, 'index.html'));
    for (const m of html.matchAll(/\s(?:src|href)="([^"]*)"/g)) need(dir, m[1]);
    for (const file of walk(dir)) {
      if (file.endsWith('.css')) for (const m of read(file).matchAll(/url\(\s*["']?([^"')]+)/g)) need(dirname(file), m[1]);
      if (file.endsWith('.js')) {
        for (const m of read(file).matchAll(/(?:from|import)\s*['"](\.[^'"]+)['"]/g)) need(dirname(file), m[1]);
        for (const m of read(file).matchAll(/['"](assets\/[^'"]+)['"]/g)) need(dir, m[1]);
      }
    }
    return bad;
  },

  'logo-in-dist': ({ dir }) => {
    const bad = [];
    for (const name of ['logo.png', 'logo-small.png']) {
      const built = join(dir, 'assets', name);
      if (!existsSync(built)) bad.push(`assets/${name} missing`);
      else if (!readFileSync(built).equals(readFileSync(join(root, 'src', 'assets', name)))) bad.push(`assets/${name} differs from the stripped copy`);
      if (!read(join(dir, 'index.html')).includes(`src="assets/${name}"`)) bad.push(`index.html does not show assets/${name}`);
    }
    return bad;
  },

  'image-metadata': ({ dir }) => {
    const allowed = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'pHYs', 'sRGB', 'gAMA']);
    const bad = [];
    for (const file of walk(dir).filter(p => /\.(png|jpe?g|webp|gif|svg)$/i.test(p))) {
      const bytes = readFileSync(file);
      if (/canva|xmpmeta|<\?xpacket|Exif\0/i.test(bytes.toString('latin1'))) bad.push(`${rel(file)}: editor metadata`);
      if (file.endsWith('.png')) {
        for (let o = 8; o < bytes.length; o += 12 + bytes.readUInt32BE(o)) {
          const type = bytes.toString('latin1', o + 4, o + 8);
          if (!allowed.has(type)) bad.push(`${rel(file)}: chunk ${type}`);
        }
      } else if (!file.endsWith('.svg')) bad.push(`${rel(file)}: unexpected image type`);
    }
    return bad;
  },

  'no-originals': ({ dir }) => {
    const hash = p => createHash('sha256').update(readFileSync(p)).digest('hex');
    const originals = new Map(['brand', 'reference'].filter(d => existsSync(join(root, d))).flatMap(d => walk(join(root, d))).map(p => [hash(p), rel(p)]));
    return walk(dir).filter(p => originals.has(hash(p))).map(p => `${rel(p)} is a copy of ${originals.get(hash(p))}`);
  },

  'no-dates': ({ dir }) => {
    const pattern = /\b(?:19|20)\d{2}\b|\bas of\b|\bchecked\b|\blast updated\b|\b(?:january|february|march|april|june|july|august|september|october|november|december)\b|\b\d{1,2}:\d{2}\b/i;
    const bad = visibleStrings(dir).filter(s => pattern.test(s)).map(s => `date-like text: ${s}`);
    for (const file of walk(join(dir, 'js'))) if (/new Date\b|toLocale(?:Date|Time)String/.test(read(file))) bad.push(`${rel(file)} formats a date`);
    return bad;
  },

  'original-copy': ({ dir }) => {
    const corpus = join(root, '.internal', 'reference-corpus.txt');
    if (!existsSync(corpus)) return { skipped: 'no local reference corpus' };
    const theirs = new Set(read(corpus).split('\n').flatMap(bigrams));
    const bad = new Set();
    const mine = visibleStrings(dir);
    for (const doc of ['README.md', 'docs/whitepaper.md']) {
      if (existsSync(join(root, doc))) mine.push(...read(join(root, doc)).replace(/\]\([^)]*\)/g, ']').split(/\n|[.;:|!?()[\]]/));
    }
    for (const s of mine) for (const b of bigrams(s)) if (theirs.has(b) && !COMMON_PHRASES.has(b)) bad.add(`shared 2-gram "${b}" in: ${s.trim().slice(0, 90)}`);
    return [...bad];
  },

  'modest-claims': ({ dir }) => {
    const pattern = /\bA\.?I\.?\b|\bagents?\b|\baudit(?:s|ed)?\b|post-quantum|formal(?:ly)? verif|deploy your own/;
    const strings = visibleStrings(dir).concat(['README.md', 'docs/whitepaper.md'].filter(f => existsSync(join(root, f))).flatMap(f => read(join(root, f)).split('\n')));
    return strings.filter(s => pattern.test(s)).map(s => `claim: ${s.trim()}`);
  },

  'official-icons': ({ dir }) => {
    const html = read(join(dir, 'index.html'));
    return ['x', 'github'].filter(n => !html.includes(read(join(root, 'src', 'icons', `${n}.svg`)).match(/ d="([^"]+)"/)[1])).map(n => `${n} path data altered or missing`);
  },

  'motion-and-layout': ({ dir }) => {
    const css = read(join(dir, 'styles.css'));
    const html = read(join(dir, 'index.html'));
    const bad = [];
    if (/(?<![\w-])\d*\.?\d+ch\b/.test(css)) bad.push('ch unit in CSS');
    if (!css.includes('prefers-reduced-motion: reduce')) bad.push('no reduced-motion rules');
    if (!/@keyframes ownPulse/.test(css)) bad.push('ownPulse missing');
    if (!/\.row\.own \{ border-left: 2px solid var\(--color-accent\)/.test(css)) bad.push('own row accent border missing');
    if (!/setTimeout\([\s\S]*?'revealed'[\s\S]*?2200\)/.test(html)) bad.push('inline reveal failsafe missing');
    return bad;
  },

  // Every keyframe block must be used, the shared ones keep their agreed timing, and reduced motion stops them all.
  'animations': ({ dir }) => {
    const css = read(join(dir, 'styles.css'));
    const bad = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1])
      .filter(name => !new RegExp('animation(?:-name)?:\\s*' + name + '\\b').test(css)).map(name => 'keyframes ' + name + ' is never applied');
    for (const timing of ['ripple 2s ease-out infinite', 'ripple 2s ease-out 1s infinite', 'rise .18s ease-out', 'nudge 1.6s ease-in-out 4']) {
      if (!css.includes('animation: ' + timing + ';')) bad.push('expected animation: ' + timing);
    }
    if (!/prefers-reduced-motion: reduce\) \{[\s\S]*?\*, \*::before, \*::after \{ animation: none !important; transition: none !important; \}/.test(css)) bad.push('global reduced-motion stop is missing');
    return bad;
  },

  'repo-hygiene': () => {
    const bad = [];
    const skip = new Set(['node_modules', 'brand', 'reference', 'dist', '.internal', '.git']);
    const files = readdirSync(root, { withFileTypes: true }).filter(e => !skip.has(e.name))
      .flatMap(e => (e.isDirectory() ? walk(join(root, e.name)) : [join(root, e.name)]));
    const assistant = new RegExp(['co-authored' + '-by', 'generated ' + 'with', 'cla' + 'ude', 'anthro' + 'pic', 'chat' + 'gpt', 'open' + 'ai'].join('|'), 'i');
    const tool = 'cla' + 'ude';
    const forbidden = new RegExp(`(^|/)(${tool}\\.md|PROJECT\\.md|\\.env(\\..*)?)$|(^|/)\\.${tool}/`, 'i');
    for (const file of files) {
      const name = rel(file);
      if (forbidden.test(name)) bad.push(`forbidden file ${name}`);
      if (/\.(m?js|json|md|html|css|svg)$|LICENSE|\.gitignore$/.test(name) && name !== 'package-lock.json' && assistant.test(read(file))) bad.push(`assistant attribution in ${name}`);
    }
    const ignore = read(join(root, '.gitignore')).split(/\r?\n/);
    for (const line of ['brand/', 'reference/', 'dist/', 'node_modules/', '.env', '.env.*', '.internal/']) if (!ignore.includes(line)) bad.push(`.gitignore lacks ${line}`);
    return bad;
  },
};

export function runGates(context, only = Object.keys(GATES)) {
  return only.map(name => {
    const result = GATES[name](context);
    return Array.isArray(result) ? { name, ok: result.length === 0, problems: result } : { name, ok: true, problems: [], note: `skipped: ${result.skipped}` };
  });
}
