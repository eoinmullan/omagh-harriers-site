// Moving between the club app's sections replaces the page rather than adding
// to history, as switching tabs does in a native app. So the app's history only
// ever holds the screens of the section on show, and back from that section's
// first screen closes the app (on Android) instead of walking back through
// every section visited since it was opened.
export function openSection(href: string) {
  window.location.replace(href);
}
