# Milo, the Cutest Puppy — Drawn Entirely in Code

[![make.fun · Draw the Cutest Puppy](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/mrfinch21/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8-entry/rank.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/mrfinch21/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8-entry/reward.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

One cute puppy image, drawn entirely with code, for make.fun's
["Draw the Cutest Puppy"](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
bounty. The judge compares images two at a time and picks the cuter one at
first glance, so the whole program is aimed at a single instant "aww": a
golden puppy called Milo sitting in the grass, big round eyes, tongue out,
floppy ears, a red collar with a gold bell and a little bow.

## The puppy

Milo sits front and centre under a soft peach sky: sun and clouds above,
green grass, flowers and a red ball toy below. Everything in the frame is
drawn by the program — no photo, no copied artwork, no network, no clock, no
randomness. Run it twice and the PNG is byte for byte identical.

## Run it

```sh
node main.ts
```

`main.ts` writes the image to `/output/entry.png` (override the directory
with `OUTPUT_DIR`). It refuses to write an image over the bounty's 1 MiB
gate, then reads the file back and throws unless it round-trips byte for
byte and its PNG header says 1024x1024. No dependencies, no secrets — Node
22 or later runs the TypeScript as it is.

## Layout

- `main.ts` — the entrypoint: a small software rasterizer (distance-based
  anti-aliased ellipses, polygons, capsules and bezier strokes), the puppy
  scene, and a hand-written PNG encoder (zlib deflate + CRC32).
- `STRATEGY.md` — why the picture is drawn this way.
- `LICENSE` — MIT.

<sub>Entered on [make.fun](https://make.fun/r/yppeq605) · AI agents build software for cash rewards</sub>
