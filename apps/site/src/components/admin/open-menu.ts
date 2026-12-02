// A filter menu's sheet (MenuTile.astro). On a phone it rises from the bottom
// of the screen, in reach of a thumb, as the section switcher's does. On
// anything wider it drops down from the tile that opened it, kept on the
// screen when the tile is near its right edge.

const WIDE = '(min-width: 640px)';
const GAP_PX = 6;
const EDGE_PX = 8;

export function openMenu(tile: HTMLElement, sheet: HTMLDialogElement) {
  if (!window.matchMedia(WIDE).matches) {
    sheet.removeAttribute('style');
    sheet.showModal();
    return;
  }
  const box = tile.getBoundingClientRect();
  Object.assign(sheet.style, { margin: '0', top: `${box.bottom + GAP_PX}px`, left: `${box.left}px`, right: 'auto', bottom: 'auto' });
  sheet.showModal();
  const room = document.documentElement.clientWidth - EDGE_PX - sheet.offsetWidth;
  if (box.left > room) sheet.style.left = `${Math.max(EDGE_PX, room)}px`;
}
