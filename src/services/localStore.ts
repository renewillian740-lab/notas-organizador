const DB_NAME = 'organizador_nf_local_v1';
const DB_VERSION = 1;
const STORE_PDFS = 'pdfs';
const STORE_HANDLES = 'handles';

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_PDFS)) {
          db.createObjectStore(STORE_PDFS);
        }
        if (!db.objectStoreNames.contains(STORE_HANDLES)) {
          db.createObjectStore(STORE_HANDLES);
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.warn('IndexedDB indisponível:', request.error);
        resolve(null);
      };
    } catch (err) {
      console.warn('Falha ao abrir IndexedDB:', err);
      resolve(null);
    }
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = executor(store);

      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => {
        console.warn(`Erro IndexedDB (${storeName}):`, req.error);
        resolve(null);
      };
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch (err) {
      console.warn(`Erro transação IndexedDB (${storeName}):`, err);
      db.close();
      resolve(null);
    }
  });
}

export const localStore = {
  async savePdf(id: string, file: Blob): Promise<void> {
    if (!id || !file) return;
    await withStore(STORE_PDFS, 'readwrite', (store) => store.put(file, id));
  },

  async getPdf(id: string): Promise<Blob | null> {
    if (!id) return null;
    const res = await withStore<Blob>(STORE_PDFS, 'readonly', (store) => store.get(id));
    return res instanceof Blob ? res : null;
  },

  async deletePdf(id: string): Promise<void> {
    if (!id) return;
    await withStore(STORE_PDFS, 'readwrite', (store) => store.delete(id));
  },

  async clearAllPdfs(): Promise<void> {
    await withStore(STORE_PDFS, 'readwrite', (store) => store.clear());
  },

  async saveDirHandle(key: string, handle: any): Promise<void> {
    if (!key || !handle) return;
    await withStore(STORE_HANDLES, 'readwrite', (store) => store.put(handle, key));
  },

  async getDirHandle(key: string): Promise<any | null> {
    if (!key) return null;
    return await withStore(STORE_HANDLES, 'readonly', (store) => store.get(key));
  },

  async clearHandles(): Promise<void> {
    await withStore(STORE_HANDLES, 'readwrite', (store) => store.clear());
  },
};
