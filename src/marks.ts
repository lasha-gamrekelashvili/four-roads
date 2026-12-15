export const badges = [
  '<path fill="#aa5534" d="m2 13 10-10q5-2 9 5l-10 12Z"/><path fill="#dc9155" d="m3 12 10-10 4 1L7 15z"/><circle cx="7" cy="16" r="5" fill="#ffce87"/><circle cx="7" cy="16" r="2" fill="#b76638"/>',
  '<path fill="#918ba1" d="M1 15 7 5l9-2 7 12-6 5H6Z"/><path fill="#d5cdcd" d="m1 15 6-10 9-2-5 10Z"/><path fill="#b6b2c3" d="m11 13 5-10 7 12Z"/>',
  '<path fill="#788c2d" d="M14 9Q12-1 5 3q0 6 9 6M12 8q-1-7 8-6-1 6-8 6"/><path fill="#dc4b38" d="M12 8C-1 1 1 21 9 21h6c8 0 10-20-3-13"/><circle cx="8" cy="12" r="2" fill="#ffb674"/>',
  '<path fill="#228686" d="M2 22V18q10-11 20 0v4Z"/><circle cx="12" cy="8" r="6" fill="#eda56c"/><path fill="#87503a" d="M5 9Q4 0 12 1q7 0 7 8L12 5Z"/>',
].map((s) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + s + '</svg>');

export const coin =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#c67621" d="M12 1 23 7v11l-11 6L1 18V7z"/><path fill="#ffcd4f" d="m12 1 11 6-1 9-10 5-10-5-1-9z"/><path fill="#fff09a" d="m12 1 11 6-11 6L1 7z"/><path fill="#e79529" d="m12 5 5 5-5 6-5-6z"/></svg>';
const paths = {
  pause: 'M6 4h3v16H6zM15 4h3v16h-3z',
  fast: 'M2 5v14l10-7zM12 5v14l10-7z',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',
  muted: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  full: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  flag: 'M5 22V3m0 1c5-5 9 4 16 0v10c-7 4-11-5-16 0',
  town: 'M3 21V5h4v4h3V5h4v4h3V5h4v16H3ZM10 21v-5a2 2 0 0 1 4 0v5',
  build: 'm3 19 10-10 2 2L5 21zM9 6l4-4 9 9-4 4zM5 5l3 3m8 8 4 4',
  people: 'M2 21v-2a7 6 0 0 1 14 0v2M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M16 4a3 3 0 0 1 0 6m2 4q4 1 4 6',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  compass: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M16.5 7.5l-3 6-6 3 3-6z',
  view: 'M2 12q10-15 20 0-10 15-20 0M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  pin: 'M5 10a7 7 0 1 1 14 0q0 4-7 12-7-8-7-12M10 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  frost: 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3m-6 16 3-3 3 3',
  oil: 'M12 2Q5 11 5 15a7 7 0 0 0 14 0q0-4-7-13M9 15q0 2 2 3',
  portcullis: 'M3 21V9q9-13 18 0v12M8 5v14m8-14v14M3 10h18M3 15h18',
  clock: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v6l4 3',
  right: 'M3 12h17m-6-6 6 6-6 6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  upgrade: 'M4 13l8-8 8 8M4 20l8-8 8 8',
  guide: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.2',
  remove: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  play: 'M6 3v18l14-9z',
  check: 'M3 13l6 6L21 5',
  gate: 'M2 21V9h4V5h4v4h4V5h4v4h4v12h-6v-5a4 4 0 0 0-8 0v5z',
};
export function mark(id: keyof typeof paths) {
  return (
    '<svg aria-hidden="true" class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[id] +
    '"/></svg>'
  );
}
export const tabIcons = [mark('town'), mark('build'), mark('people')];
export function amount(i: number, qty: number, short = false) {
  const name = ['timber', 'stone', 'food', 'gold'][i];
  return (
    '<span class="amount' + (short ? ' short' : '') + '">' + (i === 3 ? coin : badges[i]) + qty + ' ' + name + '</span>'
  );
}
