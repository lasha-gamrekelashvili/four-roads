Model files (.glb) go here. See src/assets.ts for the names the game looks for.
The default scene uses procedural 3D meshes. See src/castle.ts for the fortifications,
src/models.ts for towers, src/raiders.ts for enemies and src/forest.ts for pines and rocks.

Right now the game uses no model files. All seven are kept in saved-models/.
To use one again, move it from there into this folder. Nothing else has to change.
(arrow.glb and arrow-top.glb belong together. The git tag "with-models" has the game with all of them in.)

  arrow.glb      Arrow tower          3,194 triangles, Meshy, 13 Dec 2026
  arrow-top.glb  its turning crossbow  1,360 triangles, Meshy, 13 Dec 2026
  keep.glb       the castle            6,320 triangles, Meshy, 13 Dec 2026
  wall-wood.glb  empty wall tile       1,341 triangles, Meshy, 13 Dec 2026
  wall-stone.glb built-on wall tile    1,576 triangles, Meshy, 13 Dec 2026
  corner.glb     round wall corner     2,368 triangles, Meshy, 13 Dec 2026
  gatehouse.glb  tower beside a gate   2,982 triangles, Meshy, 13 Dec 2026

How these were made, so later models match:
  1. Meshy Agent: concept images first, then a 3D model of each approved image with Smart Topology.
  2. Style words: low poly, stylized, flat shading, simple bold shapes, few small details, clean edges, game-ready.
  3. Colours: light grey stone, warm brown wood, dark iron bands, plus one strong colour per tower (yellow here).
  4. About 3,000 triangles for a tower, 1,500 for a turning part. GLB with textures.
  5. A part that turns to aim is its own model, on a short round post.

Meshy textures are 2048px and about 3 MB each, so shrink every new file before it goes in here:
  npx @gltf-transform/cli resize in.glb mid.glb --width 1024 --height 1024
  npx @gltf-transform/cli webp mid.glb out.glb --quality 88

The game fixes size and position by itself. Only the direction is set by hand: `quarters` in src/assets.ts.

Wall pieces need flat ends and a flat walkway. The game stretches them to fit a tile exactly.

See ../../ART_DIRECTION.md for the approved visual style. The current title uses
island.webp and island-logo.webp. The playable island uses meshes
in island.ts, forest.ts and castle.ts. portal.ts draws the four spawn doorways.
kingdom.webp supplies building materials. src/landscape.ts samples highlands.webp
for flagstones, snow and grass. Keep the quadrant layout when replacing the atlas.
src/ink.ts draws outlines from scene depth after the 3D scene renders.
