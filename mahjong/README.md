# Riichi Mahjong (Unlisted)

Modular, zero-build ES Module Riichi Mahjong web app using PeerJS (WebRTC) for 4-player real-time play.

## Directory Structure

- `index.html` — Player table & lobby (`noindex, nofollow`).
- `admin/index.html` — Unlisted live score editor (`/mahjong/admin`).
- `css/mahjong.css` — Table layout and tile/spritesheet styles.
- `assets/tiles/default-tiles.svg` — Built-in `10×4` tile spritesheet.
- `js/tiles.js` — Tile constants, sorting, Dora math, and `10×4` spritesheet coordinates.
- `js/yaku.js` — Data-driven `YAKU_RULES` registry.
- `js/riichi.js` — Pure Riichi rules (partitions, tenpai waits, Yaku evaluation, scoring).
- `js/bot.js` — Bot discard and call heuristics.
- `js/net.js` — PeerJS host/guest transport.
- `js/ui.js` — DOM & spritesheet rendering.
- `js/app.js` — Wires `net.js`, `riichi.js`, `bot.js`, and `ui.js`.

## Extending Features

- **Add a new Yaku:** Append a rule object to `YAKU_RULES` in `js/yaku.js`.
- **Show Tenpai Waits:** `viewState.waits` and `viewState.furiten` are already computed and sent to each player in `buildViewForSeat()` (`js/app.js`), so rendering them only requires a small addition in `js/ui.js`.
- **Custom Tile Spritesheet (`10×4` Grid):**
  - Row 1: `1m–9m`, `0m` (Red 5m)
  - Row 2: `1p–9p`, `0p` (Red 5p)
  - Row 3: `1s–9s`, `0s` (Red 5s)
  - Row 4: `E`, `S`, `W`, `N`, `C` (Red), `F` (Green), `P` (White), `Back`
  - Load via the top-right **Tiles** dropdown or `?tiles=assets/tiles/your-sheet.png`.
