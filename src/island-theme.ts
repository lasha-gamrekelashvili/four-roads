/**
 * FOUR ROADS / Island art direction
 * See ART_DIRECTION.md and assets/island.webp for the visual reference.
 * Shared colors for canvas and DOM. World materials include lighting compensation.
 */
export const palette = {
  ink: '#164258', soft: '#506879', stone: '#fff9ec', shade: '#b5a5ab',
  pine: '#8eb63b', sea: '#65dfdf', teal: '#127575', peach: '#ff9868',
  coral: '#d95335', gold: '#a85810', danger: '#bb3633', portal: '#8eafff',
  keep: '#42b591', line: '#dac9b9',
} as const;

export function applyIslandTheme(){
  const style = document.documentElement.style;
  for (const [name, color] of Object.entries(palette)) style.setProperty('--'+name,color);
}
