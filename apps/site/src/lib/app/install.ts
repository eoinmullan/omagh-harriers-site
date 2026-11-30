// Whether Home offers to put Harriers on the home screen, and how. Safari has
// no install prompt, so an iPhone is told Share, then Add to Home Screen. A
// browser with its own prompt gets a button. A desktop isn't offered either:
// on a desktop the site is the site.
//
// The guide offers itself once, until it's dismissed. After that, or on a
// phone whose browser hasn't offered its prompt (Chrome holds it back for a
// while after an uninstall), a quiet "Get the app" link asks for it. Asked
// for, it shows whatever dismissing it said, and with no prompt to offer it
// points to the browser's own menu, which can always install the app.

export type InstallGuide = 'share-sheet' | 'prompt' | 'browser-menu' | 'none';

export interface InstallContext {
  inApp: boolean;
  dismissed: boolean;
  /** The "Get the app" link was tapped. */
  asked: boolean;
  isApple: boolean;
  hasTouch: boolean;
  canPrompt: boolean;
}

export function installGuide(context: InstallContext): InstallGuide {
  if (context.inApp || !context.hasTouch) return 'none';
  if (context.dismissed && !context.asked) return 'none';
  if (context.isApple) return 'share-sheet';
  if (context.canPrompt) return 'prompt';
  return context.asked ? 'browser-menu' : 'none';
}

/** The "Get the app" link, on a phone whenever the guide isn't already showing. */
export function offersGetTheApp(context: InstallContext): boolean {
  return !context.inApp && context.hasTouch && installGuide(context) === 'none';
}

export const INSTALL_GUIDE_DISMISSED_KEY = 'harriers:install-guide-dismissed';
