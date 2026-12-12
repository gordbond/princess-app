// The Songbook in IndexedDB. A song is only stored when she taps the heart.
import { timestampName } from '../core/songs';
import { addUnique, openDb } from './db';

export interface Song {
  id: string;
  blob: Blob;
  type: string;
  durationMs: number;
  createdAt: string;
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction('songs', mode).objectStore('songs'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not read the Songbook'));
    });
  } finally {
    db.close();
  }
}

/** Keeps a song and returns its name (a timestamp). Asks the device to keep the data safe the first time. */
export async function addSong(blob: Blob, type: string, durationMs: number): Promise<string> {
  const now = new Date();
  const db = await openDb();
  try {
    const id = await addUnique(db, 'songs', { blob, type, durationMs: Math.round(durationMs), createdAt: now.toISOString() }, timestampName(now));
    void navigator.storage?.persist?.().catch(() => undefined);
    return id;
  } finally {
    db.close();
  }
}

/** The names of all kept songs, oldest first. */
export async function songKeys(): Promise<string[]> {
  const keys = await withStore('readonly', (s) => s.getAllKeys());
  return (keys as string[]).sort();
}

export async function getSong(id: string): Promise<Song | undefined> {
  return withStore('readonly', (s) => s.get(id) as IDBRequest<Song | undefined>);
}
