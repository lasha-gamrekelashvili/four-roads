const screen = document.getElementById('loading')!;

import('./main.ts').then(() => {
  document.body.classList.remove('starting');
  document.querySelector<HTMLButtonElement>('.title footer .main')?.focus({preventScroll:true});
  // Leave the artwork in place until the opacity transition has finished.
  Promise.allSettled(screen.getAnimations().map(a => a.finished)).then(() => screen.remove());
}).catch(error => {
  console.error('Four Roads could not start', error);
  document.getElementById('load-status')!.textContent = 'Could not load Four Roads';
  screen.querySelector<HTMLElement>('.channel')!.hidden = true;
  screen.querySelector('a')!.hidden = false;
});

export {};
