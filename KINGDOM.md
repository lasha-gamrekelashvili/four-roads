# Four Roads · Kingdom

Select **New kingdom** to start a 100-wave campaign. **Classic** keeps the original ten waves on a fixed island.

## Founding a keep

Choose a name, seed, island size, terrain, woodland, streams, resource abundance, season, difficulty and expedition. Reusing the seed and map settings reproduces the island. Pioneers start with 250 gold, 150 timber, 80 stone, 60 food and six villagers. Five other parties offer different specialties.

Move over dry land inside the pale boundary to preview the four roads. Click or tap to pin a site. Compare local yields, trade access and the length of each approach. Click again to move the pin. **New seed** rerolls the island and keeps your other settings.

**Found kingdom** grades the terraces near the keep and builds the roads, stairs and crossings. Each road has a straight final approach for a gate. The roads stay fixed once you settle.

## Your first few waves

1. Check which road is active. Click the corresponding gate letter or open **Kingdom → Build**. Choose a gate distance of three or four tiles, then choose a direction. Each gate uses 22 timber and 10 stone and needs both neighboring tiles free.
2. Click grass near the active road to place towers using gold. Building many copies of a tower type raises its displayed cost. A wall supports towers, extends their range and helps the gate on that side. Click the two endpoints of a straight row, or click twice on the same tile for a single section. Press Escape to cancel placement.
3. Place a camp, quarry and farm. Each starts with one worker if available. Look for the yield bonus when placing. Open **People** to assign workers, upgrade structures, hire more settlers or locate a workplace. Cottages supply beds.
4. Press **Start wave**. A frost rune triggers once when enemies approach it. The **Freeze** button affects the whole field. Villagers shelter during combat. Income, research and ship travel advance when you finish a wave. Waiting during planning earns nothing.
5. Pick an upgrade. Check **Town** for visitors and keep upgrades, **Study** for research, **Harbor** for voyages and **Explore** for six landmarks. Scouting costs food and immediately reveals the reward. Keep upgrades become available at waves 6, 16, 31, 46, 66 and 86. Named champions arrive every ten waves.

On a phone, tap to select, drag one finger to rotate and use two fingers to pan or pinch to zoom. Tap the minimap to jump across the island, the compass to reset the angle or the castle icon to frame the keep again.

On desktop, drag to orbit, right-drag or use WASD to pan, and scroll to zoom. Q and E turn the view. Click the compass for north or press Space to return to the keep.

## Saves

Each settlement has its own local browser save on the current site and port. **Continue kingdom** lists those saves. Closing during a battle or losing returns you to the last planning checkpoint when you load again. An unfinished card draft is saved too. A victory marks the slot and keeps the final wave available for replay. Sharing a seed recreates the geography, without transferring progress.

## Development

Run `npm run dev` to serve the game and `npm run build` for the production build.

- `npm run check:touch` checks taps, camera gestures, interrupted input and zoom projection.
- `npm run check:kingdom` checks paths across nine generated islands, construction, economy, rune activation, research, save round trips and all 100 waves. The lifecycle test increases keep health so leaks cannot end it early.
- `npm run balance:kingdom -- Coast standard` runs a simple automated player with normal health, a central keep, dry interior, and the specified seed and difficulty. Use it to compare balance changes across seeds.
- `npm run balance -- 2` samples the Classic strategies.

The generator lives in [world.ts](src/world.ts). [realm.ts](src/realm.ts) holds the economy and progression. [village.ts](src/village.ts) draws the keep, villagers and settlement. [council.ts](src/council.ts) connects construction and management to the game. [voyage.ts](src/voyage.ts) handles setup and local saves. The survey and the founded kingdom load as separate pages because the scene, routes and terrain are generated at startup.
