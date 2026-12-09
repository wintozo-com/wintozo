import { useCallback, useEffect, useState } from "react";
import { CORDY_CALLS } from "../lib/servers";

/** Порог кликов по сообщению собеседника, открывающий звонки. */
const CALL_UNLOCK_CLICKS = 5;
const CALL_UNLOCK_KEY = `${CORDY_CALLS}_unlocked`;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isUnlocked(): boolean {
  return storage()?.getItem(CALL_UNLOCK_KEY) === "1";
}

/**
 * Локальная разблокировка звонков: после пяти нажатий на любое сообщение
 * собеседника кнопки звонка появляются у пользователя на этом устройстве.
 */
export function useCallUnlock() {
  const [unlocked, setUnlocked] = useState(isUnlocked);

  useEffect(() => {
    const onStorage = () => setUnlocked(isUnlocked());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const notePeerMessageClick = useCallback(() => {
    if (isUnlocked()) return false;
    const store = storage();
    let count = 0;
    try {
      count = Number(store?.getItem(`${CALL_UNLOCK_KEY}:clicks`) ?? 0) || 0;
    } catch {
      /* no-op */
    }
    count += 1;
    if (count < CALL_UNLOCK_CLICKS) {
      try {
        store?.setItem(`${CALL_UNLOCK_KEY}:clicks`, String(count));
      } catch {
        /* no-op */
      }
      return false;
    }
    try {
      store?.setItem(CALL_UNLOCK_KEY, "1");
      store?.removeItem(`${CALL_UNLOCK_KEY}:clicks`);
    } catch {
      /* no-op */
    }
    setUnlocked(true);
    return true;
  }, []);

  return { callsUnlocked: unlocked, notePeerMessageClick };
}
