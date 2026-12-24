import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Bell,
  Camera,
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  Download,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Type,
  User,
  X,
} from "lucide-react";
import { isVerified, supabase, type Profile, type VerifyLevel } from "../lib/supabase";
import { filesUpload } from "../lib/blobStorage";
import { badgeCodes, BADGE_IMAGES, BADGE_LABELS } from "../lib/badges";
import { normalizeWinpass, validateBio, validateNickname, validatePassword } from "../lib/utils";
import Avatar from "./Avatar";
import Crown from "./Crown";
import Verified from "./Verified";
import { cn } from "../utils/cn";
import { ALL_THEMES, applyTheme, getThemeById, GLASS_THEME_ID, NEWYEAR_THEME_ID, saveThemeId, THEMES, WINPRO_THEMES, YOU_THEME_ID } from "../lib/themes";
import { Snowflake } from "./NewYearSnow";
import {
  CUSTOM_SEED_ID,
  YOU_APPEARANCES,
  YOU_SEEDS,
  YOU_SHAPES,
  applyYouPalette,
  applyYouShape,
  buildSeedFromColor,
  getCustomColor,
  getYouAppearance,
  getYouSeedId,
  getYouShape,
  resolveYouSeed,
  saveCustomColor,
  saveYouAppearance,
  saveYouSeedId,
  saveYouShape,
  type YouAppearance,
  type YouShape,
} from "../lib/materialYou";
import { navigate } from "../lib/router";
import { hasWinPro, winproDaysLeft, winproExpiresLabel } from "../lib/winpro";
import { ANIMATIONS, getAnimationId, saveAnimationId } from "../lib/animations";
import { BOOT_STYLES, getBootStyle, saveBootStyle, type BootStyle } from "../lib/bootAnimation";
import {
  applyBuiltinFont,
  BUILT_IN_FONTS,
  clearCustomFont,
  getBuiltinFontId,
  getCustomFontName,
  saveCustomFont,
} from "../lib/customFont";
import { APP_VERSION, DOWNLOAD_URL, isWinchat11ActiveRoute } from "../lib/checkVersion";
import {
  canInstallOta,
  installOta,
  onOtaStatus,
  reportDeviceStatus,
  searchOta,
  type OtaInfo,
} from "../lib/ota";
import { initPush, savePushSubscription, subscribeWebPush, unsubscribeWebPush, getPlatform } from "../lib/push";
import { getDeviceAccounts, loadDeviceAccounts, type DeviceAccount } from "../lib/accounts";
import "./settings-winchat10.css";
import "./settings-glass.css";

interface Props {
  me: Profile;
  onClose: () => void;
  onSaved: (p: Profile) => void;
  onLogout: () => void;
  /** Ивент «Память о Wintozo»: показать плашку выбора интерфейса. */
  onShowLegacy?: () => void;
  /** Режим WinChat You: показывать отдельное окно кастомизации «WinChat You». */
  youMode?: boolean;
  /** Полноэкранные Android-настройки: крупные элементы и нижняя навигация. */
  phoneMode?: boolean;
  /** Смена аккаунта на этом устройстве (переключение сессии). */
  onSwitchAccount?: (account: DeviceAccount) => boolean | void | Promise<boolean | void>;
}

type Tab = "profile" | "customization" | "security" | "winpro" | "update";

/** Получить уровень галочки для профиля (вынесено из компонента) */
const badgeLevel = (p?: Profile | null): Exclude<VerifyLevel, "user"> => {
  const lvl = p?.verify_status || "user";
  if (!["grey", "green", "full"].includes(lvl)) return "full";
  return lvl as Exclude<VerifyLevel, "user">;
};

/** Версия относится к ветке WinChat 11 Aurora? */
const isV11Version = (version: string | null | undefined): boolean => {
  if (!version) return false;
  const major = parseInt(version.trim().replace(/^v/i, "").split(".")[0] ?? "", 10);
  return major === 11;
};

