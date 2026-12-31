# Working on Team Minimap (guide for coding agents)

Read this before you change anything. It holds the house rules and a map from each feature to its code, so you can open the right files without reading the whole project first. When you add, move or rename a feature, update the map at the end of this file in the same change.

## What the project is

A small React + TypeScript app that shows where the team works today, on a 2D and a 3D map, with a basketball arcade in the park. One API (`server/core.ts`) runs in two places:

- **Node.js** (`server/server.ts`): data is kept in a JSON file, `data/data.json`. Used locally and in Docker.
- **Cloudflare Workers** (`worker/index.ts`): the same data is kept as one value (key `data`) in the `Minimap` Durable Object named `team`. Only `main` is deployed.

Features with their own data live in their own folder (`server/basketball/`, `server/vote/`, `server/fund/`, `server/celebrate/`, `server/pet/`, `server/points/`, `server/shop/`, `server/tet/`, `server/newyear/`) and keep their own file (`data/basketball.json`, `data/vote.json`, `data/fund.json`, `data/celebrate.json`, `data/pet.json`, `data/points.json`, `data/shop.json`, `data/tet.json`, `data/newyear.json`) or storage key (`basketball`, `vote`, `fund`, `celebrate`, `pet`, `points`, `shop`, `tet`, `newyear`).

`core.ts` never knows where data comes from or goes to. The host hands it `saved`, `save()` and `onChange()`, and does the same for each feature. A feature's `save()` may return a promise: on Cloudflare it resolves once the write is stored.

## House rules

### Keep it simple, clean and robust
- Write the smallest change that solves the task, and don't build for needs nobody has asked for yet.
- Don't add a dependency when a few lines will do. The Node server uses built-ins only, and should stay that way.
- Check every value that comes from a request on the server (types, lengths, limits), like the `clean*` functions in `core.ts` do. Throw `ApiError(status, message)` for bad input. Never trust the browser.
- Messages shown to people are plain, short sentences that say what to do next.
- Keep logic that doesn't touch React, the DOM or three.js in `src/lib/*.ts` or `shared/*.ts`, with a `*.test.ts` next to it. That is how the picker, layout, ambience, status, drawing, wander, basketball and voting rules are built. A `shared/*.test.ts` is type-checked by `server/tsconfig.json`, like the server's tests.
- Comments say *why*, in plain words. Every file starts with a comment that says what it is for. Keep that comment, and write one for every new file.
- TypeScript is run directly by Node (type stripping), so use erasable syntax only: no `enum`, no `namespace`, and no constructor parameter properties. Import local files with their `.ts` / `.tsx` extension.
- Keep 2D and 3D in step. A change to how the map looks or behaves usually needs both `src/map/Map2D.tsx` and `src/map/scene3d.ts`, so put the shared rules in `src/lib/`. Every 3D view must still work in 2D when WebGL is missing or lost (`supportsWebGL`, `watchContextLoss`).

### UI: a heavy feature gets its own page
- A small control or panel can go into an existing page.
- A big feature (a game, a dashboard, an editor, anything with its own state or 3D scene) gets **its own page** instead of making `MonitorPage`, `MePage` or `AdminPage` bigger. Steps:
  1. Add `src/pages/<Feature>Page.tsx`, starting with a one-line comment about what it is for.
  2. Add the path to the `switch` in `src/main.tsx`, and load the page with `lazy()` so other pages don't download it.
  3. Add the path to `PAGES` in **both** `server/server.ts` and `worker/index.ts`. If you miss one, the page returns 404 on that host.
  4. Add a row to the Pages table in `README.md`.
- If the feature must open from the map (as the arcade does), keep only a small entry point on the map, such as a button or cabinet, and link to the page or `lazy()`-load the rest.
- Load three.js scenes and other heavy components with `lazy()`, as `Map3D`, `ClawMachine3D` and `BasketballCourt3D` are loaded.
- Use the shared controls in `src/styles/ui.ts` and the tokens in `src/styles/theme.ts` before making new ones.

### API and data: a new feature gets its own module and its own data file
Don't add new features to `server/core.ts` or to the main `Data` / `data.json`. For example, game scores belong in `data/<game>.json`, not in `data.json`. **Copy `server/basketball/`**: it is the working example of everything below.

Layout for a feature called `<feature>`:

| What | Where |
|---|---|
| API and rules | `server/<feature>/core.ts`: `create<Feature>({ saved, save, team, now })` returns `{ handle, save, feature }`. `handle(req)` answers only `/api/<feature>/...` and returns `null` for any other path. |
| Tests | `server/<feature>/<feature>.test.ts` (`npm test` finds it, and `.dockerignore` already leaves out `server/**/*.test.ts`) |
| Types and rules shared with the browser | `shared/<feature>.ts` |
| Data on Node.js | `data/<feature>.json`, next to the main data file: `path.join(path.dirname(dataFile), '<feature>.json')`. Write a `.tmp` file and rename it, as `server.ts` does. |
| Data on Cloudflare | Its own storage key `<feature>` in the same Durable Object: `ctx.storage.get('<feature>')` / `ctx.storage.put('<feature>', ...)`. Never write it into the `data` value. |
| Page | `src/pages/<Feature>Page.tsx` (see the UI rules above) |

How to connect it (see how `basketball` is wired):
- In **both** `server/server.ts` and `worker/index.ts`, create the feature after the core with `team: core.team`, call `core.attach(feature.feature)`, and try its `handle` first: `(await feature.handle(req)) ?? (await core.handle(req))`. Give it its own `save`.
- To know who is calling, use `team.player(req)` (throws a 401), `team.members()`, `team.sign(purpose, text)` and `team.requireAdmin(req)` (`Team` in `core.ts`). `team.places()` and `team.whereabouts()` read where people are, and `team.resetAt()` is the morning reset time. Never copy the PIN, token or lock logic. If a feature needs more from the team, add it to `Team`.
- `core.attach` takes a `TeamFeature` (`core.ts`), which does two jobs:
  - **Backups:** the feature's data goes into the admin's one backup file under its `key`. `checkBackup` checks it against the people in that backup (throw `backupError`) before anything changes, then returns a restore function.
  - **Deleted people:** `forget(usernames)` drops what the feature keeps about them.
- Moving data that used to live in `data.json`: take it out of the saved team data before `createCore` reads it (as `takeOldBasketball` does), and save the feature's own copy before the team's is written again.
- If a reply tells someone their data is stored (a score, a payment, a booking), `await` the save before replying, and undo the change in memory if the save fails. Put changes in a queue, so saves happen one at a time (`queue` / `saveOrUndo` in `server/basketball/core.ts`).
- A Cloudflare value can be at most 2 MB. Keep feature data small, cap list lengths, and drop old entries.
- Keep per-person data in a `Map`, not a plain object: a username such as `__proto__` breaks a plain object.
- Live updates: send the feature's own `onChange` events over the existing `/api/events` stream with an event name (`event: <feature>`), or poll. Don't put feature state into `TeamState`. On Node `/api/events` is an SSE stream; on Cloudflare it is a WebSocket carrying `{ event, data }`.
- On Cloudflare the object is billed for all the time it is awake, so it must be able to sleep while maps are open: no `setInterval` or long `setTimeout` in anything the Worker runs. It forgets its memory at every sleep, so whatever must outlast one (when something was last fetched, lockouts, what maps were last told) has to be stored. While a map is open an alarm wakes it every 5 minutes. A feature that tells maps about a new day from memory must also be sent from `tellNewDay` in `worker/index.ts`.
- Things that must happen at a set time: Node runs `runTimedChanges` every 30 s, but a Durable Object sleeps (with a map open it runs them every 5 minutes) and has **only one alarm**. Add the feature's next time to the time `syncAlarm` sets (the earliest time wins), and run the feature's catch-up from `runTimedChanges` in both hosts. The daily reset always goes first.
- Docker copies the whole `server/` folder, so a new feature folder needs no Dockerfile change.

