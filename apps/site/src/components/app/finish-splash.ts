const SLIDE_MS = 440;

export async function finishSplash({ waitForGleam = false } = {}) {
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  if (!motion.matches || !Element.prototype.animate) return;

  const splash = document.querySelector<HTMLElement>('[data-launch-splash]')!;
  const art = splash.querySelector<HTMLElement>('[data-splash-art]')!;
  const runner = splash.querySelector<HTMLElement>('[data-splash-runner]')!;
  const landing = splash.querySelector<HTMLElement>('[data-runner-landing]')!;

  if (waitForGleam) {
    const gleam = art.getAnimations({ subtree: true }).find(
      (animation) => 'animationName' in animation && animation.animationName === 'splash-gleam',
    );
    await gleam?.finished.catch(() => {});
    if (!motion.matches) return;
  }

  const svg = runner.querySelector('svg')!;
  const silhouette = svg.querySelector('g')!.getBBox();
  const viewBox = svg.viewBox.baseVal;
  const start = runner.getBoundingClientRect();
  const target = landing.getBoundingClientRect();
  const scale = target.height / (silhouette.height * start.height / viewBox.height);
  const silhouetteCenterX = (silhouette.x + silhouette.width / 2 - viewBox.x) / viewBox.width - 0.5;
  const silhouetteCenterY = (silhouette.y + silhouette.height / 2 - viewBox.y) / viewBox.height - 0.5;
  const x = target.left - start.left - start.width * (0.5 + silhouetteCenterX * scale);
  const y = target.top + target.height / 2 - start.top - start.height * (0.5 + silhouetteCenterY * scale);

  splash.dataset.finishing = '';
  const flight = runner.animate(
    [
      { transform: 'none' },
      { transform: `translate(${x}px, ${y}px) scale(${scale})`, filter: 'none' },
    ],
    { duration: SLIDE_MS, easing: 'cubic-bezier(0.25, 0.65, 0.25, 1)', fill: 'forwards' },
  );
  // Backgrounded browsers can defer animation completion callbacks.
  let deadline: number | undefined;
  try {
    await Promise.race([
      flight.finished,
      new Promise<void>((resolve) => { deadline = window.setTimeout(resolve, SLIDE_MS + 100); }),
    ]);
  } finally {
    window.clearTimeout(deadline);
  }
}