export default function SettingsModal({
  me,
  onClose,
  onSaved,
  onLogout,
  onShowLegacy,
  initialTab = "profile",
  youMode = false,
  phoneMode = false,
  onSwitchAccount,
}: Props & { initialTab?: Tab }) {
  const [nickname, setNickname] = useState(me.nickname);
  const [bio, setBio] = useState(me.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [wpCopied, setWpCopied] = useState(false);
  const [wpRevealed, setWpRevealed] = useState(false);
  const [wpConfirm, setWpConfirm] = useState<0 | 1 | 2>(0);
  const [activeTab, setActiveTab] = useState<Tab>(initialTab);

  /* --- Смена пароля --- */
  const [newPw, setNewPw] = useState("");
  const [newPw2, setNewPw2] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwStatus, setPwStatus] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  /* --- WinPro --- */
  const winPro = hasWinPro(me);
  const [animId, setAnimId] = useState<string>(() => getAnimationId());
  const [celebrate, setCelebrate] = useState(false);

  /* --- Стартовая заставка --- */
  const [bootStyle, setBootStyle] = useState<BootStyle>(() => getBootStyle());

  /* --- Свой шрифт --- */
  const [customFontName, setCustomFontName] = useState<string | null>(() => getCustomFontName());
  const [builtinFontId, setBuiltinFontId] = useState<string | null>(() => getBuiltinFontId());
  const [fontBusy, setFontBusy] = useState(false);
  const [fontError, setFontError] = useState<string | null>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);

  const onPickFont = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/\.(ttf|otf)$/i.test(file.name)) {
      setFontError("Поддерживаются только файлы .ttf или .otf");
      return;
    }
    setFontError(null);
    setFontBusy(true);
    try {
      const name = await saveCustomFont(file);
      setCustomFontName(name);
      setBuiltinFontId(null);
    } catch {
      setFontError("Не удалось применить шрифт. Попробуйте другой файл.");
    } finally {
      setFontBusy(false);
    }
  };

  const onPickBuiltinFont = async (id: string) => {
    setFontBusy(true);
    setFontError(null);
    try {
      const label = await applyBuiltinFont(id);
      setCustomFontName(label);
      setBuiltinFontId(id);
    } catch {
      setFontError("Не удалось применить шрифт.");
    } finally {
      setFontBusy(false);
    }
  };

  const onResetFont = async () => {
    setFontBusy(true);
    try {
      await clearCustomFont();
      setCustomFontName(null);
      setBuiltinFontId(null);
      setFontError(null);
    } finally {
      setFontBusy(false);
    }
  };

  /* --- Обновления (OTA) --- */
  const [updateStatus, setUpdateStatus] = useState<"idle" | "checking" | "latest" | "available" | "error">("idle");
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [otaInfo, setOtaInfo] = useState<OtaInfo | null>(null);
  const [otaBusy, setOtaBusy] = useState(false);
  const [otaMessage, setOtaMessage] = useState<string | null>(null);

  /* --- Пуш-уведомления --- */
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [pushSupported, setPushSupported] = useState(false);

  /* --- Аккаунты на этом устройстве (Сменить аккаунт) --- */
  const [accounts, setAccounts] = useState<DeviceAccount[]>([]);
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);
  const [switchingAccountId, setSwitchingAccountId] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const platform = getPlatform();
      const supported = platform === "web" && typeof window !== "undefined" && "PushManager" in window && !!import.meta.env.VITE_PUBLIC_VAPID_KEY;
      setPushSupported(supported);
      if (supported && !cancelled) {
        try {
          const subscribed = await initPush();
          setPushSubscribed(!!subscribed.subscribed);
        } catch {
          /* no-op */
        }
      }
      return () => { cancelled = true; };
    })();
  }, []);

  /* --- Список аккаунтов, сохранённых на этом устройстве --- */
  useEffect(() => {
    let alive = true;
    // На ПК нативного файла нет (loadDeviceAccounts вернёт null) —
    // список берём из localStorage, не затирая его пустым массивом.
    void loadDeviceAccounts().then((list) => {
      if (!alive || !list) return;
      setAccounts(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  /* --- Палитра --- */
  const [currentId, setCurrentId] = useState<string>(
    () => localStorage.getItem("winchat_theme_id") || GLASS_THEME_ID
  );
  /* Синхронизация после активации темы из презентации (Новогодняя). */
  useEffect(() => {
    const sync = () => setCurrentId(localStorage.getItem("winchat_theme_id") || GLASS_THEME_ID);
    window.addEventListener("winchat-theme-change", sync);
    return () => window.removeEventListener("winchat-theme-change", sync);
  }, []);
  /* --- WinChat You --- */
  const [youSeed, setYouSeed] = useState<string>(() => getYouSeedId());
  const [youShape, setYouShape] = useState<YouShape>(() => getYouShape());
  const [youAppearance, setYouAppearance] = useState<YouAppearance>(() => getYouAppearance());
  const [customColor, setCustomColor] = useState<string>(() => getCustomColor());
  const customSeed = buildSeedFromColor(customColor);
  const customPreview = resolveYouSeed(customSeed, youAppearance);

  const activateYouSeed = (id: string) => {
    saveYouSeedId(id);
    setYouSeed(id);
    applyYouPalette(id);
    if (currentId !== YOU_THEME_ID) {
      saveThemeId(YOU_THEME_ID);
      applyTheme(getThemeById(YOU_THEME_ID) ?? THEMES[0]);
      setCurrentId(YOU_THEME_ID);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      /* Сначала закрываем подтверждение WinPass, чтобы случайно не выйти из настроек. */
      if (wpConfirm > 0) {
        setWpConfirm(0);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, wpConfirm]);

  /* Анимация получения WinPro — один раз на каждый срок подписки */
  useEffect(() => {
    if (!me.winpro_until || !hasWinPro(me)) return;
    const KEY = "winchat_winpro_seen";
    let seen = "";
    try {
      seen = localStorage.getItem(KEY) || "";
    } catch {
      return;
    }
    if (seen === me.winpro_until) return;
    setActiveTab("winpro");
    setCelebrate(true);
    try {
      localStorage.setItem(KEY, me.winpro_until);
    } catch {
      /* no-op */
    }
    const t = window.setTimeout(() => setCelebrate(false), 4200);
    return () => window.clearTimeout(t);
  }, [me]);


  async function uploadAvatar(file: File) {
    setError(null);
    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      const path = `${me.id}/avatar.${ext}`;
      const url = `${await filesUpload("avatars", path, file, file.type)}?t=${Date.now()}`;
      const { data: row, error: pErr } = await supabase
        .from("profiles")
        .update({ avatar_url: url })
        .eq("id", me.id)
        .select()
        .single();
      if (pErr) throw pErr;
      onSaved(row as Profile);
    } catch {
      setError("Не удалось загрузить фото. Проверьте размер файла.");
    } finally {
      setUploading(false);
    }
  }

  async function saveProfile() {
    const nErr = validateNickname(nickname);
    if (nErr) return setError(nErr);
    const bErr = validateBio(bio);
    if (bErr) return setError(bErr);
    setError(null);
    setSaving(true);
    const { data, error: pErr } = await supabase
      .from("profiles")
      .update({ nickname: nickname.trim(), bio: bio.trim() || null })
      .eq("id", me.id)
      .select()
      .single();
    setSaving(false);
    // Проверка на null
    if (pErr || !data) return setError("Не удалось сохранить профиль");
    onSaved(data as Profile);
    setSavedTick(true);
    setTimeout(() => setSavedTick(false), 1800);
  }

  async function changePassword() {
    const err = validatePassword(newPw);
    if (err) return setPwStatus({ type: "error", text: err });
    if (newPw !== newPw2) return setPwStatus({ type: "error", text: "Пароли не совпадают" });

    setPwStatus(null);
    setPwSaving(true);
    const { error: pwErr } = await supabase.auth.updateUser({ password: newPw });
    setPwSaving(false);
    if (pwErr) {
      return setPwStatus({
        type: "error",
        text: /session|jwt/i.test(pwErr.message)
          ? "Сессия истекла — войдите заново и повторите."
          : pwErr.message,
      });
    }
    setNewPw("");
    setNewPw2("");
    setPwStatus({ type: "ok", text: "Пароль обновлён — теперь входите с ним." });
  }

  /* --- Выбор аккаунта: открыть список / переключить --- */
  const openAccountPicker = () => {
    setAccounts(getDeviceAccounts());
    setSwitchError(null);
    setAccountPickerOpen(true);
    // Если на Android есть users.json — подтянем его и обновим список.
    void loadDeviceAccounts().then((list) => {
      if (list) setAccounts(list);
    });
  };

  const handleSwitchAccount = async (account: DeviceAccount) => {
    if (!onSwitchAccount) return;
    setSwitchError(null);
    setSwitchingAccountId(account.id);
    try {
      const result = await onSwitchAccount(account);
      if (result === false) {
        setSwitchError("Не удалось войти в этот аккаунт. Войдите в него вручную один раз.");
        return;
      }
      setAccountPickerOpen(false);
      onClose();
    } catch {
      setSwitchError("Не удалось переключить аккаунт. Проверьте интернет и попробуйте ещё раз.");
    } finally {
      setSwitchingAccountId(null);
    }
  };

  const tabs: { id: Tab; label: string; short: string; icon: typeof User }[] = [
    { id: "profile", label: "Профиль", short: "Профиль", icon: User },
    { id: "customization", label: "Кастомизация", short: "Темы", icon: Palette },
    { id: "security", label: "Безопасность", short: "Защита", icon: ShieldCheck },
    { id: "winpro", label: "WinPro", short: "WinPro", icon: Sparkles },
    { id: "update", label: "Обновление", short: "Версия", icon: Download },
  ];

  /* --- Проверка OTA-обновлений из настроек --- */
  const checkUpdates = async () => {
    setUpdateStatus("checking");
    setLatestVersion(null);
    setOtaInfo(null);
    setOtaMessage(null);
    try {
      /* Служебный маршрут /winchat_11_active/: имитируем доступное
         обновление WinChat 11 Aurora, не трогая серверную OTA. */
      if (isWinchat11ActiveRoute()) {
        await new Promise((resolve) => window.setTimeout(resolve, 760));
        setOtaInfo({ url: DOWNLOAD_URL, version: "11.0.0", target: "*" });
        setLatestVersion("11.0.0");
        setUpdateStatus("available");
        return;
      }
      // Отправляем устройство на сервер, чтобы OTA была привязана к аккаунту.
      const device = await reportDeviceStatus(true);
      const ota = await searchOta(device.deviceId);
      if (ota) {
        setOtaInfo(ota);
        setLatestVersion(ota.version);
        setUpdateStatus("available");
      } else {
        setUpdateStatus("latest");
      }
    } catch {
      setUpdateStatus("error");
    }
  };

  /* --- Установка OTA --- */
  const installUpdate = async () => {
    if (!otaInfo) return;
    setOtaBusy(true);
    setOtaMessage(null);
    try {
      const res = await installOta(otaInfo.url);
      if (!res.started) {
        setOtaMessage("Открыли ссылку на APK — скачайте и установите вручную.");
      }
    } catch {
      setOtaMessage("Не удалось запустить установку.");
    } finally {
      setOtaBusy(false);
    }
  };

  /* Прогресс нативного установщика OTA. */
  useEffect(() => {
    let off: (() => void) | null = null;
    void onOtaStatus((e) => {
      if (e.state === "downloading") setOtaMessage("Скачиваем обновление…");
      else if (e.state === "permission") setOtaMessage("Разрешите установку из этого источника");
      else if (e.state === "installing") setOtaMessage("Открываем установщик…");
      else setOtaMessage(e.message || "Не удалось установить обновление");
    }).then((f) => {
      off = f;
    });
    return () => off?.();
  }, []);


  /* --- Пуш-уведомления: обработчики --- */
  const togglePush = async () => {
    if (!pushSupported) {
      setPushError("Пуш-уведомления недоступны в этом браузере или не задан VITE_PUBLIC_VAPID_KEY");
      return;
    }
    setPushLoading(true);
    setPushError(null);
    try {
      if (pushSubscribed) {
        await unsubscribeWebPush();
        setPushSubscribed(false);
      } else {
        const sub = await subscribeWebPush();
        await savePushSubscription(sub.endpoint, sub.p256dh, sub.auth, navigator.userAgent);
        setPushSubscribed(true);
      }
    } catch (err: any) {
      setPushError(err?.message || "Не удалось изменить подписку на пуш-уведомления");
    } finally {
      setPushLoading(false);
    }
  };

  /* Настройки в стиле You — только если реально открыт You-темы/маршрут.
     На Glass-маршруте themedMode тоже равен true, поэтому одного youMode мало. */
  const onYouRoute =
    typeof window !== "undefined" && window.location.pathname.startsWith("/themes/you");
  const you = currentId === YOU_THEME_ID || (youMode && onYouRoute);
  const phone = phoneMode;
  const myBadges = badgeCodes(me);
  const activeMeta = tabs.find((t) => t.id === activeTab) ?? tabs[0];
  /* Доступное обновление ветки 11 (реальное или по маршруту /winchat_11_active/). */
  const v11Available =
    updateStatus === "available" &&
    !!otaInfo &&
    isV11Version(latestVersion ?? otaInfo.version);

  const openTab = (t: Tab) => {
    setActiveTab(t);
    if (t !== "security") {
      setWpRevealed(false);
      setWpConfirm(0);
    }
    scrollRef.current?.scrollTo({ top: 0 });
  };

  return (
    <div className={cn("wc-set-root", you && "is-you")}>
      <button
        aria-label="Закрыть"
        onClick={onClose}
        className="wc-set-scrim"
      />

      <div className={cn("wc-set-panel", phone && "is-phone")}>
        <span className="wc-set-glow" aria-hidden="true" />

        {/* Шапка */}
        <header className="wc-set-head">
          <div className="wc-set-headbrand">
            <span className="wc-set-logo">
              <img src="/logo.jpg" alt="WinChat" />
            </span>
            <div>
              <p className="wc-set-eyebrow">Настройки</p>
              <h3 className="wc-set-title">{activeMeta.label}</h3>
            </div>
          </div>
          <div className="wc-set-headactions">
            <span className="wc-set-version">v{APP_VERSION}</span>
            <button onClick={onClose} className="wc-set-close" aria-label="Закрыть настройки">
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="wc-set-layout">
          {/* Рельс разделов (десктоп и планшет) */}
          <nav className="wc-set-rail" aria-label="Разделы настроек">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openTab(t.id)}
                  className={cn("wc-set-tab", active && "is-active")}
                  aria-current={active ? "page" : undefined}
                >
                  <span className="wc-set-tabicon">
                    <Icon className="h-[17px] w-[17px]" strokeWidth={2.1} />
                  </span>
                  <span className="wc-set-tablabel">{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Содержимое */}
          <div ref={scrollRef} className="wc-set-scroll">
            {/* ===== Профиль ===== */}
            {activeTab === "profile" && (
              <div className="wc-set-section">
                <div className="wc-set-profile">
                  <div className="wc-set-avatarbox">
                    <Avatar profile={me} size="xl" />
                    <button
                      onClick={() => fileRef.current?.click()}
                      disabled={uploading}
                      className="wc-set-avatarbtn"
                      aria-label="Сменить фото"
                    >
                      {uploading ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <Camera className="h-6 w-6" />
                      )}
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadAvatar(f);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  <div className="wc-set-profilemain">
                    <h4 className="wc-set-profilename">{me.nickname}</h4>
                    <p className="wc-set-handle">
                      @{me.username}
                      {isVerified(me) && <Verified size="sm" level={badgeLevel(me)} />}
                      {myBadges.map((code) => (
                        <img
                          key={code}
                          src={BADGE_IMAGES[code]}
                          alt={BADGE_LABELS[code]}
                          title={BADGE_LABELS[code]}
                        />
                      ))}
                    </p>
                    {isVerified(me) && (
                      <span className="wc-set-verified">
                        <Verified size="xs" className="h-3 w-3" level={badgeLevel(me)} />
                        Подтверждённый аккаунт
                      </span>
                    )}
                  </div>
                </div>

                <div className="wc-set-card">
                  <div className="wc-set-cardhead">
                    <span className="wc-set-cardicon">
                      <User className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                    <div>
                      <p className="wc-set-cardtitle">Данные профиля</p>
                      <p className="wc-set-cardsub">Так вас видят собеседники в WinChat</p>
                    </div>
                  </div>

                  <label className="wc-set-field">
                    <span className="wc-set-label">Никнейм</span>
                    <input
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && saveProfile()}
                      className="wc-set-input"
                      placeholder="Ваш никнейм"
                    />
                  </label>

                  <label className="wc-set-field">
                    <span className="wc-set-label">О себе</span>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value.slice(0, 160))}
                      rows={3}
                      placeholder="Пара слов о вас — это описание увидят собеседники"
                      className="wc-set-textarea"
                    />
                    <span className="wc-set-counter">{bio.length}/160</span>
                  </label>

                  <button
                    onClick={saveProfile}
                    disabled={saving}
                    className={cn("wc-set-primary", savedTick && "is-saved")}
                    style={{ marginTop: 14 }}
                  >
                    {saving ? (
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        {savedTick ? "Сохранено" : "Сохранить профиль"}
                      </>
                    )}
                  </button>

                  {error && (
                    <div className="wc-set-error">
                      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="wc-set-idrow">
                    <span>ID</span>
                    <span>{me.id}</span>
                  </div>
                </div>
              </div>
            )}

            {/* ===== Кастомизация ===== */}
            {activeTab === "customization" && (
              <div className="wc-set-section">

                <div className="wc-set-card">
                  <div className="wc-set-cardhead">
                    <span className="wc-set-cardicon">
                      <Type className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                    <div>
                      <p className="wc-set-cardtitle">Шрифт</p>
                      <p className="wc-set-cardsub">Стандартные шрифты ниже или загрузите свой .ttf — применится ко всему WinChat</p>
                    </div>
                  </div>

                  <div className="wc-set-fontrow">
                    <span className="wc-set-fontname">
                      {customFontName || "Стандартный шрифт WinChat"}
                    </span>
                  </div>

                  <div className="wc-set-fontpresets" role="radiogroup" aria-label="Стандартные шрифты">
                    {BUILT_IN_FONTS.map((f) => {
                      const active = builtinFontId === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-preset={f.id}
                          className={cn("wc-set-fontpreset", active && "is-on")}
                          onClick={() => onPickBuiltinFont(f.id)}
                          disabled={fontBusy}
                        >
                          <span className="wc-set-fontpreset-aa">Aa</span>
                          <span className="wc-set-fontpreset-meta">
                            <span className="wc-set-fontpreset-name">{f.label}</span>
                            <span className="wc-set-fontpreset-sample">С Новым годом · WinChat 2027 · 1234567890</span>
                          </span>
                          {active && <Check className="wc-set-fontpreset-check" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="wc-set-fontactions">
                    <button
                      type="button"
                      className="wc-set-primary"
                      onClick={() => fontInputRef.current?.click()}
                      disabled={fontBusy}
                    >
                      {fontBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Type className="h-4 w-4" />
                          Добавить свой шрифт
                        </>
                      )}
                    </button>
                    {customFontName && (
                      <button
                        type="button"
                        className="wc-set-fontreset"
                        onClick={onResetFont}
                        disabled={fontBusy}
                      >
                        Отменить
                      </button>
                    )}
                  </div>

                  <input
                    ref={fontInputRef}
                    type="file"
                    accept=".ttf,.otf,font/ttf,font/otf"
                    hidden
                    onChange={onPickFont}
                  />

                  {fontError && (
                    <div className="wc-set-error">
                      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{fontError}</span>
                    </div>
                  )}
                </div>
                <div className="wc-set-card">
                  <div className="wc-set-cardhead">
                    <span className="wc-set-cardicon">
                      <Rocket className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                    <div>
                      <p className="wc-set-cardtitle">Анимация запуска</p>
                      <p className="wc-set-cardsub">Появится при следующем открытии приложения</p>
                    </div>
                  </div>

                  <div className="wc-set-tilegrid">
                    {BOOT_STYLES.map((b, i) => {
                      const on = bootStyle === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            saveBootStyle(b.id);
                            setBootStyle(b.id);
                          }}
                          className={cn("wc-set-tile", on && "is-on")}
                        >
                          <span className="wc-set-tilenum">{i + 1}</span>
                          <span className="wc-set-tiletext">
                            <b>{b.name}</b>
                            <small>{b.description}</small>
                          </span>
                          {on && <Check className="wc-set-tilecheck" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="wc-set-card">
                  <div className="wc-set-cardhead">
                    <span className="wc-set-cardicon">
                      <Palette className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                    <div>
                      <p className="wc-set-cardtitle">Палитра чатов</p>
                      <p className="wc-set-cardsub">Фон, пузыри и акцент интерфейса</p>
                    </div>
                  </div>

                  <p className="wc-set-subtitle">Базовые</p>
                  <div className="wc-set-palettes">
                    {ALL_THEMES.map((t) => {
                      const active = currentId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            /* Новогодняя: сначала презентация «WinChat 2027»,
                               тема применяется только по кнопке «Активировать тему». */
                            if (t.id === NEWYEAR_THEME_ID) {
                              onClose();
                              window.dispatchEvent(new Event("winchat:newyear-intro"));
                              return;
                            }
                            saveThemeId(t.id);
                            applyTheme(t);
                            setCurrentId(t.id);
                            if (t.id === GLASS_THEME_ID) {
                              onClose();
                              navigate("/themes/glass/chat");
                            } else if (youMode) {
                              navigate("/chats");
                            }
                          }}
                          className={cn("wc-set-theme", active && "is-on")}
                          style={{ background: t.chatBg }}
                        >
                          <span className="wc-set-themecheck">
                            <Check className="h-3 w-3" />
                          </span>
                          <span className="wc-set-thememock">
                            <i className="is-own" style={{ background: t.ownerMsg }} />
                            <i
                              className="is-other"
                              style={{
                                background: t.otherMsg,
                                boxShadow: `inset 0 0 0 1px ${t.otherMsgBorder}`,
                              }}
                            />
                            <i className="is-own is-short" style={{ background: t.ownerMsg }} />
                          </span>
                          <span
                            className="wc-set-themebar"
                            style={{
                              background: `linear-gradient(90deg, ${t.gradientFrom}, ${t.gradientTo})`,
                            }}
                          />
                          {t.id === NEWYEAR_THEME_ID && (
                            <span className="absolute top-1.5 right-2 text-sky-500" aria-hidden>
                              <Snowflake variant={0} size={18} />
                            </span>
                          )}
                          <span
                            className="wc-set-themename"
                            style={{ color: t.id === "sunset" ? "#431407" : "#101214" }}
                          >
                            {t.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="wc-set-subtitle">
                    WinPro
                    <Crown size="xs" />
                    {!winPro && <span className="is-lock">нужна подписка</span>}
                  </p>
                  <div className="wc-set-palettes">
                    {WINPRO_THEMES.map((t) => {
                      const active = currentId === t.id;
                      const isYou = t.id === YOU_THEME_ID;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            if (!winPro) {
                              openTab("winpro");
                              return;
                            }
                            saveThemeId(t.id);
                            applyTheme(t);
                            setCurrentId(t.id);
                            if (isYou) {
                              onClose();
                              navigate("/themes/you/chat");
                            } else if (youMode) {
                              navigate("/chats");
                            }
                          }}
                          className={cn(
                            "wc-set-theme",
                            active && "is-on",
                            !winPro && "is-locked"
                          )}
                          style={{ background: t.chatBg }}
                        >
                          {!winPro && (
                            <span className="wc-set-themelock">
                              <Lock className="h-4 w-4" />
                            </span>
                          )}
                          <span className="wc-set-themecheck">
                            <Check className="h-3 w-3" />
                          </span>
                          <span className="wc-set-thememock">
                            <i className="is-own" style={{ background: t.ownerMsg }} />
                            <i
                              className="is-other"
                              style={{
                                background: t.otherMsg,
                                boxShadow: `inset 0 0 0 1px ${t.otherMsgBorder}`,
                              }}
                            />
                            <i className="is-own is-short" style={{ background: t.ownerMsg }} />
                          </span>
                          <span
                            className="wc-set-themebar"
                            style={{
                              background: `linear-gradient(90deg, ${t.gradientFrom}, ${t.gradientTo})`,
                            }}
                          />
                          <span className="wc-set-themename" style={{ color: "#fff" }}>
                            {t.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* ===== Material You — WinChat You ===== */}
                  {currentId === YOU_THEME_ID && (
                    <div className="wc-set-youpanel" style={{ borderRadius: "var(--you-r-lg)" }}>
                      <p className="text-[14px] font-extrabold tracking-tight text-[var(--you-on-surface)]">
                        Палитра You
                      </p>

                      <div className="wc-set-youseeds">
                        {YOU_SEEDS.map((s, idx) => {
                          const on = youSeed === s.id;
                          const p = resolveYouSeed(s, youAppearance);
                          const layouts = [
                            <>
                              <span className="absolute -top-3 -right-2 h-14 w-14 rounded-full opacity-90" style={{ background: p.primary }} />
                              <span className="absolute bottom-8 left-2 h-5 w-10 rounded-full" style={{ background: p.secondary }} />
                              <span className="absolute right-2 bottom-8 h-5 w-5 rounded-full" style={{ background: p.tertiary }} />
                            </>,
                            <>
                              <span className="absolute inset-x-2 top-2 h-5 rounded-full" style={{ background: p.primary }} />
                              <span className="absolute bottom-8 left-2 h-6 w-6 rounded-[10px]" style={{ background: p.secondary }} />
                              <span className="absolute right-2 bottom-8 h-6 w-10 rounded-full" style={{ background: p.tertiary }} />
                            </>,
                            <>
                              <span className="absolute top-2 left-2 h-4 w-12 rounded-full" style={{ background: p.primary }} />
                              <span className="absolute top-7 left-2 h-4 w-8 rounded-full" style={{ background: p.secondary }} />
                              <span className="absolute right-2 bottom-8 h-8 w-8 rounded-full" style={{ background: p.tertiary, opacity: 0.9 }} />
                            </>,
                            <>
                              <span className="absolute top-4 -left-2 h-10 w-16 -rotate-12 rounded-full" style={{ background: p.primary }} />
                              <span className="absolute right-3 bottom-8 h-5 w-5 rounded-full" style={{ background: p.secondary }} />
                              <span className="absolute top-2 right-2 h-4 w-8 rounded-full" style={{ background: p.tertiary }} />
                            </>,
                          ];
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => activateYouSeed(s.id)}
                              aria-label={s.name}
                              className={cn("wc-set-youseed", on && "is-on")}
                              style={{
                                background: `linear-gradient(160deg, ${p.surfaceLow} 0%, ${p.surface} 55%, ${p.surfaceHigh} 100%)`,
                                borderRadius: "var(--you-r)",
                                boxShadow: on
                                  ? "0 12px 26px -14px color-mix(in srgb, var(--you-primary) 70%, transparent)"
                                  : "0 6px 16px -12px rgba(0,0,0,0.25)",
                              }}
                            >
                              <span className="pointer-events-none absolute inset-0">{layouts[idx % layouts.length]}</span>
                              <span className="pointer-events-none absolute right-2 bottom-7 left-2 flex flex-col gap-1">
                                <span className="ml-auto h-2 w-10 rounded-full" style={{ background: p.primary }} />
                                <span
                                  className="h-2 w-8 rounded-full"
                                  style={{
                                    background: p.surfaceHighest,
                                    boxShadow: `inset 0 0 0 1px ${p.outlineVariant}`,
                                  }}
                                />
                              </span>
                              <span className="relative">
                                <span className="block text-[12px] font-extrabold" style={{ color: p.onSurface }}>
                                  {s.name}
                                </span>
                                {on && (
                                  <span
                                    className="mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold"
                                    style={{ background: p.primaryContainer, color: p.onPrimaryContainer }}
                                  >
                                    выбрано
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })}

                        {/* Свой цвет: полный M3-движок из одного оттенка */}
                        <label
                          className={cn(
                            "wc-set-youseed wc-set-youseed-custom",
                            youSeed === CUSTOM_SEED_ID && "is-on"
                          )}
                          style={{
                            background: `linear-gradient(160deg, ${customPreview.surfaceLow} 0%, ${customPreview.surface} 55%, ${customPreview.surfaceHigh} 100%)`,
                            borderRadius: "var(--you-r)",
                          }}
                        >
                          <input
                            type="color"
                            value={customColor}
                            onChange={(e) => {
                              const hex = e.target.value;
                              setCustomColor(hex);
                              saveCustomColor(hex);
                              activateYouSeed(CUSTOM_SEED_ID);
                            }}
                            className="wc-set-youseed-picker"
                            aria-label="Свой цвет"
                          />
                          <span className="pointer-events-none absolute -top-4 -right-3 h-16 w-16 rounded-full opacity-90" style={{ background: customPreview.primary }} />
                          <span className="pointer-events-none absolute top-4 -left-3 h-9 w-14 -rotate-12 rounded-full" style={{ background: customPreview.secondary }} />
                          <span className="pointer-events-none absolute right-3 bottom-9 h-5 w-5 rounded-full" style={{ background: customPreview.tertiary }} />
                          <span className="relative flex flex-col gap-0.5">
                            <span className="flex items-center gap-1 text-[12px] font-extrabold" style={{ color: customPreview.onSurface }}>
                              <Palette className="h-3.5 w-3.5" style={{ color: customPreview.primary }} />
                              Свой цвет
                            </span>
                            <span className="font-mono text-[9px] font-bold uppercase" style={{ color: customPreview.onSurfaceVariant }}>
                              {customColor} · нажмите
                            </span>
                          </span>
                        </label>
                      </div>

                      <p className="mt-4 mb-2 text-[11px] font-bold text-[var(--you-on-surface-variant)]">Оформление</p>
                      <div className="wc-set-seg wc-set-youappearance" role="group" aria-label="Светлая или тёмная схема">
                        {YOU_APPEARANCES.map((a) => {
                          const on = youAppearance === a.id;
                          const Icon =
                            a.id === "light" ? Sun : a.id === "dark" ? Moon : a.id === "system" ? Monitor : Palette;
                          return (
                            <button
                              key={a.id}
                              type="button"
                              title={a.hint}
                              aria-pressed={on}
                              onClick={() => {
                                saveYouAppearance(a.id);
                                setYouAppearance(a.id);
                                applyYouPalette(youSeed);
                              }}
                              className={cn("wc-set-segbtn", on && "is-active")}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              {a.name}
                            </button>
                          );
                        })}
                      </div>

                      <p className="mt-4 mb-2 text-[11px] font-bold text-[var(--you-on-surface-variant)]">Форма</p>
                      <div className="grid grid-cols-4 gap-2">
                        {YOU_SHAPES.map((sh) => {
                          const on = youShape === sh.id;
                          return (
                            <button
                              key={sh.id}
                              type="button"
                              onClick={() => {
                                saveYouShape(sh.id);
                                setYouShape(sh.id);
                                applyYouShape(sh.id);
                              }}
                              className={cn(
                                "flex flex-col items-center gap-2 p-2.5 transition active:scale-95",
                                on
                                  ? "bg-[var(--you-surface-highest)] ring-2 ring-[var(--you-on-surface)]"
                                  : "bg-[var(--you-surface-low)]/70 ring-1 ring-black/5"
                              )}
                              style={{ borderRadius: "var(--you-r-sm)" }}
                            >
                              <span
                                className="h-8 w-full"
                                style={{
                                  borderRadius: sh.r,
                                  background: on
                                    ? "linear-gradient(135deg, var(--you-primary), var(--you-primary-strong))"
                                    : "var(--you-surface-highest)",
                                  boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--you-outline-variant) 60%, transparent)",
                                }}
                              />
                              <span className="text-[10px] font-bold text-[var(--you-on-surface)]">{sh.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* ===== WinPro ===== */}
            {activeTab === "winpro" && (
              <div className="wc-set-section wc-pro">
                <div className={cn("wc-pro-hero", winPro ? "is-active" : "is-locked")}>
                  <span className="wc-pro-aurora" aria-hidden />
                  <span className="wc-pro-shine" aria-hidden />
                  <span className="wc-pro-ring is-one" aria-hidden />
                  <span className="wc-pro-ring is-two" aria-hidden />

                  <div className="wc-pro-top">
                    <span className="wc-pro-eyebrow">
                      <Crown size="xs" />
                      WinPro
                    </span>
                    <span className={cn("wc-pro-status", winPro ? "is-on" : "is-off")}>
                      <span className="wc-pro-dot" aria-hidden />
                      {winPro ? "Активен" : "Закрытый клуб"}
                    </span>
                  </div>

                  <div className="wc-pro-lockup">
                    <span className="wc-pro-crown">
                      <Crown size="lg" className="h-9 w-9" />
                    </span>
                    <div className="wc-pro-titles">
                      <h4 className="wc-pro-title">{winPro ? "WinPro активен" : "WinPro"}</h4>
                      <p className="wc-pro-sub">
                        {winPro
                          ? `Осталось ${winproDaysLeft(me)} дн. — до ${winproExpiresLabel(me)}`
                          : "Премиум-подписка WinChat: корона, серая галочка, палитры и секретные анимации."}
                      </p>
                    </div>
                  </div>

                  <div className="wc-pro-stats">
                    <div>
                      <b>{winPro ? winproDaysLeft(me) : "—"}</b>
                      <span>дней</span>
                    </div>
                    <div>
                      <b>{ANIMATIONS.filter((a) => a.id !== "off").length}</b>
                      <span>анимаций</span>
                    </div>
                    <div>
                      <b>3</b>
                      <span>палитры</span>
                    </div>
                  </div>

                  <ul className="wc-pro-perks">
                    {(winPro
                      ? [
                          "Золотая корона в профиле и чатах",
                          "Серая галочка верификации",
                          "Премиум-палитры: Золотая ночь, Неоновая аура, Королевский фиолет",
                          "Секретные анимации интерфейса",
                        ]
                      : [
                          "Золотая SVG-корона рядом с ником",
                          "Базовая серая галочка верификации",
                          "Три премиум-палитры чатов",
                          "Секретные анимации интерфейса",
                        ]
                    ).map((f) => (
                      <li key={f}>
                        {winPro ? <Check /> : <Lock />}
                        {f}
                      </li>
                    ))}
                  </ul>

                  {!winPro && (
                    <p className="wc-pro-note">WinPro выдаёт администрация — обратитесь к ней</p>
                  )}
                </div>

                <div className="wc-set-card wc-pro-animcard">
                  <div className="wc-set-cardhead">
                    <span className="wc-set-cardicon">
                      <Sparkles className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                    <div>
                      <p className="wc-set-cardtitle">Новые анимации фона</p>
                      <p className="wc-set-cardsub">
                        {winPro
                          ? "Выберите настроение — оно живёт за интерфейсом"
                          : "Откроются вместе с WinPro"}
                      </p>
                    </div>
                  </div>

                  <div className={cn("wc-pro-grid", !winPro && "is-locked")}>
                    {ANIMATIONS.map((a) => {
                      const on = animId === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          disabled={!winPro}
                          aria-pressed={on}
                          onClick={() => {
                            saveAnimationId(a.id);
                            setAnimId(a.id);
                            window.dispatchEvent(new Event("winchat-animation-change"));
                          }}
                          className={cn("wc-pro-tile", on && "is-on")}
                        >
                          <span className={cn("wc-pro-demo", `is-${a.id}`)} aria-hidden>
                            {on && (
                              <span className="wc-pro-check">
                                <Check className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </span>
                          <span className="wc-pro-tiletext">
                            <b>{a.name}</b>
                            <small>{a.description}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {!winPro && (
                    <p className="wc-pro-lock">
                      <Lock className="h-3.5 w-3.5" />
                      Анимации включаются с подпиской WinPro
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ===== Обновление ===== */}
            {activeTab === "update" && (
              <div className="wc-set-section">
                <div className={cn("wc-update-hero", v11Available && "is-v11")}>
                  <span className="wc-update-orb is-one" aria-hidden />
                  <span className="wc-update-orb is-two" aria-hidden />
                  <span className="wc-update-glow" aria-hidden />

                  <div className="wc-update-standard" aria-hidden={v11Available || undefined}>
                    <div className="wc-update-head">
                      <span className="wc-update-eyebrow">
                        <span className="wc-update-dot" aria-hidden />
                        Обновление
                      </span>
                      <span className="wc-update-chip">v{APP_VERSION}</span>
                    </div>

                    <div className="wc-update-lockup">
                      <span className="wc-update-ten" aria-hidden>10</span>
                      <span className="wc-update-brand">WinChat</span>
                    </div>

                    <button
                      type="button"
                      onClick={checkUpdates}
                      disabled={updateStatus === "checking"}
                      className="wc-update-btn"
                    >
                      {updateStatus === "checking" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      {updateStatus === "checking" ? "Проверяем обновления…" : "Проверить обновления"}
                    </button>

                    {updateStatus === "latest" && (
                      <p className="wc-update-status is-ok">
                        <Check className="h-3.5 w-3.5" />
                        OTA-обновлений нет — у вас последняя версия
                      </p>
                    )}

                    {updateStatus === "available" && otaInfo && !v11Available && (
                      <div className="wc-update-available">
                        <p>
                          Доступно OTA-обновление
                          {latestVersion ? (
                            <>
                              {" "}
                              — версия <b>{latestVersion}</b>
                            </>
                          ) : null}
                        </p>
                        <button
                          type="button"
                          onClick={installUpdate}
                          disabled={otaBusy}
                          className="wc-update-install"
                        >
                          {otaBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                          {otaBusy ? "Готовим установку…" : "Установить обновление"}
                        </button>
                        {!canInstallOta() && (
                          <p className="wc-update-hint">Откроется ссылка на APK для Android.</p>
                        )}
                        {otaMessage && (
                          <p className="wc-update-status">
                            {otaMessage}
                          </p>
                        )}
                      </div>
                    )}

                    {updateStatus === "error" && (
                      <p className="wc-update-status is-error">
                        <CircleAlert className="h-3.5 w-3.5" />
                        Не удалось проверить OTA. Проверьте интернет.
                      </p>
                    )}

                    {updateStatus === "idle" && (
                      <p className="wc-update-hint">
                        Проверим OTA на сервере — обновление прилетит прямо на устройство.
                      </p>
                    )}
                  </div>

                  {v11Available && (
                    <div className="wc-update-aurora" role="status" aria-live="polite">
                      <div className="wc-update-aurora-bg" aria-hidden>
                        <span className="wc-update-aurora-orb is-a" />
                        <span className="wc-update-aurora-orb is-b" />
                        <span className="wc-update-aurora-orb is-c" />
                        <span className="wc-update-aurora-orb is-d" />
                        <span className="wc-update-aurora-sweep" />
                        <span className="wc-update-aurora-grid" />
                        <span className="wc-update-aurora-vignette" />
                        <span className="wc-update-aurora-rings">
                          <i />
                          <i />
                          <i />
                        </span>
                      </div>

                      <div className="wc-update-aurora-inner">
                        <div className="wc-update-aurora-top">
                          <span className="wc-update-aurora-brand">
                            <svg className="wc-update-aurora-logo" viewBox="0 0 64 64" aria-hidden>
                              <defs>
                                <linearGradient id="wc11-logo-a" x1="8" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
                                  <stop offset="0" stopColor="#b08cff" />
                                  <stop offset=".55" stopColor="#8a9bff" />
                                  <stop offset="1" stopColor="#6ac4ff" />
                                </linearGradient>
                              </defs>
                              <path
                                d="M32 5C16.8 5 5 15.9 5 29.4c0 6.5 2.7 12.3 7.2 16.5L9.6 57.4l12-5c3.2 1 6.7 1.5 10.4 1.5 15.2 0 27-10.9 27-24.5S47.2 5 32 5Z"
                                fill="url(#wc11-logo-a)"
                              />
                              <path
                                d="M17.5 23.5 23.8 38 32 26l8.2 12 6.3-14.5"
                                fill="none"
                                stroke="#fff"
                                strokeWidth="4.6"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                            WinChat
                          </span>
                          <span className="wc-update-aurora-pill">
                            <Sparkles className="h-3.5 w-3.5" />
                            WinChat {latestVersion ?? otaInfo?.version ?? "11.0.0"} · Aurora
                          </span>
                        </div>

                        <div className="wc-update-aurora-lockup">
                          <span className="wc-update-eleven" aria-hidden>11</span>
                          <p className="wc-update-aurora-title">
                            Доступно обновление
                            <span className="wc-update-aurora-titlegrad">WinChat 11 Aurora</span>
                          </p>
                          <p className="wc-update-aurora-desc">
                            WinChat 11 Aurora — новая кодовая база, новый интерфейс, сервера и функции
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={installUpdate}
                          disabled={otaBusy}
                          className="wc-update-aurora-btn"
                        >
                          {otaBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                          {otaBusy ? "Готовим установку…" : "Установить WinChat 11 Aurora"}
                        </button>
                        {!canInstallOta() && (
                          <p className="wc-update-aurora-hint">
                            Откроется ссылка на APK для Android.
                          </p>
                        )}
                        {otaMessage && (
                          <p className="wc-update-aurora-status">{otaMessage}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ===== Безопасность ===== */}
            {activeTab === "security" && (
              <div className="wc-set-section">
                <div className="wc-set-card">
                  <div className="wc-set-cardhead">
                    <span className="wc-set-cardicon">
                      <KeyRound className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                    <div>
                      <p className="wc-set-cardtitle">Пароль для входа</p>
                      <p className="wc-set-cardsub">Английские буквы и цифры, минимум 6 символов</p>
                    </div>
                  </div>

                  <div className="wc-set-field">
                    <input
                      type="password"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Новый пароль"
                      className="wc-set-input"
                    />
                  </div>
                  <div className="wc-set-field">
                    <input
                      type="password"
                      value={newPw2}
                      onChange={(e) => setNewPw2(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Повторите пароль"
                      className="wc-set-input"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={changePassword}
                    disabled={pwSaving || !newPw || !newPw2}
                    className="wc-set-primary"
                    style={{ marginTop: 12 }}
                  >
                    {pwSaving ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Lock className="h-4 w-4" />}
                    Обновить пароль
                  </button>

                  {pwStatus && (
                    <p
                      className={cn(
                        "mt-2 flex items-start gap-1.5 text-[11.5px] leading-relaxed font-semibold",
                        pwStatus.type === "ok" ? "text-emerald-600" : "text-red-600"
                      )}
                    >
                      {pwStatus.type === "ok" ? (
                        <Check className="mt-px h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{pwStatus.text}</span>
                    </p>
                  )}
                  <p className="wc-set-note">
                    После входа по WinPass старый пароль сбрасывается — задайте новый здесь.
                  </p>
                </div>

                <div className="wc-set-card">
                  <div className="wc-set-cardhead">
                    <span className="wc-set-cardicon">
                      <ShieldCheck className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                    <div>
                      <p className="wc-set-cardtitle">WinPass</p>
                      <p className="wc-set-cardsub">Код восстановления доступа</p>
                    </div>
                  </div>

                  <div className={cn("wc-set-passbox", wpRevealed && "is-revealed")}>
                    <code>
                      {wpRevealed
                        ? normalizeWinpass(me.winpass || "") || me.winpass || "—"
                        : "•••••-••••••••••••"}
                    </code>
                    <div className="wc-set-passactions">
                      {wpRevealed && (
                        <button
                          type="button"
                          onClick={() => {
                            const code = normalizeWinpass(me.winpass || "");
                            if (code) navigator.clipboard?.writeText(code).catch(() => undefined);
                            setWpCopied(true);
                            setTimeout(() => setWpCopied(false), 1600);
                          }}
                          className="wc-set-copy is-icon"
                          aria-label={wpCopied ? "Скопировано" : "Скопировать WinPass"}
                          title={wpCopied ? "Скопировано" : "Скопировать WinPass"}
                        >
                          {wpCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (wpRevealed) {
                            setWpRevealed(false);
                            return;
                          }
                          setWpConfirm(1);
                        }}
                        className="wc-set-copy"
                      >
                        {wpRevealed ? "Скрыть" : "Посмотреть"}
                      </button>
                    </div>
                  </div>
                  <p className="wc-set-note">
                    {wpRevealed
                      ? "Код виден. Не оставляйте его на экране без присмотра."
                      : "Код скрыт. Посмотрите его, только если рядом никого нет."}
                  </p>
                </div>

                <div className="wc-set-card">
                  <div className="wc-set-cardhead">
                    <span className="wc-set-cardicon">
                      <Smartphone className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                    <div>
                      <p className="wc-set-cardtitle">Аккаунты на устройстве</p>
                      <p className="wc-set-cardsub">Быстрое переключение без ввода пароля</p>
                    </div>
                  </div>

                  <button type="button" onClick={openAccountPicker} className="wc-set-row">
                    <span className="wc-set-rowicon">
                      <User className="h-4 w-4" />
                    </span>
                    <span className="wc-set-rowtext">
                      <b>Сменить аккаунт</b>
                      <small>
                        {accounts.length > 0
                          ? `${accounts.length} аккаунтов сохранено`
                          : "Сохранённые входы на этом телефоне"}
                      </small>
                    </span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {pushSupported && (
                  <div className="wc-set-card">
                    <div className="wc-set-cardhead">
                      <span className="wc-set-cardicon">
                        <Bell className="h-4 w-4" strokeWidth={2.1} />
                      </span>
                      <div>
                        <p className="wc-set-cardtitle">Уведомления</p>
                        <p className="wc-set-cardsub">Сообщения и звонки на этом устройстве</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={togglePush}
                      disabled={pushLoading}
                      className={cn("wc-set-row", pushSubscribed && "is-good")}
                    >
                      <span className="wc-set-rowicon">
                        {pushLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
                      </span>
                      <span className="wc-set-rowtext">
                        <b>{pushSubscribed ? "Уведомления включены" : "Включить уведомления"}</b>
                        <small>
                          {pushSubscribed
                            ? "Вы будете получать уведомления о сообщениях"
                            : "Разрешить уведомления о новых сообщениях"}
                        </small>
                      </span>
                      {pushSubscribed && <Check className="h-4 w-4" />}
                    </button>
                    {pushError && <p className="wc-set-note text-red-600">{pushError}</p>}
                  </div>
                )}

                <div className="wc-set-actions">
                  <button onClick={onLogout} className="wc-set-ghost is-danger">
                    <LogOut className="h-4 w-4" />
                    Выйти из аккаунта
                  </button>

                  {onShowLegacy && (
                    <button
                      onClick={() => {
                        onClose();
                        onShowLegacy();
                      }}
                      className="wc-set-ghost is-legacy"
                    >
                      <History className="h-4 w-4" />
                      Память о Wintozo — сменить интерфейс
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Нижняя навигация телефона */}
        {phone && (
          <nav className="wc-set-bottom" aria-label="Разделы настроек">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openTab(t.id)}
                  className={cn(active && "is-active")}
                  aria-current={active ? "page" : undefined}
                >
                  <span className="wc-set-bottomicon">
                    <Icon className="h-[17px] w-[17px]" strokeWidth={2.1} />
                  </span>
                  <span className="wc-set-bottomlabel">{t.short}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* ---------- Выбор аккаунта (Сменить аккаунт) ---------- */}
      {accountPickerOpen && (
        <div className="wc-set-sheetoverlay">
          <button
            aria-label="Закрыть"
            onClick={() => setAccountPickerOpen(false)}
            className="animate-fade-in absolute inset-0 bg-ink/40 backdrop-blur-[3px]"
          />
          <div className="wc-set-sheet">
            <div className="wc-set-sheethead">
              <span className="wc-set-sheetlogo">
                <img src="/logo.jpg" alt="WinChat" />
              </span>
              <h3>WinChat</h3>
              <p>Выберите аккаунт</p>
            </div>

            <div className="wc-set-accountlist">
              {accounts.length === 0 ? (
                <div className="wc-set-empty">На этом устройстве пока нет сохранённых аккаунтов</div>
              ) : (
                accounts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => void handleSwitchAccount(a)}
                    disabled={switchingAccountId === a.id}
                    className={cn("wc-set-account", a.id === me.id && "is-current")}
                  >
                    <Avatar
                      profile={{
                        id: a.id,
                        username: a.username,
                        nickname: a.nickname,
                        avatar_url: a.avatar_url,
                        bio: null,
                        created_at: "",
                      }}
                      name={a.nickname || a.username}
                      avatarUrl={a.avatar_url}
                      seed={a.username}
                      size="lg"
                    />
                    <span className="wc-set-accounttext">
                      <b>
                        {a.nickname || a.username}
                        {a.id === me.id && <span className="wc-set-current">текущий</span>}
                      </b>
                      <small>@{a.username}</small>
                    </span>
                    {switchingAccountId === a.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-black/40" />
                    ) : (
                      <Check className="h-4 w-4 text-black/25" />
                    )}
                  </button>
                ))
              )}
            </div>

            {switchError && (
              <p className="mt-3 rounded-xl border border-red-500/25 bg-red-500/5 px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-red-600">
                {switchError}
              </p>
            )}

            <button
              type="button"
              onClick={() => setAccountPickerOpen(false)}
              className="wc-set-primary"
              style={{ marginTop: 16 }}
            >
              Закрыть
            </button>
          </div>
        </div>
      )}

      {/* ---------- Подтверждение просмотра WinPass (два шага) ---------- */}
      {wpConfirm > 0 && (
        <div
          className="wc-set-confirmoverlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wc-wp-confirm-title"
        >
          <button
            type="button"
            className="wc-set-confirm-scrim"
            aria-label="Отмена"
            onClick={() => setWpConfirm(0)}
          />
          <div className="wc-set-confirm">
            <span className={cn("wc-set-confirmicon", wpConfirm === 2 && "is-danger")}>
              {wpConfirm === 1 ? (
                <Lock className="h-6 w-6" strokeWidth={1.9} />
              ) : (
                <ShieldCheck className="h-6 w-6" strokeWidth={1.9} />
              )}
            </span>
            <span className="wc-set-confirmstep">Шаг {wpConfirm} из 2</span>
            <h3 id="wc-wp-confirm-title">
              {wpConfirm === 1 ? "Вы уверены?" : "Точно показать WinPass?"}
            </h3>
            <p>
              {wpConfirm === 1
                ? "WinPass — секретный код восстановления. Не показывайте его посторонним и не публикуйте в чатах."
                : "Любой, кто увидит код, сможет войти в ваш аккаунт. Убедитесь, что рядом никого нет."}
            </p>
            <div className="wc-set-confirmactions">
              <button
                type="button"
                className="wc-set-ghost"
                onClick={() => setWpConfirm(0)}
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  if (wpConfirm === 1) {
                    setWpConfirm(2);
                    return;
                  }
                  setWpConfirm(0);
                  setWpRevealed(true);
                }}
                className={cn("wc-set-primary", wpConfirm === 2 && "is-danger")}
              >
                {wpConfirm === 1 ? "Да, продолжить" : "Показать WinPass"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Анимация получения WinPro */}
      {celebrate && (
        <div
          className="animate-fade-in fixed inset-0 z-[60] flex items-center justify-center bg-ink/70 p-6 backdrop-blur-sm"
          onClick={() => setCelebrate(false)}
        >
          <div className="winpro-celebrate relative flex w-full max-w-sm flex-col items-center overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1a1a2e] via-[#2d1b4e] to-[#0f0f1a] px-8 py-10 text-center shadow-2xl ring-1 ring-amber-400/30">
            {/* Лучи */}
            <div className="winpro-rays pointer-events-none absolute inset-0" />
            {/* Короны-частицы */}
            {Array.from({ length: 10 }).map((_, i) => (
              <span
                key={i}
                className="winpro-particle pointer-events-none absolute"
                style={{
                  left: `${8 + i * 9}%`,
                  animationDelay: `${i * 0.28}s`,
                  animationDuration: `${2.6 + (i % 3) * 0.5}s`,
                }}
              >
                <Crown size="xs" className="h-4 w-4" />
              </span>
            ))}

            <div className="winpro-crown-pop relative flex h-24 w-24 items-center justify-center rounded-[30px] bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_60px_rgba(255,200,0,0.55)]">
              <Crown size="lg" className="h-14 w-14" />
            </div>

            <h3 className="relative mt-6 text-2xl font-extrabold tracking-tight text-white">
              WinPro активирован
            </h3>
            <p className="relative mt-2 text-[13px] font-medium leading-relaxed text-white/70">
              Подписка на {winproDaysLeft(me)} дн. Корона, галочка и премиум-палитры уже в профиле.
            </p>

            <button
              type="button"
              onClick={() => setCelebrate(false)}
              className="relative mt-7 w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 text-sm font-extrabold text-[#1a1a2e] transition hover:brightness-110 active:scale-[0.99]"
            >
              Отлично!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
