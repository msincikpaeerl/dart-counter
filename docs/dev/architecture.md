# Architecture

Components of Dart Counter and how they fit together. The reasons for each choice are in [ADR 0002](../adr/0002-technology-stack.md); the decision process is in [ADR 0001](../adr/0001-record-architecture-decisions.md).

## Stack

TypeScript on Node.js 24, Fastify, PostgreSQL 17. Only two services run: the **app** and **PostgreSQL**. There is no cache, queue, reverse proxy or separate front-end server. Dependencies are kept to the minimum: Fastify (with its multipart and static plugins) and the `pg` driver.

## Components

```
Browser (phone/tablet)
   │  HTML pages, JSON API, uploaded files
   ▼
app (Fastify)  ── src/server/
   ├─ pages        GET /
   ├─ JSON API     GET /api/health, POST /api/uploads
   ├─ files        /uploads/<name>, stored in UPLOAD_DIR (a volume)
   └─ database     src/server/db.ts ──► PostgreSQL
scoring rules   src/scoring/  (pure TypeScript, used by the server)
```

- `src/server/app.ts` builds the Fastify app from a `Database` and an upload directory, so tests can inject a stub database.
- `src/server/db.ts` is the only code that talks to PostgreSQL. It also applies the schema migrations at startup (see [database](database.md)).
- `src/scoring/` holds the X01 rules. It has no UI, server or database dependency; ESLint forbids those imports there.
- Uploaded files (player photos) are written to `UPLOAD_DIR`, which is a Docker volume in production, and served under `/uploads/`.
- Games: routes in `src/server/games.ts`. The browser never computes scores: each action is sent to the server, which stores the dart in `darts` and answers with the full game state computed by the scoring engine (`getGameView`, `suggestCheckout`). `GET /api/games/:id` (state), `POST /api/games/:id/darts` (`{sector, multiplier}`; a miss is `{sector: 0}`), `DELETE /api/games/:id/darts/last` (undo), `DELETE /api/games/:id` (deletes a finished or abandoned game for good, 409 when in progress; `game_players` and `darts` go with it by `ON DELETE CASCADE`), `POST /api/games/:id/rematch` (same players and mode, new random order). Around the world games (`game_type = 'around_the_world'`, see `src/scoring/around-the-world.ts`) go through the same routes: `viewOf` in `games.ts` returns the same `GameView` shape for both types (`remaining` = targets hit), and the state also carries `progress`, `target` and `dartsThrown` (darts per player since the start); the darts of the current visit are labelled with the target hit or `M`. Around the world goes on after the winner: `getAroundTheWorldView` skips the players who finished, returns `finishers` (in order) and `round`, and `currentPlayer` is null only when everybody has finished; the game is `finished` in the database from the winner's last dart (`setWinner` is called only when the winner appears or disappears). The state carries `ranking` and `justFinished` (the page shows the end window with **Continuer**). For around the world, `POST /api/games/:id/darts` also takes `{target: true}`: the server records a dart on the target that is current when it arrives (the keypad's target button uses it). Statistics (`src/server/stats.ts`): finished games of every type are grouped per type and per combination of options (X01 start score + the player's own finish, Tour du monde level, Bataille hit points); `GET /api/stats/players/:id` returns `groups`, and `/api/stats/players` and `/api/history` take an optional `?type=x01|around_the_world|battle`. X01 groups carry the full figures, around the world groups add the darts needed to finish (`computeAroundTheWorldStats`: best, average, games finished), Bataille games played/won only (`computeWinStats`). The game page is `public/partie.html`, `partie.css`, `partie.js`. X01 games take `legs` and `sets` ("best of" counts, default 1): `getGameView` replays the legs (a checkout wins the leg, scores reset, the opener moves on at each leg; a majority of legs wins the set, a majority of sets the game) and returns `legsWon`, `setsWon`, `leg`, `set`, `round`, and each visit's `leg` and `set`; the state adds `legWon` (leg or set just won).
- Players: routes in `src/server/players.ts` (`/api/players`, create/edit with a multipart form, `/api/players/:id/archive`); photos are resized to 512 px by `src/server/photos.ts` with `sharp` ([ADR 0004](../adr/0004-player-photos-and-web-pages.md)).
- Statistics: routes in `src/server/stats.ts` (`GET /api/stats/players`, `/api/stats/players/:id`, `/api/history[?playerId=]`, `/api/history/:id`). Figures are computed on demand by the pure `computePlayerStats` (`src/scoring/stats.ts`) from the stored darts of games with status `finished` (read through `db.listFinishedGames()`); abandoned and in-progress games are never read, and archived players are kept. The 3-dart average is points ÷ darts × 3 over all darts, a bust visit counting its darts with 0 points. The page is `/statistiques` (`public/statistiques.html`, `.css`, `.js`).
- Pages: plain HTML/CSS/JS in `public/` (copied into the Docker image), served under `/static/`; the players page is `/joueurs`. Rules a page needs that are worth testing live in small scripts free of the page, run in a `vm` sandbox by the unit tests: `public/keypad.js` (keypad keys) and `public/order.js` (`PlayOrder`: order of play for "Qui commence ?", random or chosen, and the Bataille starter).

## Scoring module

`src/scoring/` exposes (through `index.ts`):

- `applyTurn`, `dartValue`: score one visit of up to three darts.
- `createGame`, `throwDart`, `undoDart`, `getGameView`: a game is its configuration plus the list of darts thrown. `getGameView` replays the darts to give each player's remaining score, the visits, whose turn it is, the darts left in the visit and the winner. Undo simply removes the last dart, so it works across visits and undoes a bust or a win.
- `battle.ts`: Bataille, two teams with 500, 1000 or 2000 hit points. A visit takes its score off the other team; the first team at zero loses.
- `suggestCheckout(remaining, dartsLeft)`: a finish for 170 or less, using the fewest darts, preferring D20, D16, D8 and avoiding the bull unless needed. It returns `null` above 170, for bogey numbers (169, 168, 166, 165, 163, 162, 159) and when the darts left are too few. `formatDart` gives labels such as `T20`, `D16`, `Bull`.

X01 rules: 3 darts per visit, single in, double out (the bull counts as a double). A visit is a bust when the score goes below 0, leaves 1, or reaches 0 without a double; a bust scores 0, restores the score and passes the turn at once.

## Testing

Where each kind of test runs is described in [testing](testing.md). Tests that need PostgreSQL run in CI only.
