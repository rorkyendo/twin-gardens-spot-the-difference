[![make.fun](https://make.fun/badge/best-spot-the-difference-game-20261216-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/rorkyendo/twin-gardens-spot-the-difference/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/rorkyendo/twin-gardens-spot-the-difference/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)

# Twin Gardens — Spot the Difference

A complete, original spot-the-difference game drawn entirely in code on a
canvas. Six twin pictures — Sunny Garden, Harbor Morning, Cozy Kitchen,
Night Camp, Market Street and Snowy Village — each hide 8–10 hand-placed
differences in the copy on the right. Find them all before the timer runs
out; wrong clicks cost a heart and five seconds.

## Play

Open `game/index.html` in a desktop browser (it works offline, including
from `file://`), or serve it locally:

```sh
node serve.ts          # then open http://localhost:8080
```

No build step, no dependencies, no network requests. Node 22.18+ is only
needed for the local server and the make.fun entrypoint.

## How to play

- Click a difference in **either** picture. Found differences are ringed in
  both panels with a check badge; the counter shows how many remain.
- Hover to use the magnifier lens.
- `H` hint (pulsing ring, −50 points, 3 per level) · `P`/`Esc` pause ·
  `R` restart · `M` mute.
- Keyboard: arrow keys move the crosshair (`Shift` for bigger steps),
  `Tab` switches panel, `Enter`/`Space` marks.
- Combos pay bonus points; finishing fast with hearts to spare earns stars.
  Progress, stars and best score persist in `localStorage`.
- Sound effects are synthesized with WebAudio — no audio files.

## Layout

```
game/index.html     page shell (classic scripts, file:// safe)
game/src/scenes.js  six code-drawn scenes + their difference tables
game/src/main.js    game loop, HUD, input, markers, magnifier, screens
game/src/audio.js   WebAudio sound effects
main.ts             make.fun entrypoint: copies game/ + screenshots/, writes dossier.json
vendor/makefun-game.ts  make.fun kit library, copied unchanged
screenshots/        4 real renders (?shot=cover|harbor|night|complete)
serve.ts            tiny static server for local play
```

Animated details (clouds, water, fireflies, snowfall) run in the same phase
on both copies, so motion itself is never a difference. Screenshot scenes are
staged deterministically via `?shot=cover|harbor|kitchen|night|complete|start`.

## License

MIT — see `LICENSE`. All art, names and sounds are original and generated in
code; no external assets.
