const DB_NAME = 'rotorwatch-audio';
const STORE_NAME = 'files';
const AUDIO_KEY = 'custom-alert';

export interface StoredAudio {
  name: string;
  type: string;
  blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open audio store'));
  });
}

export async function saveCustomAudio(file: File): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ name: file.name, type: file.type, blob: file }, AUDIO_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not save audio'));
    tx.onabort = () => reject(tx.error ?? new Error('Could not save audio'));
  });
  db.close();
}

export async function loadCustomAudio(): Promise<StoredAudio | null> {
  const db = await openDb();
  const result = await new Promise<StoredAudio | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(AUDIO_KEY);
    request.onsuccess = () => {
      const value = request.result as StoredAudio | undefined;
      resolve(value && value.blob instanceof Blob ? value : null);
    };
    request.onerror = () => reject(request.error ?? new Error('Could not load audio'));
  });
  db.close();
  return result;
}

export async function deleteCustomAudio(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(AUDIO_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not delete audio'));
  });
  db.close();
}
