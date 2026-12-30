(function () {
  'use strict';
  window.Tempo = window.Tempo || {};

  const DB_NAME = 'tempo-music-db';
  const DB_VER = 1;
  let dbPromise = null;

  const mem = {
    tracks: new Map(),
    playlists: new Map(),
    kv: new Map()
  };

  function lsKey(key) { return 'tempo:kv:' + key; }

  const db = {
    persistent: true,
    memoryOnly: false,

    open() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve) => {
        if (!('indexedDB' in window)) {
          db.persistent = false;
          db.memoryOnly = true;
          resolve(null);
          return;
        }
        let req;
        try {
          req = indexedDB.open(DB_NAME, DB_VER);
        } catch (e) {
          db.persistent = false;
          db.memoryOnly = true;
          resolve(null);
          return;
        }
        req.onupgradeneeded = (e) => {
          const d = e.target.result;
          if (!d.objectStoreNames.contains('tracks')) {
            d.createObjectStore('tracks', { keyPath: 'id' });
          }
          if (!d.objectStoreNames.contains('playlists')) {
            d.createObjectStore('playlists', { keyPath: 'id' });
          }
          if (!d.objectStoreNames.contains('kv')) {
            d.createObjectStore('kv', { keyPath: 'key' });
          }
        };
        req.onsuccess = (e) => {
          const d = e.target.result;
          d.onversionchange = () => d.close();
          resolve(d);
        };
        req.onerror = () => {
          db.persistent = false;
          resolve(null);
        };
        req.onblocked = () => {
          db.persistent = false;
          resolve(null);
        };
      });
      return dbPromise;
    },

    async _tx(storeName, mode, fn) {
      const d = await db.open();
      if (!d || db.memoryOnly) return null;
      return new Promise((resolve, reject) => {
        let tx;
        try {
          tx = d.transaction(storeName, mode);
        } catch (e) {
          reject(e);
          return;
        }
        const store = tx.objectStore(storeName);
        let result;
        try {
          result = fn(store);
        } catch (e) {
          reject(e);
          return;
        }
        tx.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
        tx.onerror = () => reject(tx.error || new Error('IDB tx error'));
        tx.onabort = () => reject(tx.error || new Error('IDB tx abort'));
      });
    },

    async putTrack(t) {
      mem.tracks.set(t.id, t);
      try {
        await db._tx('tracks', 'readwrite', (s) => s.put(t));
      } catch (e) {
        console.warn('track persist failed', e);
      }
      return t;
    },

    async putTracks(list) {
      list.forEach((t) => mem.tracks.set(t.id, t));
      try {
        const d = await db.open();
        if (!d || db.memoryOnly) return list;
        await new Promise((resolve, reject) => {
          const tx = d.transaction('tracks', 'readwrite');
          const s = tx.objectStore('tracks');
          list.forEach((t) => s.put(t));
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
      } catch (e) {
        console.warn('bulk persist failed', e);
      }
      return list;
    },

    async getAllTracks() {
      const d = await db.open();
      if (!d || db.memoryOnly) return Array.from(mem.tracks.values());
      try {
        const rows = await new Promise((resolve, reject) => {
          const tx = d.transaction('tracks', 'readonly');
          const req = tx.objectStore('tracks').getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
        rows.forEach((t) => mem.tracks.set(t.id, t));
        return rows;
      } catch (e) {
        return Array.from(mem.tracks.values());
      }
    },

    async deleteTrack(id) {
      mem.tracks.delete(id);
      try { await db._tx('tracks', 'readwrite', (s) => s.delete(id)); } catch (e) {}
    },

    async clearTracks() {
      mem.tracks.clear();
      try { await db._tx('tracks', 'readwrite', (s) => s.clear()); } catch (e) {}
    },

    async putPlaylist(pl) {
      mem.playlists.set(pl.id, pl);
      try { await db._tx('playlists', 'readwrite', (s) => s.put(pl)); } catch (e) {}
      return pl;
    },

    async getAllPlaylists() {
      const d = await db.open();
      if (!d || db.memoryOnly) return Array.from(mem.playlists.values());
      try {
        const rows = await new Promise((resolve, reject) => {
          const tx = d.transaction('playlists', 'readonly');
          const req = tx.objectStore('playlists').getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
        rows.forEach((p) => mem.playlists.set(p.id, p));
        return rows;
      } catch (e) {
        return Array.from(mem.playlists.values());
      }
    },

    async deletePlaylist(id) {
      mem.playlists.delete(id);
      try { await db._tx('playlists', 'readwrite', (s) => s.delete(id)); } catch (e) {}
    },

    kvGetSync(key, fallback) {
      try {
        const raw = localStorage.getItem(lsKey(key));
        if (raw !== null) return JSON.parse(raw);
      } catch (e) {}
      return fallback;
    },

    async kvGet(key, fallback) {
      try {
        const raw = localStorage.getItem(lsKey(key));
        if (raw !== null) return JSON.parse(raw);
      } catch (e) {}
      const d = await db.open();
      if (d && !db.memoryOnly) {
        try {
          const val = await new Promise((resolve) => {
            const tx = d.transaction('kv', 'readonly');
            const req = tx.objectStore('kv').get(key);
            req.onsuccess = () => resolve(req.result ? req.result.value : undefined);
            req.onerror = () => resolve(undefined);
          });
          if (val !== undefined) {
            try { localStorage.setItem(lsKey(key), JSON.stringify(val)); } catch (e) {}
            return val;
          }
        } catch (e) {}
      }
      if (mem.kv.has(key)) return mem.kv.get(key);
      return fallback;
    },

    async kvSet(key, value) {
      mem.kv.set(key, value);
      try { localStorage.setItem(lsKey(key), JSON.stringify(value)); } catch (e) {}
      try { await db._tx('kv', 'readwrite', (s) => s.put({ key, value })); } catch (e) {}
    },

    async kvDel(key) {
      mem.kv.delete(key);
      try { localStorage.removeItem(lsKey(key)); } catch (e) {}
      try { await db._tx('kv', 'readwrite', (s) => s.delete(key)); } catch (e) {}
    }
  };

  Tempo.db = db;
})();
