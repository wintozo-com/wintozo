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
const BUILTIN_KEY = "winchat_builtin_font_id";
const STYLE_ID = "winchat-custom-font-style";
const FAMILY = "WinChatCustom";

/* ---------- Встроенные шрифты (регистрируются в index.css) ---------- */
export interface BuiltInFont {
  id: string;
  label: string;
  family: string;
}

export const BUILT_IN_FONTS: BuiltInFont[] = [
  { id: "winchat-sans", label: "WinChat Sans", family: "WinChat Sans" },
  { id: "pixel-sans", label: "Pixel Sans (You)", family: "Google Sans WinChat" },
  { id: "standard", label: "Стандартный", family: "TikTok Sans" },
];

export function getBuiltinFontId(): string | null {
  try {
    const id = localStorage.getItem(BUILTIN_KEY);
    return id && BUILT_IN_FONTS.some((f) => f.id === id) ? id : null;
  } catch {
    return null;
  }
}

function injectFamilyStyle(family: string): void {
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = `
html {
  --font-sans: "${family}", ui-sans-serif, system-ui, sans-serif;
  --font-app: "${family}", ui-sans-serif, system-ui, sans-serif;
}
html,
html body,
html body *,
html body *::before,
html body *::after {
  font-family: "${family}", var(--font-sans) !important;
}
`;
}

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
    localStorage.removeItem(BUILTIN_KEY);
    localStorage.setItem(META_KEY, file.name);
  } catch {
    /* no-op */
  }
  await applyStoredCustomFont();
  return file.name;
}

/** Применить встроенный пресет: сбрасывает загруженный файл и запоминает выбор. */
export async function applyBuiltinFont(id: string): Promise<string | null> {
  const preset = BUILT_IN_FONTS.find((f) => f.id === id);
  if (!preset) return null;
  await deleteRecord();
  if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = null; }
  try {
    localStorage.setItem(BUILTIN_KEY, preset.id);
    localStorage.setItem(META_KEY, preset.label);
  } catch {
    /* no-op */
  }
  injectFamilyStyle(preset.family);
  return preset.label;
}

/** Применить сохранённый шрифт (загруженный приоритетнее встроенного). */
export async function applyStoredCustomFont(): Promise<string | null> {
  const rec = await readRecord();
  if (rec) {
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = URL.createObjectURL(rec.blob);
    injectStyle(currentUrl, rec.name);
    try {
      localStorage.removeItem(BUILTIN_KEY);
      localStorage.setItem(META_KEY, rec.name);
    } catch {
      /* no-op */
    }
    return rec.name;
  }
  const builtinId = getBuiltinFontId();
  if (builtinId) {
    const preset = BUILT_IN_FONTS.find((f) => f.id === builtinId);
    if (preset) {
      if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = null; }
      injectFamilyStyle(preset.family);
      try {
        localStorage.setItem(META_KEY, preset.label);
      } catch {
        /* no-op */
      }
      return preset.label;
    }
  }
  removeStyle();
  return null;
}

/** Сбросить пользовательский шрифт и вернуть стандартный. */
export async function clearCustomFont(): Promise<void> {
  await deleteRecord();
  try {
    localStorage.removeItem(META_KEY);
    localStorage.removeItem(BUILTIN_KEY);
  } catch {
    /* no-op */
  }
  removeStyle();
}

/** Инициализация при старте приложения. */
export async function initCustomFont(): Promise<void> {
  await applyStoredCustomFont();
}
