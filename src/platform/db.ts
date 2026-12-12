// One IndexedDB database for everything the app keeps. A module that needs a new
// store bumps VERSION and adds it to STORES; existing data is untouched.
const DB_NAME = 'princess-app';
const VERSION = 1;
export const STORES = ['settings'] as const;
export type StoreName = (typeof STORES)[number];

export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
      // Stores that are no longer used are removed so their data does not take up space.
      for (const name of Array.from(db.objectStoreNames)) {
        if (!(STORES as readonly string[]).includes(name)) db.deleteObjectStore(name);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open storage'));
    request.onblocked = () => reject(new Error('Storage is blocked by another tab'));
  });
}
