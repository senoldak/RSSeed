export const DB_NAME = 'rsseed';
export const DB_VERSION = 1;

let cachedDb = null;

export function openDatabase() {
  if (cachedDb) return cachedDb;
  cachedDb = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('feeds')) {
        const feedStore = db.createObjectStore('feeds', { keyPath: 'id', autoIncrement: true });
        feedStore.createIndex('url', 'url', { unique: true });
      }
      if (!db.objectStoreNames.contains('articles')) {
        const articleStore = db.createObjectStore('articles', { keyPath: 'id' });
        articleStore.createIndex('feedId', 'feedId');
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return cachedDb;
}

function tx(db, storeName, mode, run) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const request = run(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function getAll(storeName) {
  const db = await openDatabase();
  return tx(db, storeName, 'readonly', (store) => store.getAll());
}

export async function getRecord(storeName, key) {
  const db = await openDatabase();
  return tx(db, storeName, 'readonly', (store) => store.get(key));
}

export async function putRecord(storeName, value) {
  const db = await openDatabase();
  return tx(db, storeName, 'readwrite', (store) => store.put(value));
}

export async function deleteRecord(storeName, key) {
  const db = await openDatabase();
  return tx(db, storeName, 'readwrite', (store) => store.delete(key));
}

export async function countIndex(storeName, indexName, query) {
  const db = await openDatabase();
  return tx(db, storeName, 'readonly', (store) => store.index(indexName).count(query));
}
