// Inside the club app, moving between sections replaces the page rather than
// adding to history, as switching tabs does in a native app. So the app's
// history only ever holds the screens of the section on show, and back from
// that section's first screen closes the app (on Android) instead of walking
// back through every section visited since it was opened.
//
// In a browser a section is a page like any other, so its link adds to history
// as links do.
export function openSection(href: string) {
  window.location.replace(href);
}

/** A click on a section's link: in place inside the app, an ordinary link in a browser. */
export function followSectionLink(event: MouseEvent, href: string, inApp: boolean) {
  if (!inApp) return;
  event.preventDefault();
  openSection(href);
}
