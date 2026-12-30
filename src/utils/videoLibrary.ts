import type { SavedVideoItem } from "../types";

const DB_NAME = "manimstudio_video_library_v1";
const DB_VERSION = 1;
const STORE_NAME = "videos";

interface StoredVideoRecord extends SavedVideoItem {
  blob: Blob;
}

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Browser IndexedDB storage is unavailable."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("savedAt", "savedAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("Could not open ManimStudio video library database."));
  });
}

function stripBlob(record: StoredVideoRecord): SavedVideoItem {
  const { blob: _blob, ...meta } = record;
  return meta;
}

export async function saveVideoToLibrary(
  meta: SavedVideoItem,
  blob: Blob
): Promise<SavedVideoItem> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const record: StoredVideoRecord = { ...meta, blob };
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(meta);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Failed to save video to browser library."));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error("Saving video was aborted (browser storage quota may be full)."));
    };
  });
}

export async function listSavedVideos(): Promise<SavedVideoItem[]> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      db.close();
      const rows = Array.isArray(req.result) ? (req.result as StoredVideoRecord[]) : [];
      const items = rows
        .map(stripBlob)
        .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
      resolve(items);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error("Failed to load saved videos."));
    };
  });
}

export async function getSavedVideoBlob(id: string): Promise<Blob | null> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => {
      db.close();
      const record = req.result as StoredVideoRecord | undefined;
      resolve(record?.blob ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error("Failed to read saved video file."));
    };
  });
}

export async function renameSavedVideo(id: string, nextTitle: string): Promise<void> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => {
      const record = req.result as StoredVideoRecord | undefined;
      if (record) {
        record.title = nextTitle.trim() || record.title;
        store.put(record);
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Failed to rename saved video."));
    };
  });
}

export async function deleteSavedVideo(id: string): Promise<void> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Failed to delete saved video."));
    };
  });
}

export async function clearSavedVideos(): Promise<void> {
  const db = await openVideoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Failed to clear saved videos."));
    };
  });
}
