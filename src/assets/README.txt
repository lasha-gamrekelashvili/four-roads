Model files (.glb) go here. See src/assets.ts for the names the game looks for.

  arrow.glb      Arrow tower          3,194 triangles, Meshy, 13 Dec 2026
  arrow-top.glb  its turning crossbow  1,360 triangles, Meshy, 13 Dec 2026

How these were made, so later models match:
  1. Meshy Agent: concept images first, then a 3D model of each approved image with Smart Topology.
  2. Style words: low poly, stylized, flat shading, simple bold shapes, few small details, clean edges, game-ready.
  3. Colours: light grey stone, warm brown wood, dark iron bands, plus one strong colour per tower (yellow here).
  4. About 3,000 triangles for a tower, 1,500 for a turning part. GLB with textures.
  5. A part that turns to aim is its own model, on a short round post.

The game fixes size and position by itself. Only the direction is set by hand: `quarters` in src/assets.ts.

Still grey-box, waiting for a file:
  keep.glb, wall-wood.glb, wall-stone.glb, corner.glb, gatehouse.glb
Wall pieces need flat ends and a flat walkway. The game stretches them to fit a tile exactly.
The ground is not a model. It is painted in src/ground.ts.