### Before you finish
Run all three. CI (`.github/workflows/check.yml`) runs the same commands on every pull request:

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run build
```

`npm test` runs `scripts/run-tests.ts`, which fails if no tests ran and stops a test that hangs for 2 minutes. `worker/worker.test.ts` starts the real Worker in workerd, so test anything only the Worker does (storage, alarms, routing) there.

To see a change: run `npm run dev:api` and `npm run dev` together (Vite at http://localhost:5173 sends `/api` to the API), or run `npm run dev:cf` for the Cloudflare version. `npm run test-members` adds 20 pretend users.

- Update `README.md` when what people do or set up changes.
- Branch from `main`. Don't commit to `main` or push without being asked.

## Feature map

Paths are from the project root. Function names are given instead of line numbers, because line numbers change. Inside a table, a bare file name such as `core.ts` means the file named in full above it.

### Hosts and plumbing
| Feature | Code |
|---|---|
| Team API routes, data shape (`Data`), validation, `ApiError` | `server/core.ts`: `createCore` → `route()`; the routes are `if (route === 'METHOD /api/...')` blocks; `handle()` and `errorResponse` turn errors into JSON |
| What features may use from the team | `core.ts`: `Team` (`core.team`: `player`, `members`, `sign`, `requireAdmin`, `places`, `whereabouts`, `resetAt`), `TeamFeature` (`core.attach`), `backupError`, `safeEqual` |
| Node server: static files, data files, SSE, timers | `server/server.ts`: `createApp` (`readFile` / `writeFile`, `answer`, `openEvents`, `sendAll`, `voteEvent`, `fundEvent`, `celebrateEvent`, `petEvent`, `pointsEvent`, `shopEvent`, `tetEvent`, `teamChanged`, `serveStatic`, `runTimedChanges`, `start`) |
| Cloudflare Worker + Durable Object | `worker/index.ts`: default `fetch` (routing, `PAGES`), class `Minimap` (storage keys `data`, `memory` (the core's `CoreMemory`: weather and lockouts), `shownDay`, `basketball`, `vote`, `fund`, `celebrate`, `pet`, `points`, `shop`, `tet` and `newyear`, `alarm`, `catchUp`, `runTimedChanges`, `tellNewDay`, `syncAlarm` (`WAKE_EVERY_MS`), hibernating WebSockets in `openEvents` / `sendAll`), `message`, `refuseEvents` (pages from before WebSockets, other websites) |
| Cloudflare settings (vars, bindings, build) | `wrangler.jsonc`; it builds the pages with `npm run build:cf`, whose mode makes `hooks.ts` pick the WebSocket (`TRANSPORT`) |
| Docker | `Dockerfile`, `docker-compose.yml` (data volume `minimap-data` → `/app/data`, holding `data.json`, `basketball.json`, `vote.json`, `fund.json`, `celebrate.json`, `pet.json`, `points.json`, `shop.json`, `tet.json` and `newyear.json`), `.dockerignore` |
| Types sent to the browser | `shared/types.ts` (`TeamState`, `TeamUser` (its `fund`, `celebration` and `wear` are added by the browser, never sent), `ScheduledChange`, `Weather`, ...) |
| Character design (body color), line and accessory types | `shared/look.ts` |
| Frontend entry and page switch | `src/main.tsx` |
| Fetch, live updates, errors in the browser | `src/lib/api.ts` (`api`, `subscribe`, over `connectStream` on Node or `connectSocket` on Cloudflare, with `PING` / `PONG` from `shared/live.ts`; it also takes features' named events such as `vote`, `fund`, `celebrate`, `pet`, `points`, `shop` and `tet`, `errorText`), `src/lib/hooks.ts` (`useTeamState` gives the state, with each user's fund standing, today's celebration and what they wear added, the votes, the fund, the celebrations, the office cat, everyone's points and the Tết wishes, `useNow`, `useAmbience`, ...) |
| Keeping a page up when a lazy part fails | `src/components/Guard.tsx` (used by `MonitorPage.tsx` and `FittingRoom.tsx`) |
| Styles and shared controls | `src/styles/theme.ts`, `src/styles/ui.ts`, `src/styles/GlobalStyle.ts` |
| 3D support and lost-context fallback | `src/lib/webgl.ts` (`supportsWebGL`), `src/lib/contextLoss.ts` (`watchContextLoss`, 10 s wait) |
| CI (read-only token, safe for pull requests from forks) | `.github/workflows/check.yml` |
| Guide and pull request template for outside contributors | `CONTRIBUTING.md`, `.github/pull_request_template.md` |

### Auth
| Feature | Code |
|---|---|
| Admin password check and lockout | `core.ts`: `requireAdmin`, `checkLock`, `recordFailure`; header `x-admin-password` |
| Claim a username with a PIN, log in, tokens | `core.ts`: routes `POST /api/claim`, `POST /api/login`; `tokenFor`, `userFromToken` (reads the token from the end, because usernames can contain dots), `signature` |
| Browser side | `src/lib/session.ts`: `useSession` / `storeSession`; session retention rules in `src/lib/sessionRules.ts` with `sessionRules.test.ts` (validated with `GET /api/me`, `localStorage` key `minimap.auth`, also read by the arcade); `AdminPage.tsx`: `readSavedPassword` (`minimap.admin`) |

### Monitor page (`/`)
| Feature | Code |
|---|---|
| Page, filters, people list, 2D/3D switch | `src/pages/MonitorPage.tsx`: `MonitorPage`, `PeopleList`, `chooseMode`, `chooseFilter` |
| Where rooms and seats go (both maps), park space kept for votes, arcade, picker and the market stall, the seat kept free for the Tết tree | `src/lib/layout.ts`: `computeLayout` (`keepCorner`), `FIXED_ZONES`, `placeGroup`, `noticeBoardSpot`, `parkActivities`, `standingArea` |
| Park tree placement (stable random positions shared by both maps) | `src/lib/parkTrees.ts`, `src/lib/parkTrees.test.ts`, tree art in `src/map/decor.tsx` |
| 2D map | `src/map/Map2D.tsx` (`ZoneRoom`, `Person`, `StreetDecor`), furniture `src/map/decor.tsx` |
| 3D map | `src/map/Map3D.tsx` (React around the scene, 2D fallback), `src/map/scene3d.ts` (`createScene3D`: rooms, lights, weather, camera) |
| 3D characters (map, claw machine, arcade, assembly) | `src/map/character3d.ts` (`createCharacterBuilder`; `animateWear` moves everything that moves, called every frame by each view unless motion is reduced; `fadeWear` for the particles; what is made for one person is freed when their body material is disposed). The rule for 3D: paint what is part of the skin (eyes, mouth, cheeks, a tattoo, the fund's patches: `src/lib/facePaint.ts`), build what is put on as real parts (`src/map/wear3d.ts`), and move effects with particles (`src/lib/wearFx.ts`, `src/map/wearFx3d.ts`) |
| 3D wandering | `src/lib/wander.ts` |
| Street traffic, right-side lanes, spawning, yielding, pedestrian escape strips and daylight head/rear lights | `src/lib/traffic.ts`, `traffic.test.ts`; 2D `src/map/Traffic2D.tsx` and `Map2D.tsx`; 3D `src/map/traffic3d.ts` and `scene3d.ts` (`dodgeTraffic`); reduced-motion cars use `parkedTraffic` |
| Person badge and detail card (with `CardParty` and `CardPoints`) | `src/components/Badge.tsx`, `src/components/DetailCard.tsx` |
| Your own name stands out (the logged-in person, the map's `mover`) | `Badge` `me` → `BadgeName` `$me` / `data-me` in `Badge.tsx`; 2D `Person` in `Map2D.tsx` (`me` from `drag`, raised over neighbours); 3D `Map3D.tsx` (`me={user.username === mover}`, kept when Names is off) |
| Map props and focus requests (and the votes, vote marks, reactions and the mover the maps get) | `src/map/types.ts` |
| Drag yourself to another room (the logged-in person only): which room is under a point, the place to send, the move shown before the server agrees | `src/lib/dragMove.ts` (`zoneAt`, `dropPlace`, `moverFor`, `withMove`, `createPress`: a press becomes a drag); `MonitorPage.tsx` (`moveMe` sends `PATCH /api/me`, pending move, `MoveNote`); 2D: `Map2D.tsx` (`useDrag`, which listens on the window so a quick flick isn't lost, the room's `$dropTarget`); 3D: `scene3d.ts` section "Dragging yourself to another room" (`setMover`, `onHoldStart`, `letGo`), `Map3D.tsx` (`[data-drop-target]`, `[data-mover]`) |
| Side panel: clocks, weather, QR code, a vote's last-hour countdown | `src/components/InfoPanel.tsx` (`VoteCountdown`) |
| Recent updates card: the latest place and status changes, each for 5 minutes. Built in the browser from each user's `updatedAt`, so the server keeps no feed | `src/lib/recentUpdates.ts` (`diffUpdates` between two live states in a row, `seedUpdates` for a page that has just opened or was cut off for a while, `mergeUpdates`, `visibleUpdates`, `closeTime`, `updateText`, `agoText`), `src/components/RecentUpdates.tsx` (its live region stays in the page while the card is hidden); `MonitorPage.tsx` (`lastLive`, `missedStates`, `closeRecent` with key `minimap.recentClosed`, `RecentCard` for where it sits: clear of the notes, the 3D map's `CameraHint` and its `[data-vote-result]` link); `core.ts`: `updatedAt` moves only with a place or status (`isWhereabouts` in `PATCH /api/me`, `runScheduledIfDue`), never in `runResetIfDue` |

### Time of day and weather
| Feature | Code |
|---|---|
| Fetch weather and sun times (Open-Meteo), city search | `core.ts`: `refreshWeather`, `searchPlaces`, `sunTimes`; route `GET /api/admin/places` |
| How light / warm / wet the town looks | `src/lib/ambience.ts` (`ambience`, `conditions`, `previewTime`) |
| Shared foreground weather layer (2D and 3D) | `src/map/WeatherOverlay.tsx`, ordering in `src/map/layers.ts` |
| 3D daylight, night lights, weather | `scene3d.ts`: sections "Daylight", "Lights that come on after dark", "Weather" |
| Daylight/weather switches | setting `mapWeather` (`core.ts` → `PATCH /api/admin/settings`); `MonitorPage.tsx` key `minimap.weather` |

### User pages (`/me`, `/account`)
| Feature | Code |
|---|---|
| Pick a username, enter a PIN | `src/components/MemberEditor.tsx`: `PickPanel`, `PinPanel` |
| Status, place and scheduling on `/me`; nickname, character, fund preferences and logout on `/account`; home dialogs | `MemberEditor.tsx`: shared forms and login gate; lazy `MemberDialog.tsx` in `MonitorPage.tsx`; standalone `MePage.tsx` and `AccountPage.tsx`; `PATCH /api/me` in `core.ts` returns `MeUpdateResult` with public member values |
| Character color and wardrobe (what they own from the shop) | `src/components/CharacterEditor.tsx`, `src/lib/look.ts` (`lookFor`, `userLook`); server `cleanLook`. Lines on the body, 2D and 3D: `src/lib/drawing.ts` |
| Applying confirmed edits immediately | `src/lib/memberUpdates.ts` (`replaceSavedMember`) and tests; `useTeamState` callbacks in `hooks.ts`; `FundPanel.tsx` applies its API response |
| Mochi character art (2D) | `src/components/Mochi.tsx` |

### Scheduled changes ("Leaving early")
| Feature | Code |
|---|---|
| Schedule, edit or cancel a move to Out of Office | `MemberEditor.tsx`: `SchedulePanel`; field `scheduled` on `PATCH /api/me` |
| Server rules | `core.ts`: `cleanSchedule` (must be before the next reset), `runScheduledIfDue`, `nextScheduledAt`, `savedSchedule` (backups), `SCHEDULED_PLACE` |
| Running on time | `server.ts` `runTimedChanges` (every 30 s); `worker/index.ts` `alarm` + `syncAlarm` |
| Showing it | `src/lib/status.ts` (`shownStatus`, `scheduledText`, `nextInstant`, `clockTime`, `timeInputValue`); used by `Badge.tsx`, `DetailCard.tsx`, `MonitorPage.tsx` |

### Admin page (`/admin`)
| Feature | Code |
|---|---|
| Log in | `src/pages/AdminPage.tsx`: `LoginPanel`; `GET /api/admin/check` |
| Add, release, delete usernames | `AdminPage.tsx`: `AddUserForm`, `TeamPanel`; `POST /api/admin/users`, `POST /api/admin/users/:name/release`, `DELETE /api/admin/users/:name` |
| Team address, clocks, office location | `AdminPage.tsx`: `AddressForm`, `ClocksForm`, `OfficeForm`; `PATCH /api/admin/settings`, `cleanPublicUrl` / `cleanClocks` / `cleanOffice` |
| Backup and restore (includes schedules, and each attached feature under its key) | `AdminPage.tsx`: `BackupPanel`; `GET/PUT /api/admin/data`, `checkBackup`, each feature's `checkBackup` |

### Office assembly celebration
| Feature | Code |
|---|---|
| Attendance unlock, entrance timing, finale duration, formation | `src/lib/assembly.ts`, `src/lib/assembly.test.ts` |
| Map decorations and entry point | `src/components/AssemblyDecor.tsx`, `Map2D.tsx`, `Map3D.tsx`, `scene3d.ts`; roster snapshot and dialog in `MonitorPage.tsx` |
| Celebration, portal effects, office props | `src/components/TeamAssemble.tsx`, lazy `TeamAssemble3D.tsx`, `AssemblyProp.tsx`, `src/lib/assemblyProps.ts` |

### Basketball arcade
| Feature | Code |
|---|---|
| Game rules shared by browser and server (timing, aim, scoring, replay, ranking, week) | `shared/basketball.ts` (`replay`, `shoot`, `rank`, `weekKey`, `ROUND_MS`, `MAX_ROUND_SCORE`) |
| API: leaderboards, signed round tickets, score check | `server/basketball/core.ts`: `createBasketball` → `route()` with `GET /api/basketball`, `POST /api/basketball/round`, `POST /api/basketball/score`; `boards`, `queue`, `saveOrUndo` |
| Stored data | `BasketballData` (`records`, `rounds` by username): `data/basketball.json` on Node, key `basketball` on Cloudflare |
| Backup part, deleted people, moving old data | `server/basketball/core.ts`: `feature` (`checkRecords`, `forget`), `takeOldBasketball` |
| Game dialog, round flow, retry, leaderboards | `src/components/Basketball.tsx` (loaded with `lazy()` on the first Play in `MonitorPage.tsx`, inside `Guard`) |
| 2D court, with the 3D court loaded lazily | `src/components/BasketballCourt.tsx` (`ballPose`), `src/components/BasketballCourt3D.tsx` |
| Court lines, crowd and banners | `src/lib/basketballCourt.ts`, `src/lib/basketballCast.ts` (`pickTeammates`, `pickCrowd`) |
| Cabinet on the map with its Play button | `src/map/ArcadeCabinet.tsx` (`ArcadeCabinet2D`, `ArcadePlay`), `src/map/arcade3d.ts` (`createArcadeCabinet`) |
| Tests | `server/basketball/basketball.test.ts` (including moving old scores), `src/lib/basketball.test.ts`, `src/lib/basketballCast.test.ts`, the arcade test in `worker/worker.test.ts` |

### Voting
| Feature | Code |
|---|---|
| Rules shared by browser and server (limits, open or closed, `clean*` checks, the safe view, results and ties, map summaries, banner text) | `shared/vote.ts` (`isOpen`, `canVote`, `cleanNewVote`, `cleanBallot`, `cleanOption`, `toView`, `results`, `mapSummary`, `latestResult`, `waitingVoters`, `waitingVotes`, `resultText`) |
| API: create, ballot, options, extend, close early, delete; queue with undo; caps of 30 open and 100 closed | `server/vote/core.ts`: `createVote` → `route()` with `GET/POST /api/vote`, `PATCH/DELETE /api/vote/:id`, `POST /api/vote/:id/ballot`, `POST /api/vote/:id/options`, `POST /api/vote/:id/close` (creator or admin; sets `endsAt` to now); `change` (queue, save, undo), `prune`, `views` |
| Stored data | `VoteData` (`votes`, ballots as pairs): `data/vote.json` on Node, key `vote` on Cloudflare. Open or closed is never stored: it comes from `endsAt` and the time, so there is no timer or alarm |
| Backup part, deleted people | `server/vote/core.ts`: `feature` (`checkVotes`, `forget`) |
| Live updates | `onChange` → `event: vote` on `/api/events` (public views only, never `mine`), also sent when a stream opens |
| Page `/vote`: tabs, form, cards (Close now, Change end time, Delete), bar results, deep link | `src/pages/VotePage.tsx` (lazy in `main.tsx`), `src/components/VoteForm.tsx`, `src/components/VoteCard.tsx`, `src/components/VoteResults.tsx`; `useNow(ms, votes)` in `hooks.ts` reads the clock again on each update, so an early close shows at once |
| The saved login and admin password the page reads | `src/lib/savedLogin.ts` (`savedLogin`, `savedAdminPassword`) |
| Share a vote's link (team address first, share sheet, then clipboard, then shown to copy by hand); a missing linked vote | `src/lib/voteShare.ts` (`shareLink`, `shareVote`), `share` in `VoteCard.tsx`; `missing` in `VotePage.tsx` |
| Times in words, quick end picks | `src/lib/voteTime.ts` (`endsText`, `timeLeft`, `quickEnds`, `localInputValue`) |
| Notice board (both maps) | `src/lib/noticeBoard.ts` (`boardNotes`, `countdown`, `voteLink`), `src/map/NoticeBoard2D.tsx` (also `NoticeBoardLink`, the 3D board's keyboard link), `src/map/noticeBoard3d.ts` (canvas texture, `linkAt` for raycast); in `scene3d.ts`: `drawBoard` |
| Results banner and "hasn't voted" marks | `MonitorPage.tsx` builds `VoteMarks` (switch `minimap.voteMarks`); 2D: `src/map/ResultBanner2D.tsx`, `src/components/BallotMark.tsx` (on `Badge`); 3D: `src/map/blimp3d.ts`, `scene3d.ts` `setVoteMarks`, `markBallot`, `animateVoteMarks`; `DetailCard.tsx` lists pending votes |
| Character reactions | `src/lib/voteReactions.ts` (`reactions`), planned in `MonitorPage.tsx`; 2D: `Map2D.tsx` `usePlaying`; 3D: `scene3d.ts` `react`, `animateReaction`, `confettiAt`, with `hopHeight` from `wander.ts` |
| Ballot drop | `src/components/BallotDrop.tsx` (CSS and SVG, no three.js) |
| Tests | `shared/vote.test.ts`, `server/vote/vote.test.ts`, `src/lib/voteTime.test.ts`, `src/lib/voteShare.test.ts`, `src/lib/noticeBoard.test.ts`, `src/lib/voteReactions.test.ts`, `src/lib/savedLogin.test.ts`, the vote test in `worker/worker.test.ts` |

### Team fund looks
| Feature | Code |
|---|---|
| Rules shared by browser and server (tiers by months ahead, who may hide, reading the sheet's CSV, sheet links, name suggestions) | `shared/fund.ts` (`tierFor`, `canHide`, `shownTier`, `sheetId`, `csvUrl`, `parseSheet`, `suggestLinks`, `FUND_EVERY_MS`) |
| API: read the sheet, admin settings and links, hide my look | `server/fund/core.ts`: `createFund` → `route()` with `GET /api/fund`, `GET/PATCH /api/fund/admin`, `POST /api/fund/admin/refresh`, `PATCH /api/fund/me`; `refresh` (never throws, keeps the last rows on failure), `refreshIfDue`, `change` (queue, save, undo) |
| Stored data | `FundData` (`sheet`, `links`, `hidden`, last `rows`, `fetchedAt`): `data/fund.json` on Node, key `fund` on Cloudflare. Read hourly by a timer on Node; on Cloudflare when someone looks (`refreshIfDue` from `catchUp`), so no alarm of its own. `failed` keeps the last failed try, so a wake doesn't repeat it |
| Backup part, deleted people | `server/fund/core.ts`: `feature` (`checkBackup`, `forget`) |
| Live updates | `onChange` → `event: fund` on `/api/events`, also sent when a stream opens; `useTeamState` adds it to users with `withFund` |
| What each tier wears (lines on the body, mouth, headwear, cloud, fly, sparkles) | `src/lib/fundLook.ts` (`fundArt`, `userFundTier`, `withFund`); `Look.fund` in `src/lib/look.ts` |
| Drawing it | 2D: `src/components/Mochi.tsx` (`TOP_HAT`, `CROWN`, `RAIN_CLOUD`, `FLY`, `SPARKLES`, `MOUTHS`); 3D: `painted` lines through `src/lib/facePaint.ts` (over an outfit from the shop they get their own raised patch, `marksLayer` in `src/map/wear3d.ts`, so nobody can cover up a debt; tested in `src/map/shop3d.test.ts`), the suit, bow tie and monocle in `src/map/wear3d.ts` (`addWorn`), the rest in `src/map/character3d.ts` (`addTopHat`, `addCrown`, `addFundProps`); `scene3d.ts` `designKeyOf` (redraw on change), `labelHeight` (name above the cloud); arcade `BasketballCourt.tsx` |
| Admin panel, account panel, title on the card | `src/components/FundAdminPanel.tsx` (on `AdminPage.tsx`), `src/components/FundPanel.tsx` (in `MemberEditor.tsx`), `CardFund` in `DetailCard.tsx` |
| Tests | `shared/fund.test.ts`, `server/fund/fund.test.ts` (a pretend sheet through `fetchImpl`), `src/lib/fundLook.test.ts`, the fund test in `worker/worker.test.ts` |

### Office cat
| Feature | Code |
|---|---|
| Rules shared by browser and server (stages, good and quiet days, closing a day, mood, names, cat food, affection levels, words) | `shared/pet.ts` (`FOODS`, `MAX_FEEDS_A_DAY`, `AFFINITY_LEVELS`, `affinityLevel`, `affinityText`, `stageFor`, `rollOver`, `toView`, `moodOf`, `cleanName`, `dateIn`, `stageText`, `moodText`, `GOOD_DAY_FEEDS`, `STAGES`) |
| API: see it, feed it with food you have (3 times a day), name it (admin) | `server/pet/core.ts`: `createPet` → `route()` with `GET /api/pet`, `GET /api/pet/me`, `POST /api/pet/feed` (`food`; answers `{ pet, me }`), `PATCH /api/pet/admin`; `change` (closes past days first, then queue, save, undo), `tick`; `addFood` and `affinityOf` for the shop |
| Stored data | `PetData` (`name`, `day`, `fed`, `feeds`, `affinity`, `goodDays`, `quietDays`, and `food` people carry, which is never in the public view): `data/pet.json` on Node, key `pet` on Cloudflare. No alarm: `view()` works the new day out from the date, and `tick` (run from `runTimedChanges` in both hosts) saves it and tells open maps |
| Backup part, deleted people | `server/pet/core.ts`: `feature` (`checkPet`, `forget`) |
| Live updates | `onChange` → `event: pet` on `/api/events`, also sent when a stream opens; `useTeamState` gives it as `pet` |
| Where it sits, what the maps show, when it hops | `petSpot` in `src/lib/layout.ts`; `src/lib/petLook.ts` (`petShown`, `inMainOffice`, `newFeed`, `STAGE_SCALE`, `CAT`); planned in `MonitorPage.tsx` (`cheer`), passed as `pet` / `onPet` in `MapProps` |
| Visits and greetings by affection level | `src/lib/petLook.ts` (`pickVisit`, `greetingFor`, `GREETINGS`); 2D: `src/map/useCatVisit.ts`, `Map2D.tsx` (`catAt`, `smitten`), `OfficeCat2D.tsx` (`data-act`, `Hearts`); 3D: `scene3d.ts` (`nextCatSpot`, `greet`, `smitten`, `heartsAt`), `cat3d.ts` (`greet`) |
| Calling it over with a click on its body, while its name opens the card (Friend and up, only for the person logged in on this browser) | `src/lib/petLook.ts` (`comesTo`, `voiceFor`, `CatCall`); `MonitorPage.tsx` (`callCat`, `onCatHere`, switch key `minimap.catSound`), passed as `onCallCat` / `catCall` / `onCatHere` in `MapProps`; 2D: `useCatVisit.ts` (`comeTo`); 3D: `scene3d.ts` (`callCat`, `catCaller`) |
| Its voice | `src/lib/catVoice.ts` (`meow`, `doubleMew`, `sleepyMeow`: made from numbers, no files), the purr `src/assets/cat-purr.mp3`; played by `src/lib/catSound.ts` (`PARTS`: a Soulmate's purr starts with the meow and ends with the sleepy one; `readyCatSound` in the click, `playCat` when it arrives) |
| Drawing it | 2D: `src/map/OfficeCat2D.tsx` (`SittingCat`, `SleepingCat`, `CatArt`); 3D: `src/map/cat3d.ts` (`createOfficeCat`: the model, its sit, walk, sleep and roll poses, face by mood, tail, `still` for reduced motion), its fur `src/map/fur3d.ts` (`createFur`: thin layers in one draw call a part, from a shader), its colours, fur lengths, shape by age (`CAT_SHAPE`: a big cat is rounder and sleeker, never shaggier) and how much fur to draw at each size on screen (`furLayersFor`) in `src/lib/catCoat.ts`; the scene keeps one cat when it rebuilds the town, as making it is slow; placed, clicked and walked round the main office in `scene3d.ts` (section "The office cat": `nextCatSpot`, `animateCat`, using `wander.ts`; `setPet`), name-tag button in `Map3D.tsx` (`[data-office-cat]`) |
| Card and admin panel | `src/components/PetCard.tsx` (affection bar, a Feed button for each food; reuses `Card` and `place` from `DetailCard.tsx`), with the turning 3D cat in lazy `src/components/PetCat3D.tsx` (2D `CatArt` while loading or without WebGL), `src/components/PetAdminPanel.tsx` (on `AdminPage.tsx`) |
| Tests | `shared/pet.test.ts`, `server/pet/pet.test.ts`, `src/lib/petLook.test.ts`, `src/lib/catCoat.test.ts`, `src/map/cat3d.test.ts`, `src/lib/catVoice.test.ts`, the cat test in `src/lib/layout.test.ts`, the cat test in `worker/worker.test.ts` |

### Reward points
| Feature | Code |
|---|---|
| Rules shared by browser and server (settings and their checks, the rate of each room and its default, the cap all rooms share, office-hours minutes by day, the points day (from one `RESET_AT` to the next), when its office hours are over, closing a day with what was earned and fined, the zero floor, words) | `shared/points.ts` (`cleanSettings`, `roomRates`, `rateOf`, `officeMinutes`, `wallClock`, `pointsDay`, `officeHoursOver`, `uncredited`, `closeDay`, `pointsFor`, `addPoints`, `workdaysText`, `DEFAULT_SETTINGS`) |
| API: everyone's balances, my day, admin settings and hand changes | `server/points/core.ts`: `createPoints` → `route()` with `GET /api/points`, `GET /api/points/me`, `GET/PATCH /api/points/admin`, `POST /api/points/admin/adjust`; `step` (closes the day at the morning reset, starts and ends stays, notes check-ins, adds the day's points to the balances once office hours end), `credit`, `settle`, `change` (queue, save, undo; takes the time and the team when asked), `observe` / `tick`; `spend` and `refund` for the shop. No office network check: behind the company VPN everyone shares one public address |
| How it learns who moved | The core tells no feature, so both hosts call `observe()` from the core's `onChange` and `tick()` from `runTimedChanges` |
| Stored data | `PointsData` (`settings`, `balances`, open `day` with its `roster`, `checkedIn`, `minutes` (by person and room), and `credited`, open `stays`, `history` of 60 days, `adjustments`): `data/points.json` on Node, key `points` on Cloudflare. No alarm: running stays are counted when shown, the day's points are added on the first look after office hours end, and a day closes on the first look after the morning reset |
| Backup part, deleted people | `server/points/core.ts`: `feature` (`parse`, `forget`); `upgrade` turns data from when offices shared one rate into a rate for each room |
| Live updates | `onChange` → `event: points` on `/api/events`, also sent when a stream opens and whenever someone's points change (on each tick); `useTeamState` gives it as `points` |
| Page `/points`: your points and what you earned today, rules, your days, your purchases, hand changes | `src/pages/PointsPage.tsx` (lazy in `main.tsx`) |
| What an hour earns, on each room's name (both maps) | `src/components/RoomRate.tsx`, in `Map2D.tsx` (`RoomTitle`) and `Map3D.tsx` (`ZoneLabel`), from `rates` in `MapProps` |
| Points on a person's card: balance and points earned today | `src/components/CardPoints.tsx` (on `DetailCard.tsx`, given `points` from `MonitorPage.tsx`) |
| Admin panel | `src/components/PointsAdminPanel.tsx` (on `AdminPage.tsx`) |
| Tests | `shared/points.test.ts`, `server/points/points.test.ts`, the points test in `worker/worker.test.ts` |

### Marketplace
| Feature | Code |
|---|---|
| Catalog (items, slots, prices, rarity) and checks shared by browser and server. To sell a new item, add it here and its art below | `shared/shop.ts` (`ITEMS`, `SLOTS`, `DESK_SLOTS`, `CATEGORIES`, `itemOf`, `foodPrice`, `cleanEquipped`, `OLD_WORN`) |
| API: what everyone wears, my things, buy, wear | `server/shop/core.ts`: `createShop` → `route()` with `GET /api/shop`, `GET/PATCH /api/shop/me`, `POST /api/shop/buy`. Both hosts give it `wallet: points` and `cat: pet`. A purchase takes the points first, then hands the item over, and refunds if that fails |
| Stored data | `ShopData` (`owned`, `equipped`, latest `purchases`, all as pairs): `data/shop.json` on Node, key `shop` on Cloudflare |
| Moving old hats, glasses and mustaches out of `data.json`, and dropping old drawings | `takeOldWearing` in `server/shop/core.ts`, called before `createCore` in both hosts |
| Backup part, deleted people | `server/shop/core.ts`: `feature` (`parse`, `forget`) |
| Live updates | `onChange` → `event: shop` on `/api/events`, also sent when a stream opens; `useTeamState` adds `wear` to users with `withWear` |
| Page `/shop`: items, cat food, latest purchases | `src/pages/ShopPage.tsx` (lazy in `main.tsx`), `src/components/FoodArt.tsx`, `src/components/PurchaseList.tsx` (also on `/points`) |
| Fitting room, 2D or 3D (key `minimap.fitting`, else the map's `minimap.mode`) | `src/components/FittingRoom.tsx`, with the turntable in lazy `src/components/FittingStage3D.tsx` (reuses `character3d.ts`, `desk3d.ts` and `emote3d.ts`; 2D while loading, without WebGL or after a lost context) |
| Stall on the map that opens `/shop` | `src/map/MarketStall.tsx` (`MarketStall2D`), `src/map/marketStall3d.ts` (`createMarketStall`), its spot `parkActivities().shop` in `src/lib/layout.ts`; click through `onLink` in `scene3d.ts`, link `[data-market-stall]` in `Map3D.tsx` |
| Item art | Lines on the body: `src/lib/shopArt.ts` (`wearArt`, `SKINS`, `JERSEYS` for football colors and numbers in both views, `headroom`, `titleOf`, `frameOf`, `animOf`), all drawn in 2D; off the body in 2D: `src/components/WearArt.tsx` (moving parts: `data-wear` in `GlobalStyle.ts`), drawn by `Mochi.tsx`. In 3D: face items are painted from the same lines (`src/lib/facePaint.ts`: `faceStrokes`, `facePatch`, `isBlinking`; `createFace` in `character3d.ts`); headwear is `addHeadwear` in `character3d.ts`; glasses, mustache, whiskers, nose, outfits and static back pieces are `addWorn`, capes and wings `createBack`, in `src/map/wear3d.ts`; the premium wings and what they shed (star dust, pollen) are `createPremiumWings` in `src/map/premiumWings3d.ts`, moved by the rules in `src/lib/premiumWings.ts`; auras, special skins and their glints are `createAura`, `createSkinTexture` and `createGlints` in `src/map/wearFx3d.ts`, moved by the rules in `src/lib/wearFx.ts` |
| Desk things (computer, food, drink, gadget), in the Main Office only | `src/lib/shopArt.ts` (`deskOf`, `deskWear`); 2D: `src/components/DeskArt.tsx` (`Desk`, `DeskArt`, `DeskItemPicture`), drawn by `Map2D.tsx`, the shop and the account page; 3D: `src/map/desk3d.ts` (`createDesk`) and `src/map/deskItems3d.ts` (`addMeal`, `addDrink`, `addGadget`), with shape helpers shared with the character in `src/map/shopParts3d.ts`, placed by `buildDesks` in `scene3d.ts`, moved by `animateWear` |
| Name frames and titles | `src/components/Badge.tsx` (`FRAMES`, `BadgeName`, `BadgeTitle`), on both maps |
| Animations | Times and turns: `src/lib/emotes.ts` (`EMOTE_MS`, `emoteTurn`, `untilNextTurn`); 2D: `src/components/EmoteStage.tsx`, played by `Map2D.tsx` (`useEmotePlays`), `DetailCard.tsx` and the shop; 3D: `src/map/emote3d.ts` (`startEmote`), played by `scene3d.ts` (`animateEmote`) and the shop's `FittingStage3D.tsx` |
| Tests | `server/shop/shop.test.ts`, `src/lib/shopArt.test.ts` (catalog, art and animation times), `src/lib/facePaint.test.ts`, `src/lib/wearFx.test.ts`, `src/lib/premiumWings.test.ts`, `src/map/shop3d.test.ts` (models and moving parts), the shop test in `worker/worker.test.ts`, moving old items in `server/server.test.ts` |

### Birthdays and anniversaries
| Feature | Code |
|---|---|
| Rules shared by browser and server (valid dates, the team's day, leap days, the coming list, words) | `shared/celebrate.ts` (`isMonthDay`, `isDate`, `dateIn`, `fallsOn`, `celebrations`, `todayKind`, `wishesFor`, `celebrationText`, `todayText`, `whenText`, `UPCOMING_DAYS`) |
| API: my dates, anyone's dates (admin), send wishes | `server/celebrate/core.ts`: `createCelebrate` → `route()` with `GET /api/celebrate`, `GET/PATCH /api/celebrate/me`, `GET/PATCH /api/celebrate/admin`, `POST /api/celebrate/wish`; `change` (queue, save, undo), `tick` |
| Stored data | `CelebrateData` (`people` as pairs, today's `wishes`): `data/celebrate.json` on Node, key `celebrate` on Cloudflare. A new day needs no alarm: `tick` runs from `runTimedChanges` in both hosts and sends the new day to open maps, and old wishes are left out by their `day` |
| Backup part, deleted people | `server/celebrate/core.ts`: `feature` (`checkPeople`, `checkWishes`, `forget`) |
| Live updates | `onChange` → `event: celebrate` on `/api/events`, also sent when a stream opens; `useTeamState` adds `celebration` to users with `withCelebration` |
| Party hat and balloon | `src/lib/celebrateLook.ts` (`withCelebration`, `wishReactions`, `BALLOON`); `Look.party` in `src/lib/look.ts`; 2D `Mochi.tsx` (`PARTY_HAT_ART`, `Balloon`); 3D `character3d.ts` (`addParty`); `scene3d.ts` `designKeyOf`, `labelHeight`; arcade `BasketballCourt.tsx` |
| Side panel, card, confetti | `Celebrations` in `src/components/InfoPanel.tsx`; `src/components/CardParty.tsx` (on `DetailCard.tsx`, Send wishes); confetti planned in `MonitorPage.tsx` with `wishReactions` |
| Account and admin panels | `src/components/CelebratePanel.tsx` (in `MemberEditor.tsx`, account view), `src/components/BirthdayInput.tsx` (shared), `src/components/CelebrateAdminPanel.tsx` (on `AdminPage.tsx`) |
| Tests | `shared/celebrate.test.ts`, `server/celebrate/celebrate.test.ts`, `src/lib/celebrateLook.test.ts`, the birthdays test in `worker/worker.test.ts` |

### Christmas look
| Feature | Code |
|---|---|
| When it shows (all December, Santa and his sleigh included, by Vietnam's date), the `?season=` preview, light colours and twinkling, where the big tree and Santa stand, the sleigh's trips | `src/lib/season.ts` (`seasonOn`, `isFestive`, `previewSeason`, `twinkle`, `bulbSpots`, `christmasTreeSpot`, `christmasTreeReach`, `christmasTreeScale3d`, `parkGap`, `santaSpot`, `sleighProgress`), `src/lib/season.test.ts`; `useSeason` in `hooks.ts`, passed as `season` in `MapProps` from `MonitorPage.tsx` |
| 2D | `src/map/Christmas2D.tsx` (`ChristmasTreeArt`, `Pine`, `Snowman`, `HouseTrimmings`, `FairyLights` (the garland with bows and lights), `Holly` (on room names, also used by the 3D map's labels in `Map3D.tsx`), `LampTrimmings`, `Santa2D`, `Sleigh2D` with its `MagicTrail`, `twinkleStyles` on the map root); `FESTIVE_DECOR` in `src/map/decor.tsx` (the office tree's `crowdedWidth`: smaller once the room fills up); placed in `Map2D.tsx` (`ZoneRoom`, `StreetDecor`, `isCrowded`; snow on the roofs through `--snow`) |
| 3D | `src/map/christmas3d.ts` (`createChristmasTree`, `createPine`, `createSnowman`, `createWreath`, `addLightString` (garland, bows and lights), `createSanta`, `createSleigh`, `festiveMaterials`), with the bulbs shared with Tết in `src/map/bulbs3d.ts` (`bulbMaterials`, `lightBulbs`: bulbs are unlit materials dimmed nearly dark and back, so the twinkle shows in daylight); in `scene3d.ts` section "Christmas" (`setSeason`, after which the next `update` lays the town out and builds it again, as the season is in its build key and Map3D's update effect depends on `season`; `addChristmasTree`, `animateChristmas`, which also draws the sleigh's sparkle trail from its path), and `addTree`, `addOffice`, `addWfh`, `addOff`, `addLampPost` |
| Festive snowfall (both maps) | `festive` in `src/map/WeatherOverlay.tsx` (`FESTIVE_SNOW`) |
| The tree in the park's gap, and any pine the big tree's branches would reach, make way for the big tree | `parkTrees(park, { festive })` in `src/lib/parkTrees.ts`, using `christmasTreeReach` and `christmasTreeScale3d` (the 3D tree's size) in `season.ts` |
| How to add or change a seasonal look | `.claude/skills/seasonal-theme/SKILL.md` |

### New Year look and party
| Feature | Code |
|---|---|
| Rules shared by browser and server, all by Vietnam's clock: the party's phases (`countdown` from 23:00, `full` to 00:15 and each hour's first minute, `waves` to the end of 1 January), the presents' 15 minutes, points and jokes, and the years that have presents | `shared/newYear.ts` (`partyPhase`, `isMidnightParty`, `presentsOpen`, `PRESENT_YEARS`, `PRESENT_WISHES`, `presentPoints`, `presentWish`, `vietnamDay`) |
| API: the server's clock, my present, open a present | `server/newyear/core.ts`: `createNewYear` → `route()` with `GET /api/newyear`, `GET /api/newyear/me`, `POST /api/newyear/open`; `openOnce` (one present however fast people click), `change` (queue, save, undo). Both hosts give it `award: points.refund`. The box is stored as opened before the points are paid, and closes again if paying fails |
| Stored data | `NewYearData` (`year`, `opened` as pairs): `data/newyear.json` on Node, key `newyear` on Cloudflare. No timer or alarm: open or gone comes from the clock |
| Backup part, deleted people | `server/newyear/core.ts`: `feature` (`parse`, `forget`) |
| When the look shows (January until Tết's look), `?season=new-year` | `seasonOn`, `isNewYear` in `src/lib/season.ts` |
| The browser's party clock (the server's time, or a `?newyear=` preview), colours, the tower's spot, where boxes land (open ground, the same spots on both maps) and when | `src/lib/newYearLook.ts` (`partyNow`, `setServerTime`, `startPartyPreview` called in `main.tsx`, `isPartyPreview`, `towerSpot`, `clockHands`, `presentSpots`, `fallingBoxes`); `useOnPartyClock` and `usePartySecond` in `hooks.ts` |
| Fireworks: what flies, as numbers, and drawing it on a canvas over either map, names and buttons included | `src/lib/partyFireworks.ts` (`stepShow`, `launchRate`, `catDots`, `MAX_SPARKS`), `src/components/PartySky.tsx`; placed over the map by `MonitorPage.tsx`, not by the maps |
| The boxes on the map (`presents` / `onPresent` in `MapProps`) | 2D: `src/map/Presents2D.tsx`; 3D: `src/map/presents3d.ts` (`createPresents`), in `scene3d.ts` section "New Year" (`setPresents`, `planPresents`, `animatePresents`; people and the cat walk around `landingBoxes`) |
| Countdown, midnight greeting, present button; opening a present | `src/components/NewYearParty.tsx`, lazy `src/components/PresentDialog.tsx`, `src/components/GiftArt.tsx` |
| Decorations and the clock tower | 2D: `src/map/NewYear2D.tsx` (`ClockTower2D`, `NewYearLights`, `NewYearSpark`, `LampBalloons`), `NEW_YEAR_DECOR` in `decor.tsx`; 3D: `src/map/newYear3d.ts` (`createClockTower`, `createBalloons`, `addNewYearLights`), in `scene3d.ts` section "New Year" (`setTower`, `addClockTower`, `animateNewYear`); `parkTrees(park, { tower })` keeps its spot clear |
| The tower's song: any MIDI file | `public/new-year.mid` (written by `scripts/make-new-year-song.ts`), read by `src/lib/midi.ts` (`parseMidi`), played by `src/lib/midiPlayer.ts` (`playSong`, `stopSong`); `toggleSong` in `MonitorPage.tsx`, `tower` / `onTower` in `MapProps` |
| Firework and present sounds, made from numbers; the Sound switch | `src/lib/partySound.ts` (`readyPartySound` in a click, `playPartySound`); `MonitorPage.tsx` key `minimap.partySound` |
| Tests | `shared/newYear.test.ts`, `server/newyear/newyear.test.ts`, `src/lib/newYearLook.test.ts` (also the fireworks), `src/lib/midi.test.ts`, the presents test in `worker/worker.test.ts` |

### Tết look
| Feature | Code |
|---|---|
| Tết dates (Vietnam's calendar, UTC+7) and each year's season, from Tết − 21 days to Rằm tháng Giêng (Tết + 14), as day keys; a test fails a year before the table ends | `shared/tet.ts` (`TET_DAYS`, `TET_SEASONS`, `tetSeasonOn`, `addDays`), `shared/tet.test.ts` |
| When it shows (by Vietnam's date; December stays Christmas and the rest of January New Year), `?season=tet`; the fireworks days, Tết − 7 through mùng 3 (Tết + 2), are their own season `'tet-eve'` (the whole look plus fireworks), `?season=tet-eve` | `seasonOn`, `isTet` (true for both), `hasFireworks` (only `'tet-eve'`), `previewSeason` in `src/lib/season.ts`; `fireworksOn`, `FIREWORK_DAYS_BEFORE`, `FIREWORK_DAYS_AFTER` in `shared/tet.ts`; `isFestive` stays Christmas-only, so no snow, Santa or pines at Tết. Anything that switches on the season by name (`SEASON_DECOR` in `Map2D.tsx`) needs both Tết values |
| Main Office keeps its bottom-left seat free for the tree (both maps, from the shared layout) | `computeLayout(..., { keepCorner })` in `src/lib/layout.ts` (`seatsBesideCorner`, `freeCorner`), passed `keepCorner: isTet(season)` by `Map2D.tsx` and `scene3d.ts` |
| The tree's spot, colours and design (branches, blossoms, buds, lanterns, envelopes, light wires and bulbs, wish-card spots) as one 100 by 100 drawing both maps use | `src/lib/tetLook.ts` (`maiTreeSpot`, `MAI_MAX_SIZE`, `TET_COLOURS`, `TET_LIGHT_COLOURS`, `MAI_*`), `src/lib/tetLook.test.ts` |
| 2D | `src/map/Tet2D.tsx` (`MaiTreeArt`, `MaiTree2D`: the wishes' button, see below; lights from `--lamps`); `TET_DECOR` in `src/map/decor.tsx` (the front plant makes way); placed in `Map2D.tsx` (`SEASON_DECOR`, `maiTree`) |
| The town's shared rules: the câu đối's words, the fireworks' colours and show (ten bursts every 40 s, at most three at once), `fireworkPhase`, and how strongly they show (`fireworksLevel`: only once properly dark by daylight, not lamps; none in a thunderstorm; dimmer in rain, snow and fog) | `src/lib/tetTown.ts` (`CAU_DOI`, `CAU_DOI_TEXT`, `FIREWORK_COLOURS`, `FIREWORK_SHOW`, `FIREWORK_LOOP_SECONDS`, `fireworkLife`, `fireworkPhase`, `fireworksLevel`), `src/lib/tetTown.test.ts`; colours `fireworkGold` and `scroll` in `TET_COLOURS` |
| 2D town: two lanterns on each street lamp, the house's eave lanterns, "Xuân" door and flag, the câu đối beside Main Office's name tab (which moves right, `CAU_DOI_TAB_LEFT`), a mai sprig on every other room's name, fireworks over the street's road | `src/map/TetTown2D.tsx` (`tetTownStyles` on the map root, lit by `--lamps`; `LampLanterns`, `HouseDoorAndFlag`, `HouseLanterns`, `CauDoi2D`, `CAU_DOI_ROOM`, `MaiSprig`, `Fireworks2D`: CSS animations only, `--fireworks` level); `TET_DECOR.wfh` in `decor.tsx` (`lit` items draw above the room's night shade); placed in `Map2D.tsx` (`RoomTitle`'s `$scrolls`, `StreetDecor`, the fireworks layer after the rooms, under people, cars and controls); `MaiSprig` also on the 3D zone labels in `Map3D.tsx` |
| 3D town: the same lanterns (merged, three draw calls, the mai tree's glowing lantern material), the câu đối either side of Main Office's first window, the house's flag and "Xuân", pooled fireworks in the sky behind the town | `src/map/tetTown3d.ts` (`tetTownMaterials` with one atlas, `animateTetTown`, `lampLanternSpots`, `houseLanternSpots`, `createTownLanterns`, `cauDoiX`, `createCauDoi`, `createHouseTrimmings`, `fireworkSky`, `createFireworks`: two `Points`, buffers written in `step`, nothing made per frame); in `scene3d.ts` section "Tết" (`townLook`, `lanternSpots`, `fireworks` added once like the sleigh; meshes using the kept `paper` material, and the mai tree's floor glow, are marked `userData.sharedMaterial`, so `disposeGroup` doesn't free them on each rebuild), `buildWorld`, `addOffice`, `addWfh`, `addLampPost`, `setAmbience` (`fireworkLevel`), `animate` |
| 3D | `src/map/tet3d.ts` (`maiMaterials`, `createMaiTree` with its click `proxy`, `animateMaiTree`, `MAI_MODEL`, `MAI_CARD_SPOTS_3D`), bulbs from `bulbs3d.ts`; in `scene3d.ts` section "Tết" (`addMaiTree`, `MAI_FIT`: a little smaller than the 2D tree, pot at the front of the corner, the whole free corner `block()`ed), `addOffice` (no front plant); room camera views fit their front edge (`near` in `fitDistance`) |
| Wish rules shared by browser and server (one signed wish each, 1 to 150 code points after NFC, no control characters, open only in season by the team's `TZ`, "Wishes open on 16 Jan.", newest first) | `shared/tet.ts` (`cleanWish`, `tidyWish`, `wishLength`, `WishRuleError`, `wishSeason`, `nextTetSeason`, `opensText`, `closedText`, `newestFirst`, `MAX_WISH`, `MAX_WISHES`, `TetWish`, `TetView`), `shared/tet.test.ts` |
| Wishes API: read (anyone), hang or edit, take down, admin take-down; queue with undo | `server/tet/core.ts`: `createTet` → `route()` with `GET /api/tet`, `PUT /api/tet/wish`, `DELETE /api/tet/wish`, `DELETE /api/tet/wish/:username` (admin); `change` (drops another season's wishes first, then queue, save, undo), `view`, `tick` |
| Stored data | `TetData` (`season`: the Tết day the wishes belong to, `wishes` as pairs, at most 500): `data/tet.json` on Node, key `tet` on Cloudflare. No alarm: `view()` leaves out another season's wishes, and `tick` (run from `runTimedChanges` in both hosts) deletes them, saves and tells open maps, and tells them when a season opens |
| Backup part, deleted people | `server/tet/core.ts`: `feature` (`checkWishes`, `forget`) |
| Live updates | `onChange` → `event: tet` on `/api/events`, also sent when a stream opens; `useTeamState` gives it as `tet` |
| Browser calls for the dialog, and what both maps draw: the cards (newest 24, each keeping its spot; spots are kept per screen, so two screens open for different lengths of time may hang a card on different branches, while the two maps on one page always agree), which are new (`FRESH_WISH_MS`), the bubble (8 s a wish, newest first, a new or edited wish next), the tree's name and tag, "5 min ago" | `src/lib/tetWishes.ts` (`hangWish`, `takeDownWish`, `adminTakeDownWish`, `withWish`, `withoutWish`, `draftLength`, `wishCards`, `MAX_CARDS`, `changedWishes`, `bubbleAt`, `bubbleWish`, `BUBBLE_MS`, `wishPlace`, `PANEL_SETTLE_MS`, `MapWishes`, `maiTreeLabel`, `maiTagText`, `wishAgo`), `src/lib/tetWishes.test.ts` |
| Worked out once for both maps | `useMapWishes` in `hooks.ts` (cards from the last ones, new ones, the bubble's turn), called in `MonitorPage.tsx` with `tet.wishes` only while `isTet(season)`, and passed as `wishes` (`MapWishes`) and `onTet(trigger, focus?)` in `MapProps`. `useTeamState`'s `onTetSaved` shows a confirmed change at once |
| Where the bubble goes (both maps): over the tree, else Main Office's top-right corner, else none; never over a badge, the tree, the cat, the room's tab, the câu đối, the board, or an assembled office's ✦ mark | `src/lib/tetLook.ts` (`wishBubbleSpot`, `WISH_BUBBLE_SIZES`, `WISH_BUBBLE_TAIL`, `personBox`, `wishCardTilt`); the ✦ mark's box is `ASSEMBLY_MARK` / `assemblyMarkBox` in `src/lib/assembly.ts` (also drawn from it in `AssemblyDecor.tsx`); tests in `src/lib/tetLook.test.ts` |
| 2D tree button, tag, cards and bubble | `src/map/Tet2D.tsx` (`MaiTree2D` is a `<button>` with `MaiTag` when `onOpen` is given; `MaiTreeArt`'s `cards` slot; `MaiBlossomArt`, `MaiSprigArt`), `src/map/WishCards2D.tsx` (`WishCardsArt`, `WISH_CARD`), `src/components/WishBubble.tsx` (shared by both maps, `aria-hidden`); in `Map2D.tsx` the bubble's `keepOut` is measured from `[data-room-title]`, `[data-large-decor]` and `[data-cau-doi]` in `[data-zone]` |
| 3D tree click, tag, cards and bubble | `src/map/wishCards3d.ts` (`createWishCards`: 4 instanced meshes); in `scene3d.ts` section "Tết" (`addMaiTree`: cards, tag slot on the crown, the whole `freeCorner` `block()`ed so nobody walks under the crown) and section "The wish bubble" (`pickWishBubble`, which measures the screen and asks `screenWishBubble` in `src/lib/tetLook.ts` for the size, width and raise (tested, with `wishBubbleSizes3d` and `wishBubblePlanSizes`), `placeWishBubble`, `assemblyRingOnScreen`, `bubbleLayer` under the names); the proxy in the raycast (people win over it); `showZoneLabels`: in a room's own view the other rooms' tabs step aside; `Map3D.tsx` (`[data-mai-tree]` tag button, bubble portal) |
| When the map has no room for the bubble: the side panel shows the wish instead, exactly once (map or panel, never both) | Each map reports `onWishBubbleShown` (`MapProps`): `Map2D` from `wishBubbleSpot`, `scene3d`'s `onWishBubbleVisible` through `showBubble` (its state starts unknown, so a view that never fits says so). `MonitorPage.tsx` settles only the move into the panel with `useSettled` (`hooks.ts`, 1.2 s, so a camera sweep doesn't flicker; the panel lets go at once when the map has room) and `wishPlace`, and passes `PanelWish` → `src/components/WishPanelCard.tsx` (the whole wish, same 8 s turn, click opens the dialog at it) to `InfoPanel`'s `wish` slot; on a phone the panel sits below the map |
| 3D room view: the bubble over Main Office's name tab when there is no room beside it, in the sky under the camera buttons | `raisedCornerBubble` in `src/lib/tetLook.ts` (tested), used by `pickWishBubble` in `scene3d.ts` (`WishBubble3D.raise`; every 3D bubble stays under the camera buttons, measured by `cameraBarBottom` from Map3D's `[data-camera-bar]`, a corner bubble dropping up to 24 px over the back wall first) |
| 3D hover cursor over everything clickable | `scene3d.ts`: `clickableAt` (the same hit test as clicks, people winning over the tree), `onHover` (at most every 100 ms, not while a button is down or dragging) |
| Wishes dialog | `src/components/TetWishes.tsx` (lazy container in `MonitorPage.tsx`, inside `Guard`: draft, calls, login, saved admin password) around the presentational `src/components/TetWishesDialog.tsx` |
| Tests | `shared/tet.test.ts`, `server/tet/tet.test.ts`, `src/lib/tetWishes.test.ts`, `src/lib/tetLook.test.ts`, `src/lib/tetTown.test.ts`, the Tết wishes test in `worker/worker.test.ts` |

### Random member picker (claw machine)
| Feature | Code |
|---|---|
| Choosing the winner and planning the animation | `src/lib/picker.ts` (`createDraw`, `pickIndex`, `planSteps`) |
| 2D claw machine and draw dialog | `src/components/RandomPicker.tsx` (loaded lazily from `MonitorPage.tsx`, opened by `PickerCabinet.tsx` or `pickerCabinet3d.ts` in the park, wired through `MonitorPage.tsx`) |
| Cabinet and dialog appearance | `src/lib/pickerAppearance.ts` (shared labels and palette), `src/map/PickerCabinet.tsx`, `src/map/pickerCabinet3d.ts` |
| 3D claw machine | `src/components/ClawMachine3D.tsx` (lazy), positions `src/lib/picker3d.ts` |

### Daily reset
| Feature | Code |
|---|---|
| Clear places, statuses and scheduled changes each morning | `core.ts`: `runResetIfDue`, `latestResetDate`; `RESET_AT` and `TZ` env/vars |
| Who calls it | `runTimedChanges` in `server.ts` and `worker/index.ts` (reset first, then schedules); the Worker also calls it on each request and at every wake |

### Tests and tools
| What | Where |
|---|---|
| Test runner (fails when no tests run) | `scripts/run-tests.ts`, its own test `scripts/run-tests.test.ts` |
| API tests (through a real Node server) | `server/server.test.ts` (`setup()` makes a temp data file), `server/basketball/basketball.test.ts`, `server/vote/vote.test.ts`, `server/celebrate/celebrate.test.ts`, `server/pet/pet.test.ts`, `server/points/points.test.ts`, `server/shop/shop.test.ts`, `server/tet/tet.test.ts`, `server/newyear/newyear.test.ts` |
| Worker tests (real workerd) | `worker/worker.test.ts` |
| Pure logic tests | `src/lib/*.test.ts`, `shared/*.test.ts` |
| 20 pretend users | `scripts/sample-team.ts` (`npm run test-members`) |
