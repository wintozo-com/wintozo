/* OOBE — флаги прохождения приветственных экранов (как в обычном WinChat). */

export const OOBE_INSTALL_KEY = "winchat_oobe_install_done";
export const OOBE_UPDATE_KEY = "winchat_oobe_update_done";

export function isOobeInstallDone(): boolean {
  try {
    return localStorage.getItem(OOBE_INSTALL_KEY) === "1";
  } catch {
    return false;
  }
}

export function isOobeUpdateDone(): boolean {
  try {
    return localStorage.getItem(OOBE_UPDATE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Отметить OOBE установки как завершённую (и подавить дубль обновления). */
export function markOobeInstallDone(): void {
  try {
    localStorage.setItem(OOBE_INSTALL_KEY, "1");
    localStorage.setItem(OOBE_UPDATE_KEY, "1");
  } catch {
    /* no-op */
  }
}

/** Отметить OOBE обновления как завершённую (и подавить дубль установки). */
export function markOobeUpdateDone(): void {
  try {
    localStorage.setItem(OOBE_UPDATE_KEY, "1");
    localStorage.setItem(OOBE_INSTALL_KEY, "1");
  } catch {
    /* no-op */
  }
}
