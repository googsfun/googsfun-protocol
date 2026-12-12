import { register, statedCa, statedUrl } from '../register.js';
import { DASH, num, price, money, percent } from './format.js';

const POLL_MS = 60_000;
const SHOWN_TRENDING = 9; // rows 2 to 10; row 1 belongs to Googs
const BRAND_LOGO = 'assets/logo-small.png';
const COLUMNS = [['price', price], ['change', percent], ['volume', money], ['liquidity', money]];

const $ = s => document.querySelector(s);
let reducedMotion = false;

async function getJson(url, timeout = 10_000) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    const res = await fetch(url, { signal: abort.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Runs `task` every minute, backs off after failures, sleeps while the tab is hidden. */
function poll(task) {
  let timer, failures = 0, busy = false;
  const run = async () => {
    clearTimeout(timer);
    if (document.hidden || busy) return;
    busy = true;
    try { await task(); failures = 0; } catch { failures++; }
    busy = false;
    if (!document.hidden) timer = setTimeout(run, failures ? Math.min(POLL_MS, 2000 * 2 ** (failures - 1)) : POLL_MS);
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? clearTimeout(timer) : run()));
  run();
}

const httpsOnly = u => (typeof u === 'string' && u.startsWith('https://') ? u : null);
const volumeOf = pair => num(pair?.volume?.h24) ?? 0;

function fromPair(pair, address, extraImage) {
  return {
    address,
    symbol: pair?.baseToken?.symbol || DASH,
    name: pair?.baseToken?.name || `${address.slice(0, 4)}…${address.slice(-4)}`,
    price: num(pair?.priceUsd),
    change: num(pair?.priceChange?.h24),
    volume: num(pair?.volume?.h24),
    liquidity: num(pair?.liquidity?.usd),
    images: [httpsOnly(pair?.info?.imageUrl), httpsOnly(extraImage)].filter(Boolean),
    url: httpsOnly(pair?.url),
  };
}

// --- DOM ---
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** Tries each image in turn, then falls back to a letter tile. */
function setLogo(tile, images, symbol) {
  const key = images.join('|');
  if (tile.dataset.key === key) return;
  tile.dataset.key = key;
  const letter = (symbol.replace(/[^\p{L}\p{N}]/gu, '')[0] ?? '?').toUpperCase();
  const attempt = i => {
    if (i >= images.length) return tile.replaceChildren(letter);
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    if (images[i] === BRAND_LOGO) img.className = 'is-brand';
    img.onerror = () => attempt(i + 1);
    img.src = images[i];
    tile.replaceChildren(img);
  };
  attempt(0);
}

function setNumber(cell, value, format) {
  const previous = cell.value;
  if (previous === value) return;
  cell.value = value;
  clearTimeout(cell.settle);
  cancelAnimationFrame(cell.frame);
  const finish = () => { cancelAnimationFrame(cell.frame); cell.textContent = format(value); };
  if (value === null || reducedMotion || document.hidden) return finish();
  const from = typeof previous === 'number' ? previous : value * 0.6;
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, (now - start) / 700);
    cell.textContent = format(from + (value - from) * (1 - (1 - t) ** 3));
    if (t < 1) cell.frame = requestAnimationFrame(step);
  };
  cell.textContent = format(from);
  cell.frame = requestAnimationFrame(step);
  cell.settle = setTimeout(finish, 900);
  if (previous !== undefined) {
    cell.classList.remove('flash');
    void cell.offsetWidth;
    cell.classList.add('flash');
  }
}

function buildRow(url, own) {
  const row = el(url ? 'a' : 'div', own ? 'row own' : 'row');
  if (url) { row.href = url; row.target = '_blank'; row.rel = 'noopener noreferrer'; }
  const coin = el('span', 'coin');
  const names = el('span', 'names');
  names.append(el('b'), el('small'));
  coin.append(el('span', 'tile-logo'), names);
  row.append(el('span', 'rank'), coin, ...COLUMNS.map(() => el('span', 'num')));
  return row;
}

function fillRow(row, data, rank, images) {
  row.querySelector('.rank').textContent = rank;
  row.querySelector('b').textContent = data.symbol;
  row.querySelector('small').textContent = data.name;
  setLogo(row.querySelector('.tile-logo'), images, data.symbol);
  const cells = row.querySelectorAll('.num');
  COLUMNS.forEach(([key, format], i) => setNumber(cells[i], data[key], format));
  cells[1].classList.toggle('up', data.change > 0);
  cells[1].classList.toggle('down', data.change < 0);
}

function setFeed(state, text) {
  for (const pill of document.querySelectorAll('.status')) {
    pill.dataset.feed = state;
    pill.querySelector('b').textContent = text;
  }
}

function showError(message) {
  const box = $('#marketError');
  box.textContent = message;
  box.hidden = !message;
}

// --- trending board and ticker ---
const rowsByAddress = new Map();
let lastGood = null;

function renderBoard(list) {
  const own = statedCa(register);
  const box = $('#rows');
  const first = !box.dataset.live;
  const shown = list.filter(t => t.address !== own).slice(0, SHOWN_TRENDING);
  const nodes = shown.map((data, i) => {
    let row = rowsByAddress.get(data.address);
    // A row that gains or loses its pair link is rebuilt so it becomes (un)clickable.
    if (!row || (row.tagName === 'A') !== Boolean(data.url)) { row = buildRow(data.url, false); rowsByAddress.set(data.address, row); }
    else if (data.url) row.href = data.url;
    fillRow(row, data, i + 2, data.images);
    if (first && !reducedMotion) {
      row.style.setProperty('--i', i);
      row.classList.add('enter');
      setTimeout(() => row.classList.remove('enter'), 1400);
    }
    return row;
  });
  box.replaceChildren(...nodes);
  box.dataset.live = '1';
}

