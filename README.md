# Coffer

A private World of Warcraft: Forever gold panel for the Horde auction house (EU PvP).

- Prices: live from [Umbral Market](https://umbralmarket.com/forever) (Data by Umbral Market), or your own Auctionator scan when it is newer.
- Character data: paste the code from the KorksanLink export button (Escape menu, bottom right), drop `KorksanLink.lua` / `Auctionator.lua`, or pick your `_forever_` folder once (Chrome/Edge).
- Everything is stored in your browser only. Nothing is uploaded.

Static files only: `index.html` and `items.json`. Hosted with GitHub Pages.

## Looks

The gear at the top right opens **Settings**, a panel over the page. It holds the look (**WoW** (default), **Ledger** or **Dark**), your goals, characters and desktop alerts, all kept in this browser.

## Goals

Add, rename, reorder or remove goals in Settings. They line up on the goal bar in order, and each goal's price comes on top of the ones before it (Riding 90g, then Dual spec 50g, means 140g in total).
The Ledger look (`ledger.css`) mirrors the Clockwork Companion app's Ledger theme: a printed sheet with ink rules, bracket-cornered side cards, Oswald capitals, Source Sans 3 text, IBM Plex Mono figures and one brass accent. It follows the system's light or dark setting.
The WoW look (`wow.css`) uses the game's own interface textures, taken from [Gethe/wow-ui-textures](https://github.com/Gethe/wow-ui-textures) (live branch): dialog borders and backgrounds, red panel buttons, character-frame tabs, tooltip borders, check boxes, scroll bar knob and arrows, the dialog header plate and close button, Ragefire Chasm dungeon-journal art with gold trim for the top bar. Text uses the game's font, Friz Quadrata TT (`fonts/frizqt.woff2`, converted from the FRIZQT__.TTF that WoW addons ship). The logo in every look is the game's coin-stack icon (INV_Misc_Coin_02). Only the textures in use are kept in `img/wow/`; `python3 tools/build-wow-skin.py PATH_TO_wow-ui-textures` rebuilds them (edge files become 9-slice images for CSS `border-image`).

## Crafting tab

Recipes you know (from KorksanLink 0.3.2's profession scan, carried in the panel code) and recipes you could learn, ranked by profit after the 5% cut, weighted by how actively the item sells (Umbral Market's sold per day, sale rate, listed supply and 14-day price swing).
`recipes.json` holds every Blacksmithing and Mining recipe Forever shows in game (from a KorksanLink scan), with required skill and plan sources from AtlasLoot Classic and the CMaNGOS classic database (vendors).

## Duo panel (duo.html)

Shared with a farming partner through a free Firebase Firestore database (Spark plan, no card needed).
Only name, level, gold, riding goal, profession skills and farmed-goods counts are shared, plus the plan checklist.

Setup, once:
1. https://console.firebase.google.com → Add project (Analytics off).
2. Build → Firestore Database → Create database → production mode, location `eur3` (or any EU one).
3. Firestore → Rules, paste and Publish:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /duos/{room}/{rest=**} {
      allow read, write: if room.size() >= 20;
    }
  }
}
```
4. Project settings → Your apps → Web (`</>`) → register, copy the `firebaseConfig` values into `firebase-config.js`.

A room is a long random ID in the page link (`duo.html#r=...`). Anyone with the link can read and edit that room, so share it only with your partner.

## Credits

Item-type filter icons (img/gi/) are from [game-icons.net](https://game-icons.net) by Lorc, Delapouite and Caro Asercion, under CC BY 3.0. Game textures and icons come from Gethe/wow-ui-textures.
