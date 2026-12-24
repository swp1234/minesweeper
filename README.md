# Minesweeper

Live: https://dopabrain.com/minesweeper/

Static HTML, CSS and JavaScript with 12 languages. The board is on the first screen and a tap starts the game.

- `js/mines.js`: rules without the page. `deal()` only returns boards that `prove()` can finish from the first tap, so nobody has to guess. The same proofs explain hints and lost games.
- `js/app.js`: board, bar, result, saving, sharing.
- Levels: 81 cells with 10 mines, 256 with 40, 480 with 99. On narrow screens the board gets taller instead of scrolling sideways, so that cells stay at least 44px. With seven columns, Expert has 91 mines.
- After a mine the player can go on; such games and games with hints never become a best time.
- Saved in the browser only: `minesweeper_v2` (current board), `minesweeper-best-times`, `minesweeper_level`.
- Events, once per load: `minesweeper_view`, `minesweeper_start`, `minesweeper_complete`. Also `minesweeper_share` and `minesweeper_related_click`. Times and levels are not sent.
- No ad code on this page (`data-ad-serving="suspended-…"`).
- Change the cache name in `sw.js` with every release.
