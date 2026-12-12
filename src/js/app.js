import { register, statedCa } from '../register.js';
import { startMotion } from './motion.js';
import { startMarket } from './market.js';
import { wireCamera } from './camera.js';

const $ = s => document.querySelector(s);

let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

/** Pulses an element four times to draw the eye. */
function nudge(el) {
  el.classList.remove('nudge');
  void el.offsetWidth;
  el.classList.add('nudge');
  clearTimeout(el.nudgeTimer);
  el.nudgeTimer = setTimeout(() => el.classList.remove('nudge'), 6400);
}

// --- contract slot: copies only when the register states an address ---
function wireContract() {
  const button = $('#ca');
  const ca = statedCa(register);
  if (!ca || !button) return;
  const label = $('#caAct');
  let reset;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(ca);
      label.textContent = 'Copied';
      nudge(label);
      toast('Contract address copied');
    } catch {
      label.textContent = 'Retry';
      toast("Copy didn't work. Please select it manually.");
    }
    clearTimeout(reset);
    reset = setTimeout(() => { label.textContent = 'Copy'; }, 2000);
  });
}

// --- interests: up to five, remembered in this browser ---
function wireInterests() {
  const MAX = 5, KEY = 'googs.interests';
  const buttons = [...document.querySelectorAll('#tags button')];
  const known = new Set(buttons.map(b => b.dataset.tag));
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* storage blocked or garbled */ }
  const picked = new Set((Array.isArray(saved) ? saved : []).filter(t => known.has(t)).slice(0, MAX));
  const paint = () => {
    for (const b of buttons) {
      const on = picked.has(b.dataset.tag);
      b.setAttribute('aria-pressed', String(on));
      b.disabled = !on && picked.size >= MAX;
    }
    $('#tagCount').textContent = `${picked.size}/${MAX}`;
    if ($('#stage').dataset.state === 'idle') $('#sub').textContent = picked.size ? [...picked].map(t => '#' + t).join(' ') : 'No interests picked';
  };
  $('#tags').addEventListener('click', e => {
    const tag = e.target.closest('button')?.dataset.tag;
    if (!tag) return;
    picked.has(tag) ? picked.delete(tag) : picked.add(tag);
    try { localStorage.setItem(KEY, JSON.stringify([...picked])); } catch { /* keep working without storage */ }
    paint();
    if (picked.size === MAX) {
      nudge($('#tagCount'));
      toast('Five picked, which is the limit.');
    }
  });
  paint();
  return paint;
}

// --- sheets: opened by any [data-open], closed by their own button, Esc or a backdrop click ---
function wireSheets() {
  for (const opener of document.querySelectorAll('[data-open]')) {
    opener.addEventListener('click', () => {
      $('.shell').classList.remove('drawer');
      document.getElementById(opener.dataset.open).showModal();
    });
  }
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  }
}

// --- phone drawer for the sidebar ---
function wireDrawer() {
  const shell = $('.shell'), menu = $('#menu');
  const set = open => {
    shell.classList.toggle('drawer', open);
    menu.setAttribute('aria-expanded', String(open));
  };
  menu.addEventListener('click', () => set(!shell.classList.contains('drawer')));
  $('#scrim').addEventListener('click', () => set(false));
  $('.side-links').addEventListener('click', () => set(false));
  addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
wireContract();
const paintInterests = wireInterests();
wireDrawer();
wireSheets();
wireCamera({ toast, onIdle: paintInterests });
startMotion({ reduced });
startMarket({ reduced });
