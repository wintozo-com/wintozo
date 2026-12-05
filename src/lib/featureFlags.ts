/**
 * Local feature flags (dev/admin toggles).
 * Stored in localStorage so they survive reloads but stay device-local.
 */
export type FeatureFlags = {
  /** Полностью открывает архивный мессенджер Cordy (экран /chats). */
  is_cordy_messenger_active: boolean;
  /** Включает тему Material You в интерфейсе. */
  is_material_you_active: boolean;
  /** Показывает админ-терминал даже не-админу. */
  is_admin_terminal_active: boolean;
};

const KEY = "winchat_feature_flags";
const EVENT = "winchat-feature-flags-change";

const DEFAULTS: FeatureFlags = {
  is_cordy_messenger_active: false,
  is_material_you_active: false,
  is_admin_terminal_active: false,
};

export function getFeatureFlags(): FeatureFlags {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<FeatureFlags>;
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

export function setFeatureFlag<K extends keyof FeatureFlags>(
  key: K,
  value: FeatureFlags[K]
): FeatureFlags {
  const next = { ...getFeatureFlags(), [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* no-op */
  }
  try {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  } catch {
    /* no-op */
  }
  return next;
}

export function setFeatureFlags(patch: Partial<FeatureFlags>): FeatureFlags {
  const next = { ...getFeatureFlags(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* no-op */
  }
  try {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  } catch {
    /* no-op */
  }
  return next;
}

export function subscribeFeatureFlags(fn: () => void): () => void {
  const handler = () => fn();
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

export function isFlagActive(key: keyof FeatureFlags): boolean {
  return !!getFeatureFlags()[key];
}
