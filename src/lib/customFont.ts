/* ============================================================
   Пользовательский шрифт WinChat.

   Пользователь выбирает .ttf/.otf в настройках кастомизации — файл
   сохраняется в IndexedDB (переживает перезапуск), а на <html>
   накладывается @font-face + правило, которое делает этот шрифт
   основным для всего интерфейса. Кнопка «Сбросить» удаляет файл
   и возвращает стандартный шрифт приложения.
   ============================================================ */

const DB_NAME = "winchat-custom-fonts";
const STORE = "font";
const RECORD_KEY = "current";
const META_KEY = "winchat_custom_font_name";
const STYLE_ID = "winchat-custom-font-style";
const FAMILY = "WinChatCustom";

interface FontRecord {
  blob: Blob;
  name: string;
}

/** Текущий object URL, чтобы корректно освобождать предыдущий. */
let currentUrl: string | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readRecord(): Promise<FontRecord | null> {
  return openDb().then(
    (db) =>
      new Promise<FontRecord | null>((resolve) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(RECORD_KEY);
        req.onsuccess = () => resolve((req.result as FontRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
        tx.oncomplete = () => db.close();
      })
  );
}

function writeRecord(rec: FontRecord): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(rec, RECORD_KEY);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      })
  );
}

function deleteRecord(): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(RECORD_KEY);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      })
  );
}

function fontFormat(name: string): string {
  return /\.otf$/i.test(name) ? "opentype" : "truetype";
}

/** Наложить @font-face и глобальное правило поверх всего интерфейса. */
function injectStyle(url: string, name: string): void {
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = `
@font-face {
  font-family: "${FAMILY}";
  src: url("${url}") format("${fontFormat(name)}");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
html {
  --font-sans: "${FAMILY}", ui-sans-serif, system-ui, sans-serif;
  --font-app: "${FAMILY}", ui-sans-serif, system-ui, sans-serif;
}
html,
html body,
html body *,
html body *::before,
html body *::after {
  font-family: "${FAMILY}", var(--font-sans) !important;
}
`;
}

function removeStyle(): void {
  document.getElementById(STYLE_ID)?.remove();
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
}

/** Имя текущего пользовательского шрифта (синхронно, из localStorage). */
export function getCustomFontName(): string | null {
  try {
    return localStorage.getItem(META_KEY);
  } catch {
    return null;
  }
}

/** Сохранить выбранный файл и сразу применить его ко всему интерфейсу. */
export async function saveCustomFont(file: File): Promise<string> {
  await writeRecord({ blob: file, name: file.name });
  try {
    localStorage.setItem(META_KEY, file.name);
  } catch {
    /* no-op */
  }
  await applyStoredCustomFont();
  return file.name;
}

/** Применить сохранённый шрифт (если он есть). Возвращает имя или null. */
export async function applyStoredCustomFont(): Promise<string | null> {
  const rec = await readRecord();
  if (!rec) {
    removeStyle();
    return null;
  }
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = URL.createObjectURL(rec.blob);
  injectStyle(currentUrl, rec.name);
  try {
    localStorage.setItem(META_KEY, rec.name);
  } catch {
    /* no-op */
  }
  return rec.name;
}

/** Сбросить пользовательский шрифт и вернуть стандартный. */
export async function clearCustomFont(): Promise<void> {
  await deleteRecord();
  try {
    localStorage.removeItem(META_KEY);
  } catch {
    /* no-op */
  }
  removeStyle();
}

/** Инициализация при старте приложения. */
export async function initCustomFont(): Promise<void> {
  await applyStoredCustomFont();
}
