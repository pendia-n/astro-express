# Astro Express

Live: https://astroexpress.balagan.live/

See [GAME.md](GAME.md) for mechanics, controls, economy, architecture, development, deployment and validation limits.

```sh
pnpm install
pnpm test
pnpm run build
wrangler deploy
```

## Multiplayer settlement

First place can earn 2 tokens for up to 3 wins a day. At least two distinct signed-in players must actively compete. One paid win per pair per game each day. The four games share a 10-token daily limit, resetting at 00:05 UTC+3. The last prize may be smaller. No prize passes down if a guest or bot wins. Each qualifying participant needs 15 seconds of regular reports and at least three distinct progress samples. Only the server sends settlement requests, with a match ID for safe retries. Standings rely on validated client reports, not a fully server-simulated game.
