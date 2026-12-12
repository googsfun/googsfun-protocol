export const DASH = '-';

/** A finite number, or null when the source didn't give one. Missing is never zero. */
export const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export function price(v) {
  if (v === null) return DASH;
  if (v >= 1) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (v <= 0) return '$0';
  const places = Math.min(12, 3 - Math.floor(Math.log10(v)));
  return '$' + v.toFixed(places);
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
export const money = v => (v === null ? DASH : '$' + compact.format(v));

export const percent = v => (v === null ? DASH : (v > 0 ? '+' : '') + v.toFixed(2) + '%');
