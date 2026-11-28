import { remove, SNAPSHOTS } from '../training/idb';
import { loadSnapshot, saveSnapshot, type Snapshot } from '../training/snapshot';
import { upgradeCopy, type EmergencyCopy } from './copy';

// The phone's copy, in the same IndexedDB store as the registrar's snapshots.

const KEY = 'emergency-contacts';

export const saveCopy = (copy: EmergencyCopy): Promise<void> => saveSnapshot(KEY, copy);

export async function loadCopy(): Promise<Snapshot<EmergencyCopy> | undefined> {
  const saved = await loadSnapshot<EmergencyCopy>(KEY);
  return saved && { ...saved, data: upgradeCopy(saved.data) };
}

export const forgetCopy = (): Promise<void> => remove(SNAPSHOTS, KEY);
