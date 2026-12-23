# Astro Express — GAME.md

Production: https://astroexpress.balagan.live/

Source reference: `originals/demo.html`. Version-one migration based on the user-selected latest HTML.

## Core game

A three-rail, automatically moving space train. Shift rails to dodge cargo and gates, pulse gremlins, collect stars, and deliberately change into a broken rail at the correct moment to repair it. The train rides curved, vertically undulating track through a space-city backdrop.

### Modes and progression

- Solo is endless. **One round means one completed 1,000-metre sector**: crossing 1,000 m clears round 1 and enters sector 2. The starting sector is not itself a clear.
- HVM is one 2,500-metre sprint against a fixed-cadence look-ahead rail bot. The bot chooses open adjacent rails and pulses gremlins. It is local machine logic, not a remote player.
- Multiplayer groups racers for two seconds. Five racers use six rails, with bots in any open seats. Live play is unranked and free. Each driver collects their own stars on a shared course.
- Fuel starts at 100%. Every 20 stars adds five percentage points, capped at 100%. The train spends five points per second. Zero means DNF in every mode. Solo interpolates to one point per refill and ten per second by sector 100. Fuel lines scale with demand.
- Three impacts within a rolling ten seconds derail a train. Earlier impacts slow/stun it; a normal obstacle resets its multiplier. The source's invulnerability/impact behaviour is retained.
- Rankings use best distance, including partial runs. Partial sectors never earn clear rewards.
- Magnet starts at 20%. Toggle with M or Magnet. Starting requires 10% and operation spends five points per second. Each 20 uninterrupted seconds without impact or slowdown restores ten points. Pulse cooldown is 0.38 seconds.
- Repair requires a recent lane shift (0.8 seconds) and alignment with the broken rail. A repair raises the multiplier.

### Harder endless solo

Speed targets `54 + 9*log2(sector)` world units/second: 54 at sector 1, 63 at sector 2, continuing to increase logarithmically without a fixed sector cap. Hazard-tier probability increases beyond the original tier-12 cap; probabilities are individually bounded so their distribution stays valid. A second separated hazard becomes more common, reaching an 80% chance. Star trails keep at least one unobstructed line per chunk. This raises pressure without inserting a solid barrier across every lane. The original clean opening distance remains.

### Visual changes

One locomotive and one observation coach follow the curved railway. Waterfront ferries, blossom trees, hanging pennants, lit tower windows and districts use separate scenery seeds from the gameplay pattern.

### Controls

| Action | Desktop | Touch |
|---|---|---|
| Shift rail | A/D or left/right | Swipe or arrow buttons |
| Pulse | P or Space | Tap track / Pulse |
| Toggle magnet | M or W/up | Swipe up / Magnet |
| Camera | C | Cam |
| Pause/resume | Esc | Pause / Resume |

Both chase and near-train views are retained. The source touch buttons remain usable; pause offers resume or depot/menu.

### Economy

Both modes cost zero. Signed-in solo earns **10 tokens per 50 consecutive sector clears**, repeatedly within the same endless attempt. HVM earns nothing. Solo ranking is every **96 hours**, top **10**, with the exact descending prize array below. No daily completion cap was requested or added.

Exact ranking prizes, places 1–10: **50, 47, 44, 42, 39, 36, 33, 31, 28, 25 tokens**.

## Session persistence update

- A valid game session returns directly to the requested page without repeating hub authorization.
- The first guest load per tab performs one top-level silent hub check. An existing hub session signs the game in without a password form; a true guest returns to the game without a login prompt. A per-tab guard prevents restore loops.
- Back/forward restoration and returning to a menu refresh account status instead of keeping a stale guest label.
- All session cookies remain host-scoped, Secure, HttpOnly and SameSite=Lax; no shared-domain credential cookie is introduced.

## Accounts, entry and wallet lifecycle

- Use **Sign in** to complete Balagan's proof-bound authorization handoff. Session cookies are Secure, HttpOnly and host-scoped. The account name is shown after `/api/me` confirms it.
- Paid games require sign-in before entering. Astro supports guest play; guest sessions do not record ranking or earn tokens.
- A fresh attempt obtains a UUID and calls `/api/runs/start`. The Worker calls the service-bound wallet's `/arcade-entry` route. The wallet uses a fixed price table; a browser cannot choose the entry cost.
- Retrying the same start UUID does not debit twice. An insufficient balance prevents the simulation from starting.
- Continuing a successful solo attempt keeps the same session and does not charge again. Death, quit, replacement by a new attempt or manual restart closes the old attempt.
- Progress claims are ordered, owned by the signed-in user and checked for plausible elapsed time. Each milestone has one deterministic grant key. Repeated claims cannot pay twice.
- A failed wallet credit remains in a persistent payment queue and is retried by the five-minute scheduled job. The UI distinguishes pending credit from credited tokens.
- Rewards are permanent wallet grants. Existing daily/subscription token expiry rules are handled by the shared wallet, which spends expiring grants first.
- Closing the page sends a best-effort quit event; network loss can prevent that event. A new attempt replaces the previous open attempt. There is a seven-day server session expiry.
- Browser refresh is not a saved-game resume. It returns to the menu; starting again creates a fresh attempt.

## Music and presentation

`Clockwork_Arcade_Chase.mp3` is copied from `~/mvp` to `public/bgm.mp3`. It loops after a user gesture, with a music on/off button and volume slider in the menu/account bar. Browsers can refuse autoplay; playback errors do not stop the simulation. Original synthesized action effects remain.

