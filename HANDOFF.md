# Coffer handoff

For Sinan (and Sinan's Claude), joining Bedo on the WoW: Forever gold project. Written 2026-12-11.
Read this top to bottom once; after that, the sections work as a reference.

## What the project is

Three pieces that feed each other:

1. **KorksanLink** (WoW addon, Sinan's original): saves a character snapshot to SavedVariables and, through `Export.lua`, copies a text code (`KLP1:...` for your own panel, `KLD1:...` for the duo panel).
2. **Coffer** (this repo): a static website that takes that code plus live auction prices and says what to sell, vendor, disenchant, craft, gather or flip today.
3. **BedoRoutes**: a tiny addon that loads hand-made gathering routes into the ForeverGather addon's route HUD.

Game facts that matter everywhere: server **WoW: Forever**, EU, **PvP ruleset, Horde** auction house (Umbral house id **113**). Bedo's main is a level 40 Orc Warrior with **Mining + Blacksmithing** (no Enchanting). Game client interface version is `16001` (it uses the modern APIs, e.g. `C_TradeSkillUI`).

---

## 1. Coffer website

- Repo: https://github.com/BedirhanUlucecen/gold-panel (public). Bedo needs to add you as a collaborator before you can push.
- Live: https://bedirhanulucecen.github.io/gold-panel/ (GitHub Pages from `main`, root folder, `.nojekyll`).
- Workflow so far: commit straight to `main`; Pages deploys in about a minute. No build step, no framework, no npm. Plain HTML/CSS/JS.
- Everything a user has lives in **their browser's localStorage**. Nothing is uploaded except the opt-in duo panel (Firestore).

### File map

| File | What it holds |
|---|---|
| `index.html` | The main panel. Markup **and** most logic in one inline `<script>` that is a `{ }` block (so its consts are not globals). Analysis (`analyse`), liquidity (`liquidity`, `expectPrice`), disenchant (`DE_TIERS`, `deYield`, `deValue`, `ahNet`, `enchanters`), crafting (`craftCtx`, `costRecipe`, `craftRows`, `renderCraft`), goal bar (`drawPurse`, `goalSteps`), item dialog (`openItem`, `drawItem`), Market tab (`renderBest`, `renderForecasts`, `renderTrends`), gold tips (`TIPS`, `showTip`), alerts (`notify`). |
| `common.js` | Shared by both pages: Lua SavedVariables parser (`parseLua`), Auctionator price decoding (`cbor`, `priceList`), KorksanLink code decoding (`decodeCode`, `fromCode`, `fromKorksan`), `local()` localStorage helper, Umbral fetch (`umbral()`), looks (`THEMES`, `applyTheme`, `lookPicker`), backgrounds (`BGS`, `applyBg`, `bgPicker`), settings drawer (`setupSettings`). |
| `charts.js` | Price/gold charts, sparklines, `umbralItemHistory()` (1-hour in-memory cache). |
| `forecast.js` | 1–3 day price forecasts (see below). Reaches page state through `fcUse(()=>S.umbral)` because of the `{ }` block. |
| `filters.js` | Per-tab filter chips (search, item type, Bags/Bank/Mail, liquidity, profession...). |
| `duo.html` | Duo panel for two farming partners, synced through Firebase Firestore (`firebase-config.js`; setup and rules in `README.md`). |
| `style.css` | Base layout + the **Dark** look. |
| `wow.css` | **WoW** look, every rule under `[data-skin=wow]`. Textures in `img/wow/`. |
| `ledger.css` | **Ledger** look, every rule under `[data-skin=ledger]`; copies the Clockwork Companion app's Ledger theme; follows system light/dark. |
| `items.json` | Item metadata (names, icons, quality, vendor price, type...), ~1.9 MB. |
| `recipes.json` | Every crafting profession's recipes (Alchemy, Blacksmithing, Cooking, Enchanting items, Engineering, First Aid, Leatherworking, Mining, Tailoring). Blacksmithing/Mining come from an in-game KorksanLink scan; the rest from AtlasLoot Classic (reagents, skill), QuestieDB's Forever data (who sells each recipe) and CMaNGOS classic-db (limited stock, reputation). Forever-custom recipes found in KorksanLink scans get skill estimated from item level (`est` 1); classic recipes AtlasLoot gives no learn skill get one guessed (`est` 2). Rebuild with `tools/build-recipes.py` (see its docstring). |
| `fonts/` | `frizqt.woff2` (Friz Quadrata) and `arialn.woff2` (Arial Narrow), converted from the TTFs that the DialogueUI addon ships. |
| `img/wow/` | Game UI textures, class icons, race/sex portraits (`portrait-{sex}-{race}.png`), tab icons. Rebuilt by `python3 tools/build-wow-skin.py PATH_TO_wow-ui-textures` from [Gethe/wow-ui-textures](https://github.com/Gethe/wow-ui-textures) (live branch). |
| `img/bg/` | Top-bar backgrounds (fan art + official loading screens). Keys listed in `BGS` in `common.js`. `img/top-beach.jpg` is the "sunset" one. |
| `img/gi/` | game-icons.net silhouettes for item-type chips (CC BY 3.0, credited in README and footer). |

### Cache tags: bump them

`index.html` and `duo.html` load CSS/JS with `?v=N` tags. **When you change one of those files, bump its number in both HTML files**, or people (Bedo) keep the old copy. Current values (2026-12-11): `style.css?v=55` (duo.html still says 50), `wow.css?v=53`, `ledger.css?v=9`, `common.js?v=35`, `charts.js?v=18`, `forecast.js?v=1`, `filters.js?v=22`.

### Data sources

**KorksanLink code** (main input). The user pastes a `KLP1:` code, or drops `KorksanLink.lua` / `Auctionator.lua` SavedVariables, or picks their `_forever_` folder once (Chrome/Edge File System Access). Code = `KLP1:` + base64(JSON). Export version 3 carries character, gold, gear, professions, bags/bank/mail, `goldLog` (last 150 gold points), `sold` (last 60 sales), `recipes` (`{prof:{level,max,known:[[recipeID,itemID,makes,[[reagentId,n]],name]]}}`). 0.3.3 also adds `race` and `sex` for the portrait. Version 4 (0.3.4) adds `costs` = `[[itemId or 0, name, qty bought at a known price, copper paid, qty bought at an unknown price, qty sold since first buy, last buy time]]` from the trade ledger (`bought` hooks + `Auction won` letters, a hook dropped when a letter for the same item and count comes within 2 days). Older codes give `costs: null` (unknown). Empty Lua lists arrive as `{}`: always go through `luaArr()`.

**Umbral Market API** (live prices). Base `https://umbralmarket.com/api/forever/v1`. The site **must** show a "Data by Umbral Market" link (it does, in the footer). Endpoints in use:
- `/houses?region=eu` → `sets[]`; pick `ruleset==='pvp'`, then `houses.horde` / `houses.neutral`.
- `/items?region=eu&set=…&faction=horde|neutral` → column format: `fields` (names) + `rows` (arrays). Useful fields: `minp` (min buyout), `qty`, `mkt`, `sold_per_day`, `sale_rate`, `avg_sale`, plus `bkey`/`sfx` (random-suffix variants; skipped).
- `/history?region=eu&house=113` → daily history of the whole house (~32 days, ~1 MB): `fields`, `days` (unix times), `items[id][dayIndex][fieldIndex]`. Kept in memory only.
- `/history/{id}?house=113&period=24h|7d|30d|all` → one item; `7d` is hourly.

Quirks:
- `common.js` stores each item as `items[id] = [minp, avg5, qty, mkt, soldPerDay, saleRate, avgSale]` where `avg5` is the median of the last 5 *completed* days of `mkt`.
- `avg_sale` is a long-run average and is often far below current listings for gear. Don't treat it as "the price".
- Responses are cached for 1 hour in memory.
- From a Claude cloud container the API is **not reachable** (network allowlist). It works from a normal browser. To test with real data from Claude, use a browser tool and `fetch()` in page JS, or mock the routes (see Testing).
- Fallback when Umbral is down or stale: the user's own Auctionator scan (whichever is newer wins, `pickPrices()`).

### localStorage keys (all prefixed `gp-`)

| Key | Contents |
|---|---|
| `gp-chars` | Imported characters (by name), from codes/files. |
| `gp-set` | Settings, including `goals: [{name, gold}]` (additive, in order; old `ride`/`dual` fields migrate once) and `ignore: [{id, name}]` (items hidden from To-Do, its badge, sell total, Top opportunity and alerts; Settings > Ignored on To-Do brings them back). |
| `gp-theme` | Look: `'wow'` (default), `'ledger'`, `'dark'`. |
| `gp-bg` | WoW top-bar background `{img, fade}`; default `img` = `'forge'` (Blacksmith), fade off. |
| `gp-tab` | Last open tab. |
| `gp-filters` | Filter chip state. Bags/Bank/Mail stores the ones switched **off** as `hide`. |
| `gp-done` | To-Do ticks, keys `Action:itemId:who`. Cleared whenever a new code is imported. |
| `gp-umbral`, `gp-umbral-n` | Last Umbral snapshot (Horde, neutral). |
| `gp-scan` | Last Auctionator scan. |
| `gp-plog`, `gp-hlog`, `gp-gold` | Saved history: daily prices, hourly prices, gold over time (for charts). |
| `gp-alerts`, `gp-alerted`, `gp-spike` | Desktop "sell today" notifications and which items were already alerted. |
| `gp-craft-mode` | Crafting tab: `known` or `learn`. |
| `gp-duo-room`, `gp-duo-me`, `gp-duo-horde`, `gp-duo-neutral` | Duo panel state. |

### Tabs and main features

- **To-Do**: Sell / Vendor / Disenchant / Hold advice for everything in bags, bank and mail; a tick-off checklist with sparklines.
- **Gathering**: gathered goods today vs 5-day average, 14-day sparkline.
- **Inventory**: everything held, with price signal and value.
- **Goblin AH**: flips both ways between the neutral AH (15% cut) and Horde (5% cut), plus a **Price grabs** box above the table.
- **Crafting**: Known recipes (from the code) or Learnable ones, ranked by profit after the 5% cut and weighted by liquidity. Learnable = `recipes.json` plus any recipe an imported character's scan lists that `recipes.json` lacks (`learnPool()`), for every crafting profession the main has (`mainProfs()`). A dropped `KorksanLink.lua` also keeps unlearned recipes (`other`). Forever can save a profession with an empty name (seen for First Aid); `charRecipes()` names it by its recipes. Profession filter chips follow the main's professions.
- **Market**: gold over time, best hours to sell, price forecasts, trends.

Feature notes:
- **Purchase cost rule** (Bedo's rule: never advise a sale without knowing the purchase price): `costIdx()` in index.html pools `costs` over all characters; `left` = bought minus sold since. In `analyse()`, a Sell/Vendor on bought stock shows the profit vs what was paid, turns into Hold when it would sell below cost or the price wasn't logged, and sells only the gathered part when the stack is mixed. Gathered/looted items cost nothing. An old code (no `costs`) shows a hint on To-Do asking for KorksanLink 0.3.4.
- **Liquidity** (site-wide): `liquidity()` labels each item Sells fast / Steady / Slow / Rarely sells from sale rate, sold per day, days of supply listed, 14-day price swing (CV) and the avg-sale gap. A spike on a slow seller never triggers "sell today". `expectPrice()` is what one unit realistically brings after the cut and a slow-seller haircut.
- **Disenchant**: To-Do shows a purple "Disenchant" action when expected mats are worth ≥1.15× and ≥10s more than selling (liquidity-adjusted) or vendoring. On Forever any Enchanting skill can disenchant anything. BoP gear is skipped unless that character has Enchanting.
- **Price forecasts** (`forecast.js`): one pooled 3-term regression in log prices (gap to 14-day median, 10-day slope, weekday effect) on Umbral's ~32-day house history, 1–3 days ahead. Each item is backtested on its last 10 days against "no change"; a forecast is only shown if it is ≥5% better. On real data: ~8% closer than no-change overall, wins on ~64% of items, but only ~6 of 30 gathered goods. Appears in To-Do reasons (`fcWhy()`), the item dialog (`fcStats()` + dashed chart line) and a card on Market.
- **Price grabs** (`findGrab()`/`scanGrabs()`/`grabAdvice()` in `index.html`): someone buys out the cheap listings and relists high. After each Umbral load, ~60 items get their 7-day hourly history checked (top flips' sell house, what you hold, items 40%+ over their 5-day average on Horde or Goblin). A grab = price 40%+ over the 3 days before, with listings down to half or less in the 6 h before the jump; still active while 25%+ above. Bait filters: 10+ listed before, held 3+ hourly scans, 3+ listings at the new price, item sells realm-wide (≥3/day, ≥15% sale rate). Baits are listed separately as ignored.
- **Bait-proof prices**: flip profit always uses the lower of today's price and the 5-day average on the sell house; Goblin AH sells are also capped at Alliance's price (`S.ally`, `gp-umbral-a`). A grab only shows as extra upside. To-Do "spike, sell today" and the alert banner skip jumps whose listings were bought out (daily qty, or an hourly grab on a held item). Note: Umbral's sold_per_day / sale_rate / avg_sale are realm-wide (identical on Horde, Alliance and neutral), not per house.
- **Gold tips**: sidebar card, random from `TIPS` in `index.html`, with an "Another tip" button. Keep tips true for Forever (classic-era rules, Horde, 5% vs 15% AH cut).
- **Sell alert**: red banner at the top when something you hold spikes 22%+ and sells steadily; optional desktop notification.
- **Settings**: gear button, right-side drawer with Look, Background, Portrait override, Goals, Characters, Alerts.

---

## 2. KorksanLink addon

- Latest: **0.3.4** (`## Interface: 16001`, `SavedVariablesPerCharacter: KorksanLinkDB`, Author: Sinan). Bedo can send `KorksanLink-0.3.4.zip` (top folder `KorksanLink/`). It is not in this repo yet.
- Files: `KorksanLink.toc`, `KorksanLink.lua` (Sinan's snapshot code; `/klink`, `/korksanlink`, and `/rl` if no other addon owns it), `Export.lua` (added on Bedo's side).
- `Export.lua`: an export button at the bottom right of the Game Menu (Escape). Left-click = `KLP1` code for your own panel, the other option = `KLD1` duo code. `EXPORT_VERSION = 4`. Also logs gold to `KorksanLinkDB.goldLog` (`{at, copper}` on `PLAYER_MONEY`, at most one point per 10 minutes). Profession windows trigger a full recipe scan (learned or not) into `KorksanLinkDB.recipes`. The wide "Save & Reload" button under the Game Menu is hidden (the corner icon does the same).
- Version history: 0.3.1 gold log + sales in the code; 0.3.2 recipes in the code; 0.3.3 race + sex for the portrait; 0.3.4 purchase costs (`costs`).
- Installs to `World of Warcraft\_forever_\Interface\AddOns\KorksanLink`. Saved data lands in `WTF\Account\<account>\<realm>\<character>\SavedVariables\KorksanLink.lua`.
- **If you change the code format**, bump `EXPORT_VERSION` and keep `fromCode()` / `normRecipes()` in `common.js` reading older versions; people paste old codes.

## 3. BedoRoutes (ForeverGather routes)

- ForeverGather 2.0.1 (by Loyftwa) has a route HUD but no route import string (its `FGG1` strings are node imports only). The route lives in `ForeverGatherUnifiedDB.gather.settings.routes.route = {mapID, points={ {x,y,kind,name,itemID} }}`, max 60 stops, auto-advances within 20 yards.
- **BedoRoutes** (Bedo's addon, depends on ForeverGather) writes a hand-made route there. Files: `BedoRoutes.toc`, `BedoRoutes.lua`, `Routes_<zone>.lua`. Currently one route: Arathi Highlands elementals + Mithril loop (`mapID 1417`, built from GatherMate2 mining nodes + the stone circles).
- It auto-installs a route when that route's `version` changes, so **bump `version` in `Routes_<zone>.lua` to push an update**. Commands: `/bedoroute arathi`, `/bedoroute restore`.
- Bedo can send the folder; it isn't in this repo either.

---

## 4. Design decisions Bedo has made (please keep them)

- The site is called **Coffer**. Tabs: To-Do, Gathering, Inventory, Goblin AH, Crafting, Market, each with a hover tip.
- Looks: **WoW (default), Ledger, Dark**. Auto and Light were removed on purpose.
- WoW look fonts: **Friz Quadrata for all text, Arial Narrow only for prices, counts and small labels**. Tooltips and toasts use Alegreya Sans. Price boxes look like game tooltips in WoW, brown money frame in Dark.
- **Both screen shapes must work**: Bedo uses a vertical 1440×2560 monitor at ~125% browser zoom, and the site must also work on horizontal 2560×1440. In portrait / tall-narrow windows, Update + Alerts sit side by side below the table. `.wrap` max width 2400px.
- Top bar ("D4+D5" layout): player card (portrait centred, name, "Level 40 Orc Warrior", freshness dots, gold) | right column with Top opportunity + sell alert on top and the goal bar along the bottom. Portrait = race/sex portrait when the code has race+sex, else class icon.
- Goal bar: one equal section per goal, each filling toward its own goal (done = tick, current = "Xg left"), "Xg to next" under it. Goals are additive in order.
- Default top-bar background is **Blacksmith** (`forge`); fade-into-page off by default.
- Icons, "light touch": WoW icons on tabs and the settings gear; gold silhouettes only on item-type chips; other buttons stay text.
- Sidebar starts with an emphasized "Gold over time" card, then the Gold tip card.
- Process: when Bedo asks for "options", Bedo gets mockups (both screen shapes) to pick from before anything is built.
- Writing on the site: short, plain sentences.

## 5. Gotchas

- Don't put CSS `filter:` on buttons that carry `::after` tooltips: it traps the tooltip under the sticky table header.
- After editing files with scripts, check `git diff --stat` before committing. A bad redirect once emptied `duo.html` for about 15 minutes.
- The inline script in `index.html` is a `{ }` block; new files can't see its consts. Pass accessors (as `forecast.js` does with `fcUse`).
- Firebase config in `firebase-config.js` is public by design; access is limited by the Firestore rules (room id ≥ 20 chars). A duo room link is effectively a password.

## 6. How to test

- **Locally**: serve the folder (`python3 -m http.server`) and open `http://localhost:8000/`. Paste a `KLP1:` code from the game, or drop a `KorksanLink.lua`.
- **Headless (what Claude has been doing)**: Playwright + Chrome, mocking `umbralmarket.com` routes with saved JSON, then screenshot at **1440×2560 and 2560×1440, device scale ~1.25**, in each look you touched. Check the console for errors.
- **Live with real data**: the deployed site in a normal browser fetches Umbral directly. If you test in a browser profile that already has data, snapshot the `gp-*` localStorage keys first, paste your code, then restore them.
- After pushing, wait about a minute for Pages, hard-refresh, and confirm the `?v=` tags you bumped are what loads.

## 7. Working together

- Both of you push to `main`, so pull before you start and keep commits small and focused (one feature per commit, message says what the user sees).
- Bedo has another Claude working on the site at the same time; expect commits to land while you work.
