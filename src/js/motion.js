const FAILSAFE_MS = 2200;

/** Samples an under-damped spring from 0 to 1. */
export function springCurve({ stiffness = 170, damping = 18, mass = 1, steps = 40 } = {}) {
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const root = Math.sqrt(1 - zeta * zeta);
  const wd = w0 * root;
  const seconds = -Math.log(0.001 * root) / (zeta * w0);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) * seconds;
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta / root) * Math.sin(wd * t));
  });
  points[steps] = 1;
  return { points, duration: Math.round(seconds * 1000) };
}

export function startMotion({ reduced }) {
  scrollProgress();
  spotlight();
  if (reduced) {
    for (const el of document.querySelectorAll('.reveal')) el.classList.add('shown');
    for (const el of document.querySelectorAll('.headline')) el.classList.add('shown');
    return;
  }
  reveals();
  parallax();
}

function reveals() {
  const { points, duration } = springCurve();
  const frames = distance => points.map(p => ({
    opacity: Math.min(1, Math.max(0, p * 1.4)),
    transform: `translate3d(0, ${((1 - p) * distance).toFixed(2)}px, 0)`,
  }));
  const running = new Set();
  const enter = (el, delay, distance) => {
    if (el.classList.contains('shown') || !el.animate) return el.classList.add('shown');
    const animation = el.animate(frames(distance), { duration, delay, fill: 'backwards' });
    el.classList.add('shown');
    running.add(animation);
    animation.onfinish = () => running.delete(animation);
  };

  const headline = document.querySelector('[data-words]');
  if (headline) {
    const words = headline.textContent.trim().split(/\s+/);
    headline.setAttribute('aria-label', words.join(' '));
    headline.replaceChildren(...words.map((word, i) => {
      const span = document.createElement('span');
      span.className = 'w';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = i < words.length - 1 ? word + ' ' : word;
      return span;
    }));
    [...headline.children].forEach((span, i) => enter(span, 120 + i * 90, 28));
  }

  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.filter(e => e.isIntersecting).forEach((e, i) => { observer.unobserve(e.target); enter(e.target, i * 80, 26); });
  }, { threshold: 0.12 }) : null;
  for (const el of document.querySelectorAll('.reveal')) observer ? observer.observe(el) : el.classList.add('shown');

  // Timer failsafe: nothing stays hidden if the observer or the frame clock is throttled.
  setTimeout(() => {
    for (const el of document.querySelectorAll('.reveal, .headline .w')) el.classList.add('shown');
    for (const animation of running) animation.cancel();
    running.clear();
    observer?.disconnect();
  }, FAILSAFE_MS);
}

/** One frame per burst of events; only transforms change. */
function onFrame(fn) {
  let queued = false;
  return () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fn(); });
  };
}

function parallax() {
  const stage = document.querySelector('#stage');
  const layers = [...stage.querySelectorAll('[data-depth]')];
  let x = 0, y = 0;
  const paint = onFrame(() => {
    const scrolled = Math.min(1, scrollY / (stage.offsetHeight || 1));
    for (const layer of layers) {
      const d = Number(layer.dataset.depth);
      layer.style.transform = `translate3d(${(x * d).toFixed(1)}px, ${(y * d + scrolled * d * 2.5).toFixed(1)}px, 0)`;
    }
  });
  stage.addEventListener('pointermove', e => {
    const r = stage.getBoundingClientRect();
    x = (e.clientX - r.left) / r.width - 0.5;
    y = (e.clientY - r.top) / r.height - 0.5;
    paint();
  }, { passive: true });
  stage.addEventListener('pointerleave', () => { x = 0; y = 0; paint(); });
  addEventListener('scroll', paint, { passive: true });
}

function scrollProgress() {
  const bar = document.querySelector('#progress');
  const paint = () => {
    const room = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${room > 0 ? Math.min(1, scrollY / room).toFixed(4) : 0})`;
  };
  addEventListener('scroll', paint, { passive: true });
  addEventListener('resize', paint);
  paint();
}

function spotlight() {
  document.addEventListener('pointermove', e => {
    const el = e.target.closest?.('[data-spot], a.row');
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
}
