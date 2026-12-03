export const STARTUP_KEY = 'harriers:startup';
export const STARTUP_FRAME_KEY = 'harriers:startup-frame';
export const MIN_SPLASH_MS = 1000;

export function nowInBrowser(): number {
  return performance.timeOrigin + performance.now();
}

export function carrySplash(startedAt: number, { width, height }: Pick<DOMRect, 'width' | 'height'>): boolean {
  try {
    sessionStorage.setItem(STARTUP_FRAME_KEY, JSON.stringify({ width, height }));
    sessionStorage.setItem(STARTUP_KEY, String(startedAt));
    return true;
  } catch {
    return false;
  }
}

export function waitForMinimumSplash(startedAt: number): Promise<void> {
  const remaining = MIN_SPLASH_MS - (nowInBrowser() - startedAt);
  return remaining > 0 ? new Promise((resolve) => window.setTimeout(resolve, remaining)) : Promise.resolve();
}