function renderBoardUnavailable() {
  const blank = { symbol: DASH, name: DASH, price: null, change: null, volume: null, liquidity: null };
  const nodes = Array.from({ length: SHOWN_TRENDING }, (_, i) => {
    const row = buildRow(null, false);
    fillRow(row, blank, i + 2, []);
    row.querySelector('.tile-logo').textContent = DASH;
    return row;
  });
  $('#rows').replaceChildren(...nodes);
  $('#tickerTrack').classList.remove('run');
  $('#tickerTrack').replaceChildren(el('span', 'ticker-wait', 'Prices unavailable -'));
}

function renderTicker(list) {
  const set = hidden => {
    const group = el('span', 'ticker-set');
    if (hidden) group.setAttribute('aria-hidden', 'true');
    group.append(...list.map(t => {
      const item = el('span', 'ticker-item');
      item.append(el('b', '', t.symbol), el('span', '', price(t.price)), el('span', '', percent(t.change)));
      return item;
    }));
    return group;
  };
  const track = $('#tickerTrack');
  track.replaceChildren(set(false), set(true));
  track.classList.toggle('run', !reducedMotion);
}

async function loadTrending(source, pairsBase) {
  try {
    const boosts = await getJson(source);
    const best = new Map();
    for (const b of Array.isArray(boosts) ? boosts : []) {
      if (b?.chainId !== 'solana' || !b.tokenAddress) continue;
      const seen = best.get(b.tokenAddress);
      if (!seen || (b.totalAmount ?? 0) > (seen.totalAmount ?? 0)) best.set(b.tokenAddress, b);
    }
    const top = [...best.values()].sort((a, b) => (b.totalAmount ?? 0) - (a.totalAmount ?? 0)).slice(0, 10);
    if (!top.length) throw new Error('no Solana entries');

    const details = await Promise.allSettled(top.map(b => getJson(pairsBase + encodeURIComponent(b.tokenAddress))));
    if (details.every(d => d.status === 'rejected')) throw new Error('no pair data');
    const list = top.map((b, i) => {
      const earlier = lastGood?.find(t => t.address === b.tokenAddress);
      if (details[i].status === 'rejected' && earlier) return earlier;
      const pairs = Array.isArray(details[i].value) ? details[i].value : [];
      const mine = pairs.filter(p => p?.baseToken?.address === b.tokenAddress);
      const pair = (mine.length ? mine : pairs).slice().sort((a, c) => volumeOf(c) - volumeOf(a))[0];
      return fromPair(pair, b.tokenAddress, b.icon);
    });
    lastGood = list;
    renderBoard(list);
    renderTicker(list);
    const gaps = details.some(d => d.status === 'rejected');
    showError(gaps ? 'Some coins failed to load. Another try follows shortly.' : '');
    setFeed('live', 'Live feed');
  } catch (error) {
    if (lastGood) {
      showError("DexScreener didn't answer. Earlier figures stay on screen while we retry.");
      setFeed('stale', 'Retrying');
    } else {
      renderBoardUnavailable();
      showError("Couldn't reach DexScreener. Trying again shortly.");
      setFeed('down', 'Feed down');
    }
    throw error;
  }
}

// --- row 1: the Googs coin, only once the register states an address ---
function ownToken(ca) {
  let row = null, latest = null, pumpImage = null;
  const blank = { symbol: 'GOOGS', name: 'Googs', price: null, change: null, volume: null, liquidity: null, images: [], url: null };

  const paint = data => {
    latest = data;
    const wanted = data.url ? 'A' : 'DIV';
    if (!row || row.tagName !== wanted) {
      row = buildRow(data.url, true);
      row.dataset.own = 'stated';
      $('#ownRow').replaceChildren(row);
    } else if (data.url) row.href = data.url;
    fillRow(row, data, 1, [pumpImage, ...data.images, BRAND_LOGO].filter(Boolean));
  };

  return async () => {
    // pump.fun is a bonus picture. It runs alongside, is never awaited, and failing changes nothing.
    getJson(register.pumpCoin.url + ca, 4000).then(coin => {
      const src = httpsOnly(coin?.image_uri);
      if (!src || src === pumpImage) return;
      const probe = new Image();
      probe.referrerPolicy = 'no-referrer';
      probe.onload = () => { pumpImage = src; if (latest) paint(latest); };
      probe.src = src;
    }).catch(() => {});

    try {
      const body = await getJson(register.ownPairs.url + ca);
      const pairs = (body?.pairs ?? []).slice().sort((a, b) => volumeOf(b) - volumeOf(a));
      paint(pairs[0] ? fromPair(pairs[0], ca) : blank);
    } catch (error) {
      if (!latest) paint(blank);
      throw error;
    }
  };
}

export function startMarket({ reduced }) {
  reducedMotion = reduced;
  const source = statedUrl(register.market);
  const pairsBase = statedUrl(register.pairsByMint);
  if (source && pairsBase) poll(() => loadTrending(source, pairsBase));
  else {
    renderBoardUnavailable();
    setFeed('down', 'Feed off');
  }
  const ca = statedCa(register);
  if (ca) poll(ownToken(ca));
}
