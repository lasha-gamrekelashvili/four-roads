# Four Roads · Island style

The summer island is the visual reference for new work. Keep the look consistent from the title through gameplay and upgrades.

![Island key art](src/assets/island.webp)

## World

Use a sunlit miniature diorama with crisp, faceted silhouettes and soft contact shadows. The default camera looks down at 46 degrees with a 30-degree yaw. Keep the world readable at normal gameplay zoom and from every side of the keep. The minimap stays north-up. Its arrow and the compass needle show the camera heading. Resetting the compass restores the starting angle around the current focus.

- Build the keep and walls from warm white masonry with lavender shadow faces. Round corner towers have inset peach plank decks. Square gatehouses frame shadowed arches. Reserve coral for the entrance canopy and use ivy sparingly.
- Group tiered yellow-green firs around pale paths. Break up the coastline with lilac rock, angular turf shelves, sand and quiet turquoise water.
- Concentrate magic at the four mountain doorways. Use blue crystal shards, pale luminous thresholds and reflected light. Let the active route brighten.
- Summer is the default. Winter keeps the same shapes and swaps in snow caps and cooler ground colors.

## Island terrain

Frame the keep on the highest lawn. Step down twice through broken turf and lavender stone to the coastal firs. Keep the warm stone stairs and coral timber crossings visible from the normal play camera. Use the outer bays for springs, waterfalls and seabirds. Keep the ocean glints and drifting cloud shadows quiet.

Fortified Valley fits an irregular coastline inside a 189 by 147 unit grid of 63 by 49 tiles. Use the same land and peak footprints for the terrain, build sites and minimap. Use [climate.ts](src/climate.ts) to blend snow, volcanic rock, sand and spring woodland around the north, east, south and west portals. Keep the central plateau green and all weather local to the passes. Keep the snowcaps in [highlands.ts](src/highlands.ts) above the northern passes, the two-stage waterfall above the western lake and the foreground ridges low. Place the portals on the outermost edges with their mountains on the coastal lip. Leave the springs and outcrops free of build sites. Use broad, varied cliff faces around the castle, with broken turf shelves, irregular buttresses and pale boulders clustered at corners. Keep the centers of adjacent tiles clear. Keep gameplay coordinates in [map.ts](src/map.ts). Use [relief.ts](src/relief.ts) for flat site heights and continuous road heights. [island.ts](src/island.ts) forms the coast and [coast.ts](src/coast.ts) animates its water and wildlife. Check the opening overview and tower placement zoom.

## Interface

Use the transparent island logo over open water. Preserve the castle silhouette on the right. On narrow screens give the art the middle of the screen between the crest and menu.

Use Alegreya SC for kingdom and dialog titles, Lilita One for actions and large numbers, and Nunito Variable for descriptions. The field HUD uses dark enamel with narrow brass rims and ivory lettering. Reserve gold for primary actions and the active road. Menus pair dark illustrated headers with warm parchment, small 3D portraits and visible prices. Reinforce color cues with labels.

The shared palette lives in [island-theme.ts](src/island-theme.ts). [interface.css](src/interface.css) styles the HUD and game panels. [mobile.css](src/mobile.css) adapts the layout for small screens. [ui.ts](src/ui.ts) draws the minimap and [view.ts](src/view.ts) draws health and floating messages. World asset modules include castle, forest, island, landscape and portal.

When checking new UI, try the title, guide, build options, gate repairs, upgrade draft and end screen. Check wide and narrow layouts, keyboard focus, long labels, and reduced motion. Keep important game actions readable over both bright snow and green terrain.

Use the fixed [Fortified Valley layout](src/valley.ts). Keep the hills, brooks, woodland and resource markers consistent across runs. Keep the western lake open and the meadows mostly green, with sparse wildflowers and occasional orchard trees. Scenery in [valley-life.ts](src/valley-life.ts) clears when a plot is built on. Keep the two rings of wall plots level. The keep anchors the four roads at its actual elevation. Fit the steps and bridge decks to the terrain. Connect yards with narrower ochre paths, timber crossings and small lanterns. Outline the active plot in cream or gold, give up to four neighboring plots a faint rim and trace the proposed street in dashed gold. Reserve warm coral, ivory and gold for the growing castle and jade roofs for the workshops. Draw the village and keep tiers in [village.ts](src/village.ts).

### Teaching through the interface

Use [portraits.ts](src/portraits.ts) for small views of actual buildings, settlers and enemies. Each model is rendered once per variant with the board renderer and reused across menus. Pair icons with readable labels, show costs beside actions, and give touch players a way to inspect range or output before spending. Keep the field guide and the [Kingdom ledger](src/ledger.ts) tied to the live simulation for prices, harvests and rewards.
