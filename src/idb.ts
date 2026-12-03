// Penyimpanan lokal untuk mode demo dan kanvas homepage
let db: Promise<IDBDatabase> | undefined;
const open = () =>
  (db ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("kado-kanvas", 2);
    request.onupgradeneeded = () => {
      for (const name of ["items", "pages"]) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));

export async function run<T>(store: "items" | "pages", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await open()).transaction(store, mode);
  const request = fn(tx.objectStore(store));
  return new Promise<T>((resolve, reject) => {
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
