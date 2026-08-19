# Test Town

![Test Town municipal works interface authorizing a bridge crossing](public/test-town-city-showcase.png)

An original, static isometric city-building sandbox inspired by mid-1990s simulation games.

## Run

```bash
npm install
npm run dev
npm run build
npm test
```

Use the toolbar or keyboard shortcuts to build roads, infrastructure, zones, and utilities. Save/load uses localStorage. This proof of concept intentionally uses original procedural pixel-style canvas art rather than copyrighted assets.

## Electricity and employment

- Power lines form cardinally connected local grids. A completed solar array or wind turbine supplies only a line network that reaches residential or commercial zoning.
- Every contiguous residential/commercial zoned area must touch an active power-line component somewhere along its boundary to develop and remain livable. Power conducts through the connected zoned area. One hovering lightning warning marks each completely unpowered zone group.
- Solar supplies 40 kWh/tick; wind supplies 72 kWh/tick. Starter houses, townhouses, and apartments consume 8, 12, and 16 kWh/tick; commercial blocks and factories consume 16 kWh/tick.
- Each powered completed 1×1 commercial building or factory provides 12 jobs.
- The lightning-button Grid Monitor shows the latest 120 ticks of supply, residential use, commercial use, reserve, and historical deficits.

## Industrial production and upgrades

- New industrial zoning develops into Small Factories once it has road access, a local powered grid, spare capacity, and residents to employ.
- Each completed powered factory produces 2 raw materials per month and contributes 6 pollution. Pollution subtracts up to 25 points from city happiness.
- Each completed powered commercial building can craft one batch per month: 2 raw materials become 1 finished good. Raw materials and goods are capped at 99.
- Completing the first factory unlocks the Upgrade tool (`U`). Upgrades are atomic: missing coins, goods, XP, electricity, or spare local-grid capacity leaves the city unchanged.
- Starter House → Townhouse costs $250 + 2 goods and grants 5 XP. Population rises from 8 to 12.
- Townhouse → Garden Apartment costs $500 + 4 goods, requires 5 XP, and grants 10 XP. Population rises from 12 to 20.
- Commercial Low-rise → Tower costs $350 + 3 goods and grants 4 XP.
- Existing v1 saves migrate with zero raw materials, goods, XP, and pollution; new production progress persists in the same localStorage save.
