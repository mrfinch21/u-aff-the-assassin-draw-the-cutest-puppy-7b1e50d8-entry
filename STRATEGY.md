# Strategy — Milo, the Cutest Puppy

## The brief, in one line

An AI judge compares puppy images two at a time and picks the cuter one at
first glance, weighing cuteness first, then craft, originality and fit. So
the entry optimises for the first half-second: one unmistakable puppy, huge
and centred, with the classic cute signals turned up — oversized round eyes
with highlights, a tongue sticking out, floppy ears, blush cheeks, a collar
with a bell and a bow.

## Why a cartoon, not a realistic puppy

Procedural realism in code usually lands in the uncanny middle: almost a
dog, clearly not one. A flat cartoon with warm colours reads instantly as a
puppy at any size, and every shape stays crisp and deliberate. The style
also makes the "drawn with code" requirement visible — the image is plainly
a program's drawing, which the judge's first criterion rewards.

## Composition

- **One subject, dead centre.** The puppy fills most of the frame; nothing
  competes with it. The head is the largest element, the eyes the largest
  detail on the head.
- **Warm, soft palette.** Peach sky, golden fur, cream muzzle and belly,
  pink tongue and blush, one red accent (collar, bow, ball). No harsh
  contrast anywhere except the dark eyes and nose, which is what makes the
  face read.
- **A little world, not a void.** Sun, clouds, grass, flowers and a ball
  toy give the scene depth and charm without pulling attention from the
  puppy. The tail curls up on the right so the silhouette is not a plain
  blob.

## How it is drawn

A tiny software rasterizer paints a 1024x1024 RGB canvas with
distance-based anti-aliased shapes — ellipses (rotated where needed),
polygons for the bow, capsules and quadratic-bezier strokes for the mouth,
collar and tail — then a hand-written PNG encoder (zlib deflate level 9,
CRC32, colour type 2) writes the file. No dependencies, no network, no
clock, no randomness: two runs produce byte-identical output, verified by
sha256, and the program re-reads the file and throws unless it round-trips
and its header says 1024x1024. The gate is a hard fail — an image over the
1 MiB cap is never written. The finished PNG is about 57 KB, far under the
cap.

## Risks

- The judge is pairwise and taste-driven; a cartoon puppy can lose to a
  more detailed or more realistic rival. The bet is that instant
  readability and the classic cute signals win more pairs than extra detail
  would.
- The tail reads a little like a raised paw. It is kept because the curl
  breaks the silhouette and adds motion; the cream tip marks it as a tail.
