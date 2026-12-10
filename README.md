# Gold panel

A private World of Warcraft: Forever gold panel for the Horde auction house (EU PvP).

- Prices: live from [Umbral Market](https://umbralmarket.com/forever) (Data by Umbral Market), or your own Auctionator scan when it is newer.
- Character data: paste the code from the KorksanLink export button (Escape menu, bottom right), drop `KorksanLink.lua` / `Auctionator.lua`, or pick your `_forever_` folder once (Chrome/Edge).
- Everything is stored in your browser only. Nothing is uploaded.

Static files only: `index.html` and `items.json`. Hosted with GitHub Pages.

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
