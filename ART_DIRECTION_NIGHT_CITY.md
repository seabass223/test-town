# Nocturnal Miniature City — Fixed Art-Direction Contract

## Intent

Adapt the supplied reference's transferable visual vocabulary into CivicWorks as an original deterministic Canvas 2D cityscape. Do not copy logos, readable signs, exact buildings, rail layouts, or identifying artwork.

Target reference: `C:\Users\kyles\AppData\Local\hermes\cache\images\img_d68077bfaa33.jpeg`

## Measured baseline

| Metric | Reference | Last developed CivicWorks frame | Acceptance band |
|---|---:|---:|---:|
| Mean luminance | 59.2 | 149.2 | 50–75 |
| Pixels below luminance 45 | 47.8% | 3.0% | 35–55% |
| Pixels above luminance 180 | 3.1% | 15.4% | 2–6% |
| Warm-emissive pixels | 3.4% | 0.6% | 2.5–5.0% |
| Cool-emissive pixels | 10.6% | 6.2% | 7–13% |
| Near-field edge energy | 10.9 | 19.3 | ≤60% of focal-band energy |
| Focal-band edge energy | 25.6 | 24.0 | 20–32 |
| Far-field edge energy | 9.1 | 17.7 | ≤55% of focal-band energy |

The developed full-frame baseline includes UI while the reference is almost entirely world imagery. A matched 16:9 world-only crop was therefore also measured: mean luminance `160.2`, dark ratio `0.04%`, bright ratio `2.14%`, warm emissives `1.48%`, cool emissives `2.25%`, near/focus edge ratio `1.14`, far/focus edge ratio `.97`; it passes only `1/7` automated reference checks. Final comparison must always include this world-only framing class.

## Essential transferable qualities

### Target palette

- Deep night: `#071426`, `#0B1D31`
- Asphalt: `#182638`, `#263747`
- Cool building shadow: `#294A59`, `#426A73`
- Lit concrete: `#9AA69A`, `#C4B99B`
- Cyan light: `#28D9F2`, `#72F3FF`
- Warm light: `#FFB52E`, `#FF7A18`, `#FFE08A`
- Sparse accents: `#FF3A9C`, `#F23C2D`, `#84F34E`

### Massing and focus ratios

- Low-rise, approximately 2–6 stories: 65–75% of developed structures.
- Mid-rise, approximately 7–12 stories: 20–30%.
- Tall landmarks, approximately 13–20 stories: 5–10%, concentrated loosely around transit and arterials.
- Sharp focal band: 38–70% of frame height.
- Upper softness ramp: 0–25%.
- Foreground softness ramp: 78–100%.
- Rail infrastructure should dominate roads visually, with a rear horizontal deck and a second diagonal corridor creating layered circulation.

1. Deep navy, charcoal, blue-gray, and muted concrete dominate the frame.
2. Warm windows and street/rail lights puncture large dark masses instead of making the whole scene bright.
3. Cyan, teal, magenta, and amber signs appear as restrained focal accents without readable copied text.
4. Dense low- and mid-rise blocks form most of the city; taller narrow towers are sparse landmarks.
5. Rail and road corridors cross the urban fabric at more than one depth/elevation.
6. Roof silhouettes contain HVAC boxes, access huts, vents, tanks, and utility clutter at gameplay-readable scale.
7. The center band carries the highest detail and contrast. Near and far bands are softer, darker, and less saturated.
8. Light pools and emissive spill are localized. Buildings retain world-facing facades and do not billboard.
9. The map reads as an inhabited urban machine: traffic lights, active windows, infrastructure, smoke/steam, and utility motion must express simulation state.
10. The UI supports the city image rather than occupying most of the visual hierarchy.

## Prohibited shortcuts

- A single global blue overlay presented as night lighting.
- Full-scene Gaussian blur that destroys tool readability or pixel-art edges.
- Random per-frame window flicker or unseeded sign colors.
- One-pixel noise used as texture.
- Copied signs, logos, readable business names, building silhouettes, or exact rail geometry from the reference.
- Camera-facing building facades or billboards.
- Decorative rails that falsely claim functional transit without being labeled as visual-only.
- Hiding sparse content with darkness or depth of field.

## Fixed 100-point rubric

- Urban density and massing: 20
- Night palette and material separation: 15
- Emissive hierarchy and localized light: 15
- Infrastructure layering and legibility: 15
- Building silhouette/content variety: 15
- Depth, atmosphere, and miniature focus treatment: 10
- Simulation-to-visual feedback: 5
- UI/world composition and interaction readability: 5

### Gates

- **Below 70:** reject; major reconstruction required.
- **70–79:** directionally correct prototype; reject for final delivery.
- **80–89:** strong production-quality match of visual vocabulary.
- **90+:** exceptional; requires blind A/B preference wins in at least six of eight rubric categories.

No score above 80 is valid without:

- an empty-map frame;
- a developed-city frame;
- a world-only matched crop;
- zero hover overlays during material grading;
- a separate interaction frame proving previews remain legible;
- browser console and performance evidence;
- three independent masked-label reviews using this unchanged rubric.
