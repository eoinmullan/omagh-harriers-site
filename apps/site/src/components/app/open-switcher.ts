// The section switcher's sheet. On a phone it rises from the bottom of the
// screen, in reach of a thumb. On anything wider it drops down from the button
// that opened it, as a menu does, rather than appearing in the middle of a
// desktop screen.

const WIDE = '(min-width: 640px)';
const GAP_PX = 6;

export function openSwitcher(button: HTMLElement, sheet: HTMLDialogElement) {
  if (window.matchMedia(WIDE).matches) {
    const box = button.getBoundingClientRect();
    Object.assign(sheet.style, {
      margin: '0',
      top: `${box.bottom + GAP_PX}px`,
      right: `${document.documentElement.clientWidth - box.right}px`,
      bottom: 'auto',
      left: 'auto',
    });
  } else {
    sheet.removeAttribute('style');
  }
  sheet.showModal();
}
