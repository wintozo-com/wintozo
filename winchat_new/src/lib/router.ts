import { useSyncExternalStore } from "react";

/**
 * Лёгкий History-роутер (как в оригинальном WinChat: navigate() + popstate),
 * не зависит от фреймворка — переносится в Vite без изменений.
 */
const EVT = "wc-route";

export function navigate(to: string, replace = false) {
  if (typeof window === "undefined") return;
  if (to === window.location.pathname + window.location.search) return;
  window.history[replace ? "replaceState" : "pushState"](null, "", to);
  window.dispatchEvent(new Event(EVT));
}

function subscribe(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener(EVT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(EVT, cb);
  };
}

export function usePath(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => "/",
  );
}

export function chatPath(id: string) {
  return `/chat/${id}`;
}
