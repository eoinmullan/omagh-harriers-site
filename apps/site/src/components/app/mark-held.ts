import { useEffect } from 'react';
import type { AppSection } from '../../lib/app/sections';

// An offline section's page is prerendered, so its section bar lists every
// section (OfflineSectionLayout.astro). Once the island knows who's signed
// in, it says on <html> which are held, as Layout.astro does on the server,
// and global.css shows those.
export function useMarkHeldSections(held: readonly AppSection[]) {
  const keys = held.map((section) => section.key).join(' ');
  useEffect(() => {
    document.documentElement.dataset.appHeld = keys;
  }, [keys]);
}
