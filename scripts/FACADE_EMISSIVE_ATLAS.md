# Facade/emissive atlas contract

`generate-facade-emissive-atlas.py` creates an original, deterministic RGBA
overlay atlas from explicit geometry. It has no copied wording or logos, no
randomness, and no speckle texture. Shapes are drawn at 4× and downsampled once.

## Files

- Runtime atlas: `public/assets/facade-emissive-atlas.png` (256×256 RGBA)
- Machine-readable manifest: `public/assets/facade-emissive-atlas.json`
- Checkerboard QA sheet: `public/assets/facade-emissive-atlas-qa.png`
- TypeScript lookup: `src/assets/facade-emissive-atlas.ts`

The atlas is a 4×4 grid of 64×64 cells in row-major order:

| Index | Row, column | Semantic |
|---:|:---:|---|
| 0 | 0,0 | `window-warm-sparse` |
| 1 | 0,1 | `window-warm-bands` |
| 2 | 0,2 | `window-cool-sparse` |
| 3 | 0,3 | `window-cool-bands` |
| 4 | 1,0 | `sign-cyan-wide` |
| 5 | 1,1 | `sign-cyan-tall` |
| 6 | 1,2 | `sign-magenta-wide` |
| 7 | 1,3 | `sign-amber-wide` |
| 8 | 2,0 | `rooftop-hvac-cluster` |
| 9 | 2,1 | `rooftop-vent-bank` |
| 10 | 2,2 | `rooftop-service-box` |
| 11 | 2,3 | `rooftop-aerial-rail` |
| 12 | 3,0 | `rail-amber-dashes` |
| 13 | 3,1 | `rail-cyan-nodes` |
| 14 | 3,2 | `rail-mixed-platform` |
| 15 | 3,3 | `rail-safety-endcaps` |

Cells 0–11 have transparent outer edges. Rail cells 12–15 connect exactly at
their left/right edges and have transparent top/bottom edges. Fully transparent
pixels are normalized to transparent black to prevent filtered color halos.

Regenerate with `python scripts/generate-facade-emissive-atlas.py`. The focused
test regenerates into two temporary directories and requires byte-identical PNGs.