The original HTML is preserved in `originals/demo.html`. The maintained DOM is `engine/index.html`; executable gameplay is migrated into `engine/game.js`, served as an ES module. The build copies the engine with a cache-version hash and compiles local Tailwind CSS. Three.js r128 is served locally, avoiding a runtime CDN dependency. Starter framework sources remain in the repository as an unused scaffold; production uses the standalone Worker and game module.

## Worker and storage

- `config.mjs`: game identity, hostname, fees, milestones and prize schedule.
- `rules.mjs`: period arithmetic, ranking order, ties and minimum-duration checks.
- `worker.mjs`: account APIs and one SQLite Durable Object coordinating runs, scores and payments.
- `auth.mjs`: Balagan authorization and session verification.
- `public/account.js`: client session lifecycle, sequential progress queue and music.
- `tests/economy.test.mjs`: SQLite-backed regression tests using a controlled clock and wallet fixture.
- `wrangler.jsonc`: custom domain, static assets, account/wallet service bindings, Durable Object migration and cron.

Storage tables: `runs` (owned attempts, mode, current level, streak, score, timestamps and closed reason), `scores` (one best solo attempt per account/period), `payments` (idempotent pending/paid grants), and `periods` (settlement state).

API routes: `GET /api/me`, `GET /api/rankings?period=N`, `POST /api/runs/start`, `POST /api/runs/clear`, `POST /api/runs/end`, `GET /auth/start`, `GET /auth/callback`. Mutating routes require a same-origin request and a verified account. The internal wallet is accessed through a Worker service binding, not exposed as a browser payment API.

## Ranking settlement details

For ranked games, each period is anchored at **12 December 2026, 00:05 UTC+3**. Period lengths are fixed elapsed hours, independent of month lengths or daylight-saving changes. The five-minute cron settles after the boundary, queues prizes and retries failed credits. No projected prize is shown as already earned. Archives retain results.

Only one best **single attempt** per account counts; separate attempts do not add together. Exact ties pool the prizes for their occupied positions and split the integer tokens, with any remainder assigned in stable account-ID order. Runs crossing a period boundary can continue earning milestones, but further clears no longer alter the expired ranking; start a new attempt for the new ranking period.

## Build and deployment

```sh
pnpm install
pnpm test
pnpm run build
wrangler whoami
wrangler deploy
```

Use the already authorized Wrangler installation. Deploy shared wallet and Balagan audience changes along with these Workers. No credentials belong in source or documentation. Hub integration lives in `balagan-hub/balagan`: game catalogue, earning guide, account audience map and service-only wallet routes. The hub cover is an actual Playwright gameplay screenshot.

## Verification and limits

Automated tests cover period boundaries, prizes/ties, ordered clears, early completion rejection, ownership, guest rejection, independent attempts, HVM exclusion from solo ranking, duplicate milestones and settlement. A separate hub test exercises real wallet SQL for every entry fee and duplicate grant.

Playwright desktop/mobile checks exercise the actual renderer and controls with **account API fixtures**, so no real account is charged for screenshot capture. These checks do not constitute a real-money purchase or a complete long campaign payout test.

**Anti-cheat limitation:** the Worker validates identity, ownership, ordering, elapsed time, fee and payout idempotency, but does not replay the full browser simulation. Kills, score and victory are still browser-reported. A modified client can forge outcomes after satisfying timing checks. This release must not be described as authoritative combat verification or cheat-proof paid competition. Full server simulation or deterministic input replay is a future integrity improvement.

### Quick Race
Players join a three-second matchmaking window. Five seats launch immediately.
With one player the game starts the standard Rail-Bot sprint. Two, three,
four and five racers get four, five, six and six rails respectively.
Live sprints share a course seed and 2,500 m goal. Trains can pass through
one another. Each player encounters their own copy of the pickups and hazards.
P/Esc or Quit leaves a live heat. Disconnects count as DNF. Sprint standings
are casual, based on client progress with server bounds and finish timestamps.
They never award tokens or enter the solo ranking.

Quick Race assigns each heat a separate Durable Object. Live names come from Balagan or numbered guests. Solo districts change every sector and repeat after ten. Races change district every 500 m. Fuel continues beyond sector 100.

## Match preferences
Multiplayer groups players for up to two seconds and fills open seats with labelled bots. Leaving forfeits the seat. Live results are separate from solo rankings. Graphics resolution preferences and recent results stay on this device.

## Multiplayer settlement

First place can earn 2 tokens for up to 3 wins a day. At least two distinct signed-in players must actively compete. One paid win per pair per game each day. The four games share a 10-token daily limit, resetting at 00:05 UTC+3. The last prize may be smaller. No prize passes down if a guest or bot wins. Each qualifying participant needs 15 seconds of regular reports and at least three distinct progress samples. Only the server sends settlement requests, with a match ID for safe retries. Standings rely on validated client reports, not a fully server-simulated game.

## Aurora Village and race cues

Snowfall, lamps, a moon and aurora frame the opening. Themed lighting follows distance. Storm and neon stretches have covered sections. Orange circles mark incoming cargo. Passing close to a neighbouring obstacle gives up to 0.25× on the existing multiplier, never a wallet credit. Solo ramps secondary hazards in the middle and gives a breather near each sector end. An additional clear outer line when available carries a quarter more star value during the peak.

Collect gold, orange, blue, purple and large yellow stars for 1, 2, 5, 10 and 20 units. The pickup count is weighted before applying the existing 20-unit fuel threshold. Pulse stays on its firing lane and travels faster than the train. Reduced motion suppresses camera roll, speed zoom, shake, streaks and sparks. High graphics adds directional shadows.
