# Subagent ownership

- HUD/action menu: `src/ui`, `src/tools`
- Terrain/world generation: `src/world`
- Editor/construction: `src/editor`
- Pixel-art/rendering: `src/rendering`, `src/styles`
- Integration: `src/app`, `src/simulation`, shared `src/core`

Shared contracts are owned by the integration pass and must not be redefined.
