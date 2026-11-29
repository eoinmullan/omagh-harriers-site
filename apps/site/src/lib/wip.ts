// The WIP flag (see the README): work in progress shows in dev and hides in
// production, unless the browser has been told otherwise with
// `wipNav.enable()` or `wipNav.disable()`, which store their choice under this
// key. Layout.astro's inline script applies the same rule to `data-wip`
// elements before the page paints; this is the rule for code that can import
// it, like the registrar's island.

export const WIP_STORAGE_KEY = 'wipNav';

export function wipIsShown(stored: string | null, devMode: boolean): boolean {
  return stored !== null ? stored === 'true' : devMode;
}

/** In the browser: whether work in progress is showing on this one. */
export function wipIsShownHere(): boolean {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(WIP_STORAGE_KEY);
  } catch {
    stored = null;
  }
  return wipIsShown(stored, import.meta.env.DEV);
}
