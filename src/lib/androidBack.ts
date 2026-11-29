/* ============================================================
   Аппаратная кнопка «Назад» на Android без @capacitor/app.

   MainActivity посылает в WebView событие `cordy:androidback` и ждёт,
   пока какой-нибудь обработчик вызовет event.preventDefault(). Если
   никто не обработал событие — Android закрывает экран стандартно.
   ============================================================ */

export type AndroidBackHandler = () => boolean;

interface BackEntry {
  priority: number;
  handler: AndroidBackHandler;
}

const handlers = new Set<BackEntry>();
let installed = false;

/** Чем выше приоритет, тем раньше обработчик увидит нажатие. */
export function registerAndroidBack(priority: number, handler: AndroidBackHandler): () => void {
  const entry: BackEntry = { priority, handler };
  handlers.add(entry);
  return () => {
    handlers.delete(entry);
  };
}

function isTextField(element: Element | null): boolean {
  if (!element) return false;
  const el = element as HTMLElement;
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.isContentEditable === true
  );
}

/** Подключить мост. Возвращает функцию отключения. */
export function installAndroidBackBridge(): () => void {
  if (installed || typeof window === "undefined") return () => {};
  installed = true;

  const onBack = (event: Event) => {
    // Первое нажатие при открытой клавиатуре скрывает её, а не закрывает экран.
    const active = document.activeElement;
    if (isTextField(active)) {
      (active as HTMLElement | null)?.blur();
      event.preventDefault();
      return;
    }

    const ordered = [...handlers].sort((a, b) => b.priority - a.priority);
    for (const entry of ordered) {
      try {
        if (entry.handler()) {
          event.preventDefault();
          return;
        }
      } catch {
        /* сломанный обработчик не должен блокировать остальные */
      }
    }
  };

  window.addEventListener("cordy:androidback", onBack);
  return () => {
    window.removeEventListener("cordy:androidback", onBack);
    installed = false;
  };
}
