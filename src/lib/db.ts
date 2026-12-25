import type { ChatSession, CollectionItem } from "../types";

const DB_NAME = "exydus_workspace_db";
const DB_VERSION = 1;
const STORE_CHATS = "chats";
const STORE_ITEMS = "collection";

export const STARTER_COLLECTION: CollectionItem[] = [
  {
    id: "starter-eclipse",
    kind: "image",
    title: "Eclipsă Totală de Soare",
    subtitle: "Fotografie astronomică monocromă cu coroană de argint",
    prompt: "Total solar eclipse in deep space, razor-sharp silver corona ring in pure obsidian darkness, Leica Monochrom look",
    createdAt: Date.now() - 1000 * 60 * 60 * 20,
    favorite: true,
    tags: ["spațiu", "eclipsă", "monocrom"],
    imageUrl: "/src/assets/images/exydus_eclipse_hero_1797771149158.jpg",
    aspectRatio: "16:9",
  },
  {
    id: "starter-orbital",
    kind: "image",
    title: "Observator Orbital Lunar",
    subtitle: "Arhitectură brutalistă suspendată deasupra orizontului lunar",
    prompt: "Minimalist brutalist space observatory and circular orbital ring above lunar horizon, stark black and white sunlight",
    createdAt: Date.now() - 1000 * 60 * 60 * 14,
    favorite: true,
    tags: ["arhitectură", "orbită", "lună"],
    imageUrl: "/src/assets/images/exydus_orbital_station_1797771150213.jpg",
    aspectRatio: "4:3",
  },
  {
    id: "starter-blackhole",
    kind: "image",
    title: "Orizontul Evenimentelor",
    subtitle: "Lentilă gravitațională monocromă și disc de acreție argintiu",
    prompt: "Supermassive black hole accretion disk, pure pitch black event horizon with silver gravitational lensing arcs",
    createdAt: Date.now() - 1000 * 60 * 60 * 8,
    favorite: false,
    tags: ["singularitate", "fizică", "cosmos"],
    imageUrl: "/src/assets/images/exydus_black_hole_1797771150169.jpg",
    aspectRatio: "4:3",
  },
  {
    id: "starter-lunar",
    kind: "image",
    title: "Creste și Cratere Lunare",
    subtitle: "Relief lunar tăiat de lumină rasă și umbre de cerneală",
    prompt: "Dramatic high-contrast black and white aerial photograph of lunar crater terrain and sharp mountain ridges",
    createdAt: Date.now() - 1000 * 60 * 60 * 3,
    favorite: false,
    tags: ["lună", "relief", "monocrom"],
    imageUrl: "/src/assets/images/exydus_lunar_terrain_1797771149896.jpg",
    aspectRatio: "4:3",
  },
  {
    id: "starter-video-preset",
    kind: "video",
    title: "Secvență: Disc de Acreție",
    subtitle: "Preset video interactiv gata de randat și exportat WebM",
    prompt: "Simulare cinematografică alb-negru cu inele orbitale în jurul unei găuri negre",
    createdAt: Date.now() - 1000 * 60 * 60 * 2,
    favorite: false,
    tags: ["video", "orbită", "motion"],
    imageUrl: "/src/assets/images/exydus_black_hole_1797771150169.jpg",
    aspectRatio: "16:9",
    videoConfig: {
      title: "Orizont Exydus",
      subtitle: "Simulare gravitațională monocromă",
      engine: "blackhole",
      speed: 1.0,
      density: 1.2,
      contrast: 1.15,
      symmetry: 8,
      inverted: false,
      showOverlayText: true,
      aspectRatio: "16:9",
      durationSec: 6,
    },
  },
  {
    id: "starter-code-clock",
    kind: "code",
    title: "Cronometru Orbital Live",
    subtitle: "Mini-aplicație HTML interactivă în alb și negru",
    createdAt: Date.now() - 1000 * 60 * 40,
    favorite: false,
    tags: ["cod", "html", "interactiv"],
    codeContent: `<!doctype html>
<html lang="ro">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    height: 100vh; display: grid; place-items: center;
    background: #050506; color: #f4f4f6;
    font-family: system-ui, -apple-system, sans-serif;
  }
  .wrap { text-align: center; position: relative; }
  .ring {
    width: 220px; height: 220px; border-radius: 50%;
    border: 1px solid #27272a; display: grid; place-items: center;
    position: relative; margin: 0 auto 20px;
  }
  .sat {
    position: absolute; inset: -4px; border-radius: 50%;
    border-top: 2px solid #fff;
    animation: spin 12s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .time { font-size: 36px; font-weight: 600; letter-spacing: 0.04em; font-variant-numeric: tabular-nums; }
  .date { font-size: 12px; color: #a1a1aa; letter-spacing: 0.14em; text-transform: uppercase; margin-top: 6px; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="ring">
      <div class="sat"></div>
      <div>
        <div class="time" id="t">00:00:00</div>
        <div class="date" id="d">ORBITA LOCALĂ</div>
      </div>
    </div>
  </div>
  <script>
    function tick() {
      const n = new Date();
      document.getElementById('t').textContent = n.toLocaleTimeString('ro-RO', { hour12: false });
      document.getElementById('d').textContent = n.toLocaleDateString('ro-RO', { weekday: 'short', day: '2-digit', month: 'short' });
    }
    tick(); setInterval(tick, 1000);
  </script>
</body>
</html>`,
  },
];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CHATS)) {
        db.createObjectStore(STORE_CHATS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        db.createObjectStore(STORE_ITEMS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadChats(): Promise<ChatSession[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CHATS, "readonly");
      const req = tx.objectStore(STORE_CHATS).getAll();
      req.onsuccess = () => {
        const list = (req.result as ChatSession[]) || [];
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveChat(chat: ChatSession): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHATS, "readwrite");
      tx.objectStore(STORE_CHATS).put(chat);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore quota errors gracefully
  }
}

export async function deleteChat(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHATS, "readwrite");
      tx.objectStore(STORE_CHATS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function loadCollection(): Promise<CollectionItem[]> {
  try {
    const db = await openDb();
    const list = await new Promise<CollectionItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, "readonly");
      const req = tx.objectStore(STORE_ITEMS).getAll();
      req.onsuccess = () => resolve((req.result as CollectionItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    if (list.length === 0) {
      // Seed curated monochrome showcase items on first launch
      for (const item of STARTER_COLLECTION) {
        await saveCollectionItem(item);
      }
      return [...STARTER_COLLECTION].sort((a, b) => b.createdAt - a.createdAt);
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [...STARTER_COLLECTION];
  }
}

export async function saveCollectionItem(item: CollectionItem): Promise<void> {
  try {
    const db = await openDb();
    // Avoid persisting ephemeral object URLs when a Blob is stored
    const toStore: CollectionItem = item.videoBlob
      ? { ...item, videoUrl: undefined }
      : { ...item };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, "readwrite");
      tx.objectStore(STORE_ITEMS).put(toStore);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function deleteCollectionItem(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ITEMS, "readwrite");
      tx.objectStore(STORE_ITEMS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function clearAllLocalData(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_CHATS, STORE_ITEMS], "readwrite");
      tx.objectStore(STORE_CHATS).clear();
      tx.objectStore(STORE_ITEMS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

