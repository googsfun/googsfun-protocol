// Turns the register into the parts of the page that depend on it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib.mjs';

const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = name => readFileSync(join(root, 'src', 'icons', `${name}.svg`), 'utf8').replace(/<!--[\s\S]*?-->\s*/, '').trim();

export function render(template, reg, helpers, themeColor) {
  const { statedCa, statedUrl, handleFrom } = helpers;
  const ca = statedCa(reg);

  const caSlot = ca
    ? `<button type="button" class="ca" id="ca" data-ca-state="stated" data-ca="${escape(ca)}" aria-label="Copy contract address ${escape(ca)}">` +
      `<span class="ca-label">Contract</span><span class="ca-value">${escape(ca)}</span><span class="ca-act" id="caAct">Copy</span></button>`
    : `<button type="button" class="ca" id="ca" data-ca-state="${escape(reg.ca.state === 'stated' ? 'unconfirmed' : reg.ca.state)}" disabled>` +
      `<span class="ca-label">Contract</span><span class="ca-value">Not announced yet</span><span class="ca-act">Copy</span></button>`;

  const social = (key, name, label) => {
    const url = statedUrl(reg[key]);
    return url
      ? `<a class="social" data-social="${key}" href="${escape(url)}" target="_blank" rel="noopener noreferrer" aria-label="${label} profile for Googs: ${escape(handleFrom(url))}">${icon(name)}</a>`
      : `<span class="social inert" data-social="${key}" role="img" aria-label="${label} link coming soon" aria-disabled="true">${icon(name)}</span>`;
  };

  const tokenStatus = ca
    ? `<p>The only Googs mint on Solana is the one below. Compare every character first.</p><p class="doc-ca"><code>${escape(ca)}</code></p>`
    : `<p>No contract address has been announced. Treat any coin using this name as unrelated until one appears up top.</p>`;

  const ownRow = ca
    ? `<div class="row own skeleton-row" data-own="stated">${skeletonCells('1')}</div>`
    : `<div class="row own" data-own="absent"><span class="rank">1</span>` +
      `<span class="coin"><span class="tile-logo brand-tile"><img src="assets/logo-small.png" width="320" height="74" alt="Googs"></span>` +
      `<span class="names"><b>Googs</b><small>Awaiting address</small></span></span>` +
      ['Price', '24h', 'Volume', 'Liquidity'].map(k => `<span class="num" data-k="${k}">· · · · ·</span>`).join('') + `</div>`;

  const skeletons = Array.from({ length: 9 }, (_, i) => `<div class="row skeleton-row" aria-hidden="true">${skeletonCells(i + 2)}</div>`).join('');

  const parts = {
    CA_SLOT: caSlot,
    SOCIALS: social('x', 'x', 'X') + social('github', 'github', 'GitHub'),
    TOKEN_STATUS: tokenStatus,
    OWN_ROW: ownRow,
    SKELETONS: skeletons,
    THEME_COLOR: themeColor,
    SITE_URL: escape(statedUrl(reg.site) ?? ''),
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in parts)) throw new Error(`unknown placeholder ${key}`);
    return parts[key];
  });
}

function skeletonCells(rank) {
  return `<span class="rank">${rank}</span><span class="coin"><span class="sk sk-logo"></span><span class="sk sk-name"></span></span>` +
    '<span class="sk sk-num"></span>'.repeat(4);
}
