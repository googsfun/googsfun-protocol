// Every outside fact the site relies on, one record each.
// state: 'stated' | 'absent' | 'unconfirmed'. Only 'stated' records turn controls on.
// To wire the token or a social account, edit the record here and run `npm run build`.
export const register = {
  ca: { state: 'absent', value: null },     // Solana mint address
  x: { state: 'absent', url: null },        // e.g. https://x.com/<handle>
  github: { state: 'absent', url: null },   // e.g. https://github.com/<owner>/<repo>

  site: { state: 'stated', url: 'https://googs.fun/' },
  chain: { state: 'stated', value: 'Solana mainnet', url: 'https://solana-rpc.publicnode.com' },
  market: { state: 'stated', url: 'https://api.dexscreener.com/token-boosts/top/v1' },
  pairsByMint: { state: 'stated', url: 'https://api.dexscreener.com/tokens/v1/solana/' },
  ownPairs: { state: 'stated', url: 'https://api.dexscreener.com/latest/dex/tokens/' },
  pumpCoin: { state: 'stated', url: 'https://frontend-api.pump.fun/coins/' },
};

export const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const isStated = record =>
  record?.state === 'stated' && Boolean(record.value ?? record.url);

/** The mint address, or null unless the record is stated and address-shaped. */
export const statedCa = (reg = register) =>
  isStated(reg.ca) && BASE58_ADDRESS.test(reg.ca.value) ? reg.ca.value : null;

/** The URL of a stated https record, or null. No URL means no href anywhere. */
export const statedUrl = record =>
  isStated(record) && /^https:\/\//.test(record.url ?? '') ? record.url : null;

/** Handles are derived from the stored URL, never typed twice. */
export const handleFrom = url => new URL(url).pathname.split('/').filter(Boolean)[0] ?? '';
