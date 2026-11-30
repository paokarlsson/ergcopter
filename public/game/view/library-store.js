// Webbläsarens lagring för uppdragsbiblioteket (missions-plan.md §7): IndexedDB, eftersom
// radioljudet inte får plats i localStorage. Samma gränssnitt som MissionLibrary vill ha
// (core/library.js). Utan IndexedDB (t.ex. privat läge) blir det null: biblioteket finns
// då bara under sessionen.

const DB_NAME = 'skierg.missions.v1';

/** Öppnar lagringen, eller null om webbläsaren inte har IndexedDB. */
export async function openLibraryStore() {
  if (!globalThis.indexedDB) return null;
  try {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('missions', { keyPath: 'id' });
        req.result.createObjectStore('audio');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const run = (store, mode, work) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = work(tx.objectStore(store));
        tx.oncomplete = () => resolve(req?.result);
        tx.onerror = () => reject(tx.error);
      });
    return {
      async load() {
        const missions = await run('missions', 'readonly', (s) => s.getAll());
        const keys = await run('audio', 'readonly', (s) => s.getAllKeys());
        const urls = await run('audio', 'readonly', (s) => s.getAll());
        return { missions, audio: Object.fromEntries(keys.map((k, i) => [k, urls[i]])) };
      },
      saveMission: (m) => run('missions', 'readwrite', (s) => s.put(m)),
      saveAudio: (text, url) => run('audio', 'readwrite', (s) => s.put(url, text)),
    };
  } catch {
    return null;
  }
}
