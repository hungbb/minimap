---
name: seasonal-theme
description: Add, change or check a seasonal look on the Team Minimap maps (Christmas, New Year and Tết now; Halloween or another holiday next). Use when asked for holiday decorations, a seasonal theme, festive art, or when the Christmas look (tree, fairy lights, snow, Santa, sleigh), the New Year look (clock tower, balloons, fireworks, presents, countdown) or the Tết look (the mai tree, lanterns, câu đối, fireworks) needs fixing.
---

# Seasonal looks on the map

A seasonal look dresses up both maps for some dates. Usually it changes only how the map looks:
no server code, no stored data, no setting. A look may also come with a feature module of its
own, as Tết's New Year wishes do (`server/tet/`, built like any feature in AGENTS.md's "API and
data" rules); keep the look's art apart from it, and let the feature's data drive the art. The Christmas look is the working example.
Copy it. Tết is the second look, and shows what to do when a look's dates don't fall on the
same days every year.

## How the Christmas look works

| Part | Where |
|---|---|
| Which look shows on a date, the `?season=` preview, and every number both maps share (light colours, twinkle timing, where the big tree and Santa stand, the sleigh's trips) | `src/lib/season.ts`, tested in `src/lib/season.test.ts` |
| Picks the look, checked every second so it changes right at midnight, or takes the preview | `useSeason()` in `src/lib/hooks.ts`, read in `MonitorPage.tsx` and passed as `season` in `MapProps` (`src/map/types.ts`) |
| 2D art (SVG and CSS) | `src/map/Christmas2D.tsx`; furniture swaps in `FESTIVE_DECOR` (`src/map/decor.tsx`); placed in `Map2D.tsx` |
| 3D models (three.js shapes) | `src/map/christmas3d.ts`; placed and animated in `scene3d.ts`, section "Christmas" |
| Snow falling in dry weather (both maps) | `festive` prop of `WeatherOverlay.tsx` |

Its dates: 1–31 December (`'christmas'`), Santa and his sleigh included. It goes by the date in Vietnam (`vietnamDay` in `shared/newYear.ts`), where the office is, so every screen changes at the same moment.

## Rules to keep

- **2D and 3D together.** Every decoration exists in both maps, in the same place. Shared
  positions come from one function in `season.ts` (like `christmasTreeSpot`) or the look's own
  `src/lib/<look>Look.ts` (like `maiTreeSpot`), never from
  numbers copied into both maps.
- **The date logic is pure.** Keep it in `src/lib/season.ts` with tests: the first and last
  day, the special days, the year boundary, and the preview names.
- **Easy to preview.** Each look gets a `previewSeason` name, so `/?season=<name>` shows it on
  any day. Mention it in the README.
- **Never hide what people use.** Decorations get `pointer-events: none` (2D) and stay out of
  the click targets (3D). Nothing may cover names, the notice board's text, or the PLAY and
  Start draw buttons. Check both maps, landscape and phone size.
- **Fill the rooms before you trust it.** Put about 15 people in Main Office (log in as
  `test01`–`test15`, PIN `1234`, after `npm run test-members`, and move them there) and check that
  no decoration sits behind someone. Office decorations shrink when the room is full
  (`crowdedWidth`).
- **People can walk around it.** In 3D, `block(x, z, halfW, halfD)` every decoration that stands
  on the floor, so wandering characters go round it.
- **Reduced motion.** Twinkling, waving and flying stop (`media.reducedMotion` in CSS,
  `reducedMotion` in the scene). The decorations stay, still.
- **Twinkling shows by day too.** In 3D, a toon material lit by the sun barely changes when its
  glow changes, so fairy lights are unlit `MeshBasicMaterial`s whose colour is dimmed nearly
  dark and back (`bulbMaterials` and `lightBulbs` in `bulbs3d.ts`, which take the look's own
  colours). Use them for any new blinking light.
- **Colours say the holiday.** Christmas leans on red and green with some gold
  (`LIGHT_COLOURS`, presents, bows, holly). Pick a look's colours once and use them in both maps.
- **Night.** Lights should glow after dark: in 2D through `--night` and `--lamps`, in 3D
  through `lampLevel`, emissive materials, and the shared `lampGlow` sprite.
- **Cheap on an always-on TV.** Share materials (`mat`, `festiveMaterials`), animate a few
  materials instead of many meshes, and build decorations with the town (`buildWorld`), not
  every frame. `setSeason` rebuilds the town only when the look changes.
- **Not fixed until the next day.** The look comes from `useNow`, so it changes at midnight
  without a reload.

## The Tết look

From three weeks before Tết to Rằm tháng Giêng (Tết + 14 days), a mai tree stands in Main
Office's bottom-left corner, and the town wears red lanterns, câu đối and mai sprigs. On the
fireworks days, Tết − 7 through mùng 3 (Tết + 2), the season is `'tet-eve'`: the same look plus
fireworks after dark. `isTet` is true for both values and `hasFireworks` only for `'tet-eve'`;
anything that switches on the season by name (like `SEASON_DECOR`) needs both. Tết follows the lunar calendar, so **its dates come from a table**
in `shared/tet.ts` (`tetSeasonOn`), worked out for Vietnam (UTC+7), which differs from the
Chinese calendar in some years (2030). It lives in `shared/` because the server will need it
too. A test fails a year before the table ends: extend it then, and check each new date
against a Vietnamese source or the amlich algorithm, not a Chinese calendar.

| Part | Where |
|---|---|
| Dates and season | `shared/tet.ts` (`tetSeasonOn`, `fireworksOn`); `seasonOn`, `isTet`, `hasFireworks`, `previewSeason('tet')` and `previewSeason('tet-eve')` in `season.ts` |
| Colours, the tree's design and its spot | `src/lib/tetLook.ts` (one 100 by 100 drawing both maps build from; `maiTreeSpot`) |
| 2D | `src/map/Tet2D.tsx`; `TET_DECOR` in `decor.tsx`; placed in `Map2D.tsx` |
| 3D | `src/map/tet3d.ts`; placed and animated in `scene3d.ts`, section "Tết" |
| The town (lanterns on the lamps and the house, the house's flag and "Xuân", câu đối by Main Office's name, mai sprigs on the other names) and the fireworks: shared rules | `src/lib/tetTown.ts` (`CAU_DOI`, `FIREWORK_SHOW`, `fireworkPhase`, `fireworksLevel`) |
| The town and fireworks, 2D | `src/map/TetTown2D.tsx` (fireworks over the street's road, CSS only); `TET_DECOR.wfh` in `decor.tsx` |
| The town and fireworks, 3D | `src/map/tetTown3d.ts` (merged lanterns, one atlas, pooled fireworks in the sky behind the town); `scene3d.ts`, section "Tết" |
| New Year wishes (a feature module: data, API, dialog, cards, bubble) | `server/tet/`, `src/lib/tetWishes.ts`, `wishBubbleSpot` in `tetLook.ts`; see the "Tết look" table in `AGENTS.md` |

A decoration people use, like the mai tree, is a real button (2D) and a raycast target with a
name-tag button (3D), unlike the rest of the art. A look may need room in the layout: during Tết, Main Office keeps its bottom-left seat free
(`computeLayout`'s `keepCorner`), so nobody sits behind the tree, in both maps. A layout change
like that goes through the shared layout, never into one map only. `isFestive` stays
Christmas-only, so Tết has no snow, Santa or pines.

Fireworks are motion and light, so they follow stricter rules than the rest: only once it is
properly dark (`fireworksLevel` reads daylight, not the lamps, which storm clouds turn on by day),
none in a thunderstorm, dimmer in rain, snow and fog, and none at all with reduced motion. They
never cover a name or a control: in 2D the layer sits under people, cars and controls, in 3D they
are behind the town and every label is HTML above the canvas.

## How the New Year look differs

The New Year look (`'new-year'`, `isNewYear`) fills January until Tết's look begins. It comes with
a party on top: the countdown, much bigger fireworks and presents, whose times are in
`shared/newYear.ts` and not in the season. Files are in the "New Year look and party" table in
`AGENTS.md`. Its fireworks are one canvas both maps share, put over the whole map by
`MonitorPage.tsx`, and are the one exception to the fireworks rules above: they fly over names and
controls (clicks go through), and by day they turn into smoke and confetti. With reduced motion there are none. The clock tower also shows in the last
hour of December, in place of the big Christmas tree, so check that hour with
`?newyear=23:59:30` as well.

## Adding another look (for example Halloween)

1. In `season.ts`, add the name to `Season`, its dates to `seasonOn`, and its preview to
   `previewSeason`. If the new look isn't the Christmas look, don't let `isFestive` return true
   for it. Give the new look its own check (for example `isTet`). Add tests.
2. Draw its 2D art in its own `src/map/<Look>2D.tsx` and its 3D models in
   `src/map/<look>3d.ts`, with the same parts in each.
3. Place them where `Map2D.tsx` and `scene3d.ts` place the Christmas parts, under the new check.
4. Update the README ("Christmas on the map" is the example) and the "Christmas look" table in
   `AGENTS.md`.
5. Run `npm run typecheck`, `npm test` and `npm run build`.

## Checking it by eye

With `npm run dev:api` and `npm run dev` running, open these pages, in 2D (`mode=2d`) and 3D
(`mode=3d`), wide and at phone width:

- `http://localhost:5173/?season=christmas`
- `http://localhost:5173/?season=christmas&time=night`
- `http://localhost:5173/?season=new-year`, and the party with `?newyear=23:59:40` and
  `?newyear=00:05` (also `&time=day` with `?newyear=12:59:50`)
- `http://localhost:5173/?season=tet` and `?season=tet&time=night`
- `http://localhost:5173/?season=tet-eve&time=night` (fireworks), with `&time=dusk` (none yet),
  `&weather=storm` (none) and reduced motion (none)
- `http://localhost:5173/?season=none`: the map must look exactly as it does on other days.
