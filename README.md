# Googs

**Hello first. Names later.**

[![Live site](https://img.shields.io/badge/live-googs.fun-informational)](https://googs.fun)
![Chain](https://img.shields.io/badge/chain-Solana-informational)

**Contract address:** `not announced yet`

## Overview

Googs previews an interest-based video chat: strangers would meet nameless, then swap socials once each side says yes. Calls are not built yet. Today's release: one landing page, one working interest picker, a private camera test, plus one live Solana market board.

## Features

| Feature | Status |
| --- | --- |
| Interest picker, saved locally | works |
| Private camera test with mic and camera toggles | works |
| DexScreener boost board and ticker, refreshed every minute | works |
| Contract address slot with one-tap copy | needs an address |
| One-to-one calls | soon |
| Interest matching and handle trades | soon |
| Blocking and reporting | soon |

## Links

- Site: https://googs.fun
- X: not announced yet
- Whitepaper: [docs/whitepaper.md](docs/whitepaper.md)

## Development

Requires Node 20 or newer.

```
npm install
npm run build     # writes dist/, runs the gates and both register branches
npm run serve     # http://localhost:4173
```

Publish the `dist/` folder.

Contract address, X profile and GitHub repository each live as a record in [src/register.js](src/register.js). Set a record's `state` to `'stated'`, fill in its `value` or `url`, and rebuild.

`npm run assets` regenerates logo copies plus favicon using your local `brand/` folder (kept out of Git).

## Credits

Poppins and Barlow Condensed are served under the SIL Open Font License. The GitHub mark comes from Primer Octicons. The X mark comes from the X brand toolkit. Both marks belong to their owners.

## License

[MIT](LICENSE)
