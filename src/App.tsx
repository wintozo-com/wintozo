import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  isWinProActive,
  getChatByInvite,
  loginAccount,
  loginByWinpass,
  onAnyAuthStateChange,
  supabase,
  type Profile,
} from "./lib/supabase";
import { checkBanned } from "./lib/adminApi";
import {
  applyTheme,
  getCurrentTheme,
  getThemeById,
  GLASS_THEME_ID,
  isWinProTheme,
  NEWYEAR_THEME_ID,
  saveThemeId,
  THEMES,
  YOU_THEME_ID,
} from "./lib/themes";
import { getAnimationId } from "./lib/animations";
import { initSecureAccountStore, rememberAccount } from "./lib/secureAccountStore";
import {
  loadDeviceAccounts,
  rememberDeviceAccount,
  syncDeviceAccounts,
  updateDeviceAccountSession,
  type DeviceAccount,
} from "./lib/accounts";
import {
  APP_VERSION,
  applyLegacyGate,
  declineLegacyUi,
  isLegacyUi,
  isWinchat11ActiveRoute,
  resetLegacyChoice,
} from "./lib/checkVersion";
import { reportDeviceStatus } from "./lib/ota";
import {
  isPhoneDevice,
  markOobeInstallDone,
  markOobeUpdateDone,
  OOBE_INSTALL_KEY,
  OOBE_UPDATE_KEY,
} from "./lib/oobe";
import { navigate } from "./lib/router";
import { prepareCallPreviewInBackground } from "./lib/callPreviewMedia";
import { installAndroidBackBridge, registerAndroidBack } from "./lib/androidBack";
import { devLog } from "./lib/devLogs";
import { APP_BRAND, isStoreApp, isYouOnlyApp } from "./lib/appVariant";
import Auth from "./components/Auth";
import BootAnimation from "./components/BootAnimation";
import BootAnimationYou from "./components/BootAnimation_you";
import BootAnimationGlass from "./components/BootAnimationGlass";
import YouBootPrompt from "./components/YouBootPrompt";
import {
  getBootStyle,
  isYouBootAsked,
  markYouBootAsked,
  saveBootStyle,
} from "./lib/bootAnimation";
import Messenger from "./components/Messenger";
import SettingsModal from "./components/SettingsModal";
import LegacyScreen from "./components/LegacyScreen";
import YouLocked from "./components/YouLocked";
import OobeUpdate10 from "./components/winchat/system/oobe/OobeUpdate10";
import OobeInstall10 from "./components/winchat/system/oobe/OobeInstall10";
import GamesHub from "./components/winchat/system/games/offline/GamesHub";
import { NewYearSnow } from "./components/NewYearSnow";
import { NewYearIntro } from "./components/NewYearIntro";
import {
  getLocalAccount,
  initLocalChatsFromFile,
  OFFLINE_FALLBACK_MS,
  saveLocalAccount,
} from "./lib/localChats";
import { Gamepad2 } from "lucide-react";

/* ============================================================
   Лёгкий роутер (как в старом Wintozo)
   Новые маршруты:  /login  /registration  /chats  /settings
                    /settings/status/winpro
   WinChat You:     /themes/you  /themes/you/chat  /themes/you/settings
                    /themes/you/winpro
   Старый интерфейс (ивент «Память о Wintozo»):
                    /events/themes/wintozo/*
   ============================================================ */
const LEGACY_PREFIX = "/events/themes/wintozo";
/** Прямая ссылка-превью OOBE: /cordy_8_oobe */
const OOBE_PREVIEW_PATH_8 = "/cordy_8_oobe";
const YOU_PREFIX = "/themes/you";
const YOU_PREV_THEME_KEY = "winchat_you_prev_theme";
const GLASS_PREFIX = "/themes/glass";
const GLASS_PREV_THEME_KEY = "winchat_glass_prev_theme";
/* Новогодняя — отдельный режим поверх Glass: /themes/newyear/*.
   Внутри те же стеклянные панели (.theme-glass), тема NewYear добавляет
   только свой слой (.theme-newyear) — обычную Glass-тему не трогает. */
const NEWYEAR_PREFIX = "/themes/newyear";
const NEWYEAR_PREV_THEME_KEY = "winchat_newyear_prev_theme";
/** Версия, при первом запуске которой уже показали долгий boot-сплэш. */
const BOOT_LONG_VERSION_KEY = "winchat_boot_long_version";
/** Токен долгой заставки: новая версия приложения или новая ступень OOBE. */
function longBootToken(): string {
  return APP_VERSION;
}

function isYouPath(path: string): boolean {
  return path === YOU_PREFIX || path.startsWith(`${YOU_PREFIX}/`);
}

function isGlassPath(path: string): boolean {
  return path === GLASS_PREFIX || path.startsWith(`${GLASS_PREFIX}/`);
}

function isNewYearPath(path: string): boolean {
  return path === NEWYEAR_PREFIX || path.startsWith(`${NEWYEAR_PREFIX}/`);
}

function useRoute(): string {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return path;
}

export { navigate } from "./lib/router";

/* __WC_SETTINGS_PREVIEW__ — временный стенд для визуальной проверки настроек. */
function SettingsPreview() {
  const qs = new URLSearchParams(window.location.search);
  const tab = (qs.get("tab") || "profile") as "profile" | "customization" | "security" | "winpro" | "update";
  const phone = qs.get("phone") === "1";
  const you = qs.get("you") === "1";
  const [me, setMe] = useState<Profile>({
    id: "preview-user",
    username: "alexander",
    nickname: "Александр",
    avatar_url: null,
    bio: "Люблю чистые интерфейсы и быстрые сообщения.",
    verify_status: "full",
    verified: true,
    winpass: "33b42-a1b2c3d4e5f6",
    winpro_until:
      qs.get("pro") === "0" ? null : new Date(Date.now() + 86400000 * 24).toISOString(),
    badges: "1",
    created_at: new Date().toISOString(),
  });
  return (
    <SettingsModal
      me={me}
      onClose={() => undefined}
      onSaved={setMe}
      onLogout={() => undefined}
      initialTab={tab}
      youMode={you}
      phoneMode={phone}
      onSwitchAccount={() => undefined}
    />
  );
}

/* __WC_GLASS_PREVIEW__ — временный стенд Liquid Glass. */
function GlassPreview() {
  useEffect(() => {
    document.documentElement.classList.add("theme-glass");
    return () => document.documentElement.classList.remove("theme-glass");
  }, []);
  return (
    <div className="font-app you-shell flex h-dvh w-full overflow-hidden">
      <div className="you-front h-full w-full md:w-[380px] md:shrink-0">
        <div className="you-sidebar flex h-full flex-col gap-3 p-4">
          <div className="flex items-center gap-3">
            <span className="you-logo flex h-11 w-11 items-center justify-center overflow-hidden">
              <img src="/logo.jpg" alt="" className="h-full w-full object-cover" />
            </span>
            <div>
              <p className="text-[15px] font-extrabold tracking-tight">WinChat</p>
              <p className="text-[11px] font-semibold text-[var(--you-on-surface-variant)]">Liquid Glass</p>
            </div>
            <span className="you-fab ml-auto flex h-9 w-9 items-center justify-center text-lg">+</span>
          </div>
          <div className="you-search px-4 py-3 text-[13px] font-semibold text-[var(--you-on-surface-variant)]">
            Поиск
          </div>
          <p className="px-2 pt-2 text-[10px] font-extrabold tracking-[0.16em] uppercase text-[var(--you-on-surface-variant)]">
            Чаты
          </p>
          <div className="you-row-selected flex items-center gap-3 px-3 py-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 text-sm font-bold text-white">
              А
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold">Александр</p>
              <p className="truncate text-[12px] font-medium text-[var(--you-on-surface-variant)]">
                Стекло получилось очень глубоким
              </p>
            </div>
            <span className="you-pill rounded-full px-2 py-0.5 text-[9px] font-bold">12:40</span>
          </div>
          {["Мария", "Команда WinChat", "Дизайн"].map((n, i) => (
            <div key={n} className="you-row-hover flex items-center gap-3 px-3 py-3">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ background: ["#f472b6", "#34d399", "#a78bfa"][i] }}
              >
                {n.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold">{n}</p>
                <p className="truncate text-[12px] font-medium text-[var(--you-on-surface-variant)]">
                  Последнее сообщение в чате
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <main className="you-front min-w-0 flex-1">
        <div className="you-chat flex h-full flex-col">
          <header className="you-appbar flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 text-sm font-bold text-white">
              А
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold text-white">Александр</p>
              <p className="text-[11px] font-semibold text-white/60">в сети</p>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-white/80">
              Звонок
            </span>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-6 py-6">
            <span className="you-date-chip mx-auto rounded-full px-4 py-1.5">Сегодня</span>
            <div className="you-msg-other max-w-[72%] px-5 py-3.5 text-[13.5px] font-medium leading-relaxed">
              Привет! Как тебе новая тема?
            </div>
            <div className="you-msg-own ml-auto max-w-[72%] px-5 py-3.5 text-[13.5px] font-medium leading-relaxed text-white">
              Выглядит гораздо масштабнее. Стекло как настоящее.
            </div>
            <div className="you-msg-other max-w-[72%] px-5 py-3.5 text-[13.5px] font-medium leading-relaxed">
              Острова, свет и глубина — совсем другой уровень.
            </div>
            <div className="you-msg-own ml-auto max-w-[60%] px-5 py-3.5 text-[13.5px] font-medium leading-relaxed text-white">
              Именно этого и хотелось
            </div>
          </div>

          <div className="you-bottombar px-5 py-4">
            <div className="flex items-center gap-2">
              <div className="you-composer flex min-w-0 flex-1 items-center px-4 py-3 text-[13.5px] font-medium text-[var(--you-on-surface-variant)]">
                Сообщение…
              </div>
              <span className="you-fab flex h-11 w-11 items-center justify-center text-lg">➤</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [booting, setBooting] = useState(true);
  /* Сервер молчит дольше 6 секунд с запуска — предлагаем офлайн-игры. */
  const [serverSlow, setServerSlow] = useState(false);
  const [offlineOpen, setOfflineOpen] = useState(false);
  /* Сервер уже ответил: сессия загружена и профиль подтянулся. */
  const serverResponded = !booting && !(session && !profile);
  /* Нет сети вообще (для разлогиненного запуска getSession сеть не дёргает,
     поэтому одного serverResponded мало — смотрим ещё navigator.onLine). */
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === "undefined" ? true : navigator.onLine,
  );
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  const serverSilent = !serverResponded || !isOnline;
  const [banned, setBanned] = useState(false);
  const [banReason, setBanReason] = useState("");
  /* Стартовая анимация: показываем, пока она сама не доиграет до конца. */
  const [splashDone, setSplashDone] = useState(false);
  /* Первый запуск после установки/обновления — сплэш крутится дольше (~10 с). */
  const [longBoot] = useState(() => {
    try {
      return localStorage.getItem(BOOT_LONG_VERSION_KEY) !== longBootToken();
    } catch {
      return false;
    }
  });
  /* Выбранный стиль стартовой заставки (читается один раз на запуск). */
  const [bootStyle] = useState(() => (isYouOnlyApp ? "you" : getBootStyle()));
  /* Долгий первый запуск сохраняет выбранный пользователем стиль заставки. */
  const useYouBoot = bootStyle === "you" || isYouOnlyApp;
  /* Плашка «переключить заставку на You-стиль?» после активации темы. */
  const [youBootAsk, setYouBootAsk] = useState(false);
  /* Ивент «Память о Wintozo»: показывать ли legacy-экран выбора/старый UI */
  const [legacyAsk, setLegacyAsk] = useState(false);
  /* OOBE: приветствия после обновления */
  const [oobeUpdateShown, setOobeUpdateShown] = useState(true);
  /* OOBE: приветствие первого скачивания */
  const [oobeInstallShown, setOobeInstallShown] = useState(true);
  /* Лёгкий роутер: путь синхронизируется с экранами приложения */
  const path = useRoute();

  /* Если за 6 секунд от запуска сервер не ответил (нет сети) — поверх
     заставки появляется кнопка «Сыграть в офлайн-игры». Как только сервер
     ответил, кнопка уходит сама. */
  useEffect(() => {
    if (!serverSilent || offlineOpen) {
      setServerSlow(false);
      return;
    }
    const t = window.setTimeout(() => setServerSlow(true), 6000);
    return () => window.clearTimeout(t);
  }, [serverSilent, offlineOpen]);
  /* WinChat You — отдельный режим-маршрут /themes/you/* */
  const youMode = isYouPath(path);
  const youChatId = youMode
    ? path.match(/^\/themes\/you\/chat\/([^/?#]+)/)?.[1] ?? null
    : null;
  const wasYou = useRef(false);

  /* WinChat Glass — отдельный режим-маршрут /themes/glass/*.
     Доступен только тем, у кого есть доступ к Glass (флаг профиля). */
  const glassMode = isGlassPath(path);
  const glassChatId = glassMode
    ? path.match(/^\/themes\/glass\/chat\/([^/?#]+)/)?.[1] ?? null
    : null;
  const wasGlass = useRef(false);

  /* Новогодняя — отдельный режим поверх Glass: /themes/newyear/*. */
  const newyearMode = isNewYearPath(path);
  const newyearChatId = newyearMode
    ? path.match(/^\/themes\/newyear\/chat\/([^/?#]+)/)?.[1] ?? null
    : null;
  const wasNewYear = useRef(false);

  /** Активный «особый» режим интерфейса: You, Glass или Новогодняя (поверх Glass). */
  const themedMode = youMode || glassMode || newyearMode;
  const themeRoutePrefix = newyearMode ? NEWYEAR_PREFIX : glassMode ? GLASS_PREFIX : YOU_PREFIX;

  /* ---------- Ссылка-приглашение: /channel/invite/<code> или /group/invite/<code> ---------- */
  const inviteMatch = path.match(/^\/(?:channel|group)\/invite\/([^/?#]+)/);
  const inviteChatId = inviteMatch ? decodeURIComponent(inviteMatch[1]) : null;
  const [inviteOpenChatId, setInviteOpenChatId] = useState<string | null>(null);

  /* Логи режима разработчика: текущий маршрут приложения. */
  useEffect(() => {
    devLog(`route: ${path}`);
  }, [path]);

  useEffect(() => {
    if (!inviteChatId || !session || !profile) return;
    let alive = true;
    (async () => {
      try {
        const res = await getChatByInvite(inviteChatId);
        if (!alive) return;
        if (!res.ok || !res.chat) return;
        const chat = res.chat;
        // Добавляем в чат участника (группу/подписку), если ещё нет.
        try {
          await supabase.from("chat_members").insert({
            chat_id: chat.id,
            user_id: session.user.id,
            role: chat.isGroup ? "member" : "subscriber",
          });
        } catch {
          /* уже участник — игнорируем */
        }
        if (alive) setInviteOpenChatId(chat.id);
      } catch {
        /* ссылка невалидна — просто игнорируем */
      }
    })();
    return () => {
      alive = false;
    };
  }, [inviteChatId, session, profile]);

  /* ---------- OOBE: приветствия после обновления ---------- */
  const oobePreview8 =
    path === OOBE_PREVIEW_PATH_8 || path.startsWith(`${OOBE_PREVIEW_PATH_8}/`);
  const oobeForceUpdate =
    path.startsWith("/oobe_update") || oobePreview8;
  /* Прямые ссылки-превью первого запуска: /oobe_install и старый /install_oobe. */
  const oobeInstallRoute =
    path.startsWith("/oobe_install") || path.startsWith("/install_oobe");
  /* OOBE какой версии назначена пользователю через терминал (/set oobe):
     «5.0» — покажется при следующем входе даже без обновления. */
  const forcedOobeVersion = (profile?.oobe_version ?? "").trim();
  const showInstallOobe =
    !isStoreApp &&
    (oobeInstallRoute ||
      (isPhoneDevice() && !oobeInstallShown && !session && !banned));
  const showUpdateOobe =
    !isStoreApp &&
    !showInstallOobe &&
    (oobeForceUpdate ||
      (!!forcedOobeVersion && !banned) ||
      (isPhoneDevice() && !oobeUpdateShown && !!profile && !banned));

  const finishUpdateOobe = () => {
    /* Прямая ссылка /oobe_update — только превью: не «съедаем» настоящий OOBE. */
    if (!oobeForceUpdate) markOobeUpdateDone();
    setOobeUpdateShown(true);
    navigate(profile ? "/chats" : "/login");
    /* OOBE была назначена через терминал (/set oobe) — снимаем её, чтобы
       при следующих входах снова работала обычная логика приветствий. */
    if (!oobeForceUpdate && profile?.oobe_version) {
      setProfile({ ...profile, oobe_version: null });
      void supabase
        .from("profiles")
        .update({ oobe_version: null })
        .eq("id", profile.id)
        .then(undefined, () => undefined);
    }
  };
  const finishInstallOobe = () => {
    /* Прямая ссылка /oobe_install — только превью: не «съедаем» настоящий OOBE. */
    if (!oobeInstallRoute) markOobeInstallDone();
    setOobeInstallShown(true);
    navigate(profile ? "/chats" : "/login");
  };
  /* Аппаратная кнопка «Назад»: мост + приоритеты закрытия. */
  useEffect(() => installAndroidBackBridge(), []);

  /* OOBE обязательный: back не должен выкинуть пользователя из приветствия. */
  useEffect(() => {
    if (!(showUpdateOobe || showInstallOobe || oobeForceUpdate || oobeInstallRoute)) return;
    return registerAndroidBack(40, () => true);
  }, [showUpdateOobe, showInstallOobe, oobeForceUpdate, oobeInstallRoute]);

  /* Фолбэк роутинга: из внутреннего экрана возвращаемся в чаты. */
  useEffect(() => {
    if (!isPhoneDevice()) return;
    return registerAndroidBack(0, () => {
      if (path === "/chats" || path === "/login" || path === "/") return false;
      navigate("/chats");
      return true;
    });
  }, [path]);

  useEffect(() => {
    try {
      // OOBE обновления показываем, пока пользователь не дошёл ключом
      // до текущей версии: 0 — не обновлялся, 1 — прошёл 5.0, 2 — closed beta
      // 6.0, 3 — релиз 6.0, 4 — новогодний 7.0 closed beta и т.д.
      setOobeUpdateShown(localStorage.getItem(OOBE_UPDATE_KEY) === "1");
      setOobeInstallShown(localStorage.getItem(OOBE_INSTALL_KEY) === "1");
    } catch {
      /* no-op */
    }
  }, []);

  /* Долгий You-сплэш — один раз на версию приложения и ступень OOBE.
     Прямые OOBE-ссылки не «съедают» показ: им заставка не нужна. */
  useEffect(() => {
    if (!longBoot || oobeForceUpdate) return;
    try {
      localStorage.setItem(BOOT_LONG_VERSION_KEY, longBootToken());
    } catch {
      /* no-op */
    }
  }, [longBoot, oobeForceUpdate]);

  /* Тихо готовим превью звонков (Android: /sdcard/WinChat/oobe/files/media).
     Никаких сообщений в интерфейсе — просто фоновая подготовка после установки/обновы. */
  useEffect(() => {
    void prepareCallPreviewInBackground(APP_VERSION);
  }, []);

  /* Активировали тему You — предлагаем You-заставку (один раз). */
  useEffect(() => {
    if (!splashDone || booting) return;

    const check = () => {
      const id = (getCurrentTheme() as { id?: string }).id;
      if (id !== YOU_THEME_ID) return;
      if (getBootStyle() === "you") return;
      if (isYouBootAsked()) return;
      setYouBootAsk(true);
    };

    check();
    window.addEventListener("winchat-theme-change", check);
    return () => window.removeEventListener("winchat-theme-change", check);
  }, [splashDone, booting]);


  useEffect(() => {
    let alive = true;

    // Сначала проверяем зашифрованную папку /winchat/account_settings/:
    // оттуда восстанавливаются тема, анимация, профиль и сессия аккаунта.
    (async () => {
      await initSecureAccountStore();
      if (!alive) return;

      // Тема применяется после восстановления настроек из зашифрованного файла.
      applyTheme(getCurrentTheme());
      /* Свежая установка (после OOBE): id темы ещё не сохранён, а
         getCurrentTheme() просто возвращает дефолт (Glass). Сразу пишем
         дефолт в localStorage — иначе проверки savedId в эффектах ниже
         работают по фолбэку, а не по реальному выбору пользователя. */
      try {
        if (!localStorage.getItem("winchat_theme_id")) saveThemeId(THEMES[0].id);
      } catch {
        /* no-op */
      }

      // OTA: отправить статус устройства (is_wintozo_web_true / _no).
      // Сам поиск OTA делает CheckVersion после входа (см. lib/ota.ts).
      void reportDeviceStatus();

      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setSession(data.session);
      setBooting(false);

      /* Access-token живёт ~1 час: после перезагрузки ПК/браузера или просто
       * повторного входа на сайт он мог устареть — принудительно обновляем
       * сессию, чтобы пользователь не вылетал из аккаунта. */
      if (data.session) {
        try {
          const { data: refreshed } = await supabase.auth.refreshSession();
          if (!alive) return;
          if (refreshed.session) setSession(refreshed.session);
        } catch {
          /* refreshSession сам дошлёт SIGNED_OUT через onAuthStateChange —
           * здесь просто не оставляем «висящий» промис без обработки. */
        }
      }
    })();

    const {
      data: { subscription },
    } = onAnyAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  /* Запоминаем профиль в зашифрованном хранилище при входе/обновлении. */
  useEffect(() => {
    if (profile) rememberAccount(profile);
    /* И в local_chats_winchat.json — оттуда берётся офлайн-вход без сервера. */
    if (profile) saveLocalAccount(profile);
  }, [profile]);

  /* ---------- Аккаунты на этом устройстве: список + users.json ---------- */
  useEffect(() => {
    // При запуске подтягиваем список из /sdcard/WinChat/data/accounts/users.json
    // (на ПК нативного файла нет — остаётся localStorage).
    void loadDeviceAccounts();

    const { data } = onAnyAuthStateChange((event, session) => {
      if (!session?.user) return;
      updateDeviceAccountSession(session);
      const account = rememberDeviceAccount(session.user, session);
      // Не пишем файл на каждый TOKEN_REFRESHED — достаточно обновить токены
      // в localStorage, а на диск сохраняем при входе/смене аккаунта.
      if (event !== "TOKEN_REFRESHED") void syncDeviceAccounts(account);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  /* ---------- Смена аккаунта на этом устройстве ---------- */
  const switchToAccount = async (account: DeviceAccount): Promise<boolean> => {
    // 1) Самый быстрый и надёжный путь — восстановить сохранённую сессию.
    if (account.access_token && account.refresh_token) {
      try {
        const { error } = await supabase.auth.setSession({
          access_token: account.access_token,
          refresh_token: account.refresh_token,
        });
        if (!error) return true;
      } catch {
        /* пробуем другие способы */
      }
    }

    // 2) Вход по WinPass (если сессия истекла / не сохранилась).
    if (account.winpass) {
      try {
        await loginByWinpass(account.winpass);
        return true;
      } catch {
        /* пробуем пароль */
      }
    }

    // 3) Обычный вход по паролю.
    if (account.password) {
      try {
        const res = await loginAccount(account.username, account.password);
        return !!res.ok;
      } catch {
        return false;
      }
    }

    return false;
  };

  /* Проверка серверной версии при запуске (ивент «Память о Wintozo») */
  useEffect(() => {
    if (!session || banned) return;
    let alive = true;
    void applyLegacyGate().then((turnedOn) => {
      if (alive && (turnedOn || isLegacyUi())) setLegacyAsk(true);
    });
    return () => {
      alive = false;
    };
  }, [session, banned]);

  /* OTA: после входа привязываем устройство к аккаунту (для цели @username) */
  useEffect(() => {
    if (!session) return;
    void reportDeviceStatus(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id]);

  useEffect(() => {
    if (!session) {
      setProfile(null);
      setBanned(false);
      return;
    }
    let alive = true;
    /* Подтягиваем local_chats_winchat.json с телефона (если файл свежее). */
    void initLocalChatsFromFile(session.user.id);
    /* Сервер молчит дольше OFFLINE_FALLBACK_MS (10 с) — берём аккаунт из
       локального файла, чтобы приложение загрузилось и без сети. Свежий
       ответ сервера ниже всё равно заменит кэш актуальным профилем. */
    const offlineTimer = window.setTimeout(() => {
      if (!alive) return;
      const cached = getLocalAccount(session.user.id);
      if (cached) setProfile(cached);
    }, OFFLINE_FALLBACK_MS);
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();
      let p = data as Profile | null;
      if (!p) {
        // Запасной путь, если триггер handle_new_user ещё не выполнен
        const meta = session.user.user_metadata as { username?: string; nickname?: string };
        // upsert: профиль мог создать триггер между двумя нашими запросами
        await supabase.from("profiles").upsert({
          id: session.user.id,
          username: (meta.username || `user_${session.user.id.slice(0, 6)}`).toLowerCase(),
          nickname: meta.nickname || "Пользователь",
        });
        const { data: again } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", session.user.id)
          .maybeSingle();
        p = again as Profile | null;
      }
      window.clearTimeout(offlineTimer);
      if (alive) setProfile(p);
    })();

    // Проверка бана
    (async () => {
      const status = await checkBanned(session.user.id);
      if (status === "banned") {
        const { data: p } = await supabase
          .from("profiles")
          .select("ban_reason")
          .eq("id", session.user.id)
          .maybeSingle();
        setBanReason((p as { ban_reason?: string } | null)?.ban_reason || "Вы забанены");
        setBanned(true);
      }
    })();
    return () => {
      alive = false;
      window.clearTimeout(offlineTimer);
    };
  }, [session]);

  /* ---------- тема + WinPro-анимация ---------- */
  useEffect(() => {
    if (!profile) return;
    const winPro = isWinProActive(profile);
    const saved = getCurrentTheme();

    // Тема WinPro недоступна без подписки — откатываемся на базовую
    if (isWinProTheme(saved.id) && !winPro) {
      saveThemeId(THEMES[0].id);
      applyTheme(THEMES[0]);
    } else {
      applyTheme(getThemeById(saved.id) ?? THEMES[0]);
    }

    // Фоновая анимация
    const root = document.documentElement;
    root.classList.remove(
      "winpro-bg-gold-dust",
      "winpro-bg-aurora",
      "winpro-bg-crown-rain",
      "winpro-bg-gradient-shift",
      "winpro-bg-ripple",
      "winpro-bg-nebula",
      "winpro-bg-liquid-gold",
      "winpro-bg-prism",
      "winpro-bg-meteors",
      "winpro-bg-orbits",
      "winpro-bg-holo"
    );
    const anim = getAnimationId();
    if (winPro && anim !== "off") root.classList.add(`winpro-bg-${anim}`);
  }, [profile]);

  useEffect(() => {
    const onChange = () => {
      const root = document.documentElement;
      root.classList.remove(
        "winpro-bg-gold-dust",
        "winpro-bg-aurora",
        "winpro-bg-crown-rain",
        "winpro-bg-gradient-shift",
        "winpro-bg-ripple",
        "winpro-bg-nebula",
        "winpro-bg-liquid-gold",
        "winpro-bg-prism",
        "winpro-bg-meteors",
        "winpro-bg-orbits",
        "winpro-bg-holo"
      );
      if (!profile || !isWinProActive(profile)) return;
      const anim = getAnimationId();
      if (anim !== "off") root.classList.add(`winpro-bg-${anim}`);
    };
    window.addEventListener("winchat-animation-change", onChange);
    return () => window.removeEventListener("winchat-animation-change", onChange);
  }, [profile]);

  /* Вариант WinChat You: всегда работаем в режиме You, без других тем. */
  useEffect(() => {
    if (!isYouOnlyApp) return;
    if (!isYouPath(path)) {
      window.history.replaceState({}, "", `${YOU_PREFIX}/chat`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }, [path]);

  /* ---------- WinChat You: короткий адрес → чат ---------- */
  useEffect(() => {
    if (path !== YOU_PREFIX) return;
    window.history.replaceState({}, "", `${YOU_PREFIX}/chat`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [path]);

  /* ---------- WinChat You: включение/выключение режима ---------- */
  useEffect(() => {
    if (!profile) return;
    const winPro = isWinProActive(profile) || isYouOnlyApp;
    const active = youMode && winPro;
    const savedId = (getCurrentTheme() as { id?: string }).id ?? THEMES[0].id;

    if (active) {
      if (!wasYou.current) {
        // Запоминаем тему, к которой вернёмся после выхода из You.
        try {
          const prev = localStorage.getItem("winchat_theme_id");
          if (prev && prev !== YOU_THEME_ID) {
            localStorage.setItem(YOU_PREV_THEME_KEY, prev);
          }
        } catch {
          /* no-op */
        }
      }
      wasYou.current = true;
        saveThemeId(YOU_THEME_ID);
      applyTheme(getThemeById(YOU_THEME_ID) ?? THEMES[0]);
      document.title = APP_BRAND;
      return;
    }

    const leavingYou = wasYou.current;
    wasYou.current = false;

    // После перезагрузки адрес может снова стать /chats (или /), но тема
    // WinChat You уже выбрана — не сбрасываем её, а возвращаем в You.
    if (
      savedId === YOU_THEME_ID &&
      winPro &&
      !leavingYou &&
      (path === "/chats" || path === "/" || path === "")
    ) {
      window.history.replaceState({}, "", `${YOU_PREFIX}/chat`);
      window.dispatchEvent(new PopStateEvent("popstate"));
      return;
    }

    // Пользователь уже выбрал другую тему — не перетираем его выбор.
    if (savedId !== YOU_THEME_ID) {
      if (isYouOnlyApp) {
        saveThemeId(YOU_THEME_ID);
        applyTheme(getThemeById(YOU_THEME_ID) ?? THEMES[0]);
        document.title = APP_BRAND;
        if (!isYouPath(path)) navigate(`${YOU_PREFIX}/chat`);
        return;
      }
      document.title = APP_BRAND;
      return;
    }

    // Вышли из /themes/you/* — возвращаем тему, которая была до You.
    let prev: string = THEMES[0].id;
    try {
      prev = localStorage.getItem(YOU_PREV_THEME_KEY) || THEMES[0].id;
    } catch {
      /* no-op */
    }
    if (isWinProTheme(prev) && !winPro) prev = THEMES[0].id;
    saveThemeId(prev);
    applyTheme(getThemeById(prev) ?? THEMES[0]);
    document.title = APP_BRAND;
  }, [profile, youMode, path]);

  /* ---------- WinChat Glass: короткий адрес → чат ---------- */
  useEffect(() => {
    if (path !== GLASS_PREFIX) return;
    window.history.replaceState({}, "", `${GLASS_PREFIX}/chat`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [path]);

  /* ---------- WinChat Glass: включение/выключение режима (доступен всем) ---------- */
  useEffect(() => {
    if (!profile) return;
    const active = glassMode;
    const savedId = (getCurrentTheme() as { id?: string }).id ?? THEMES[0].id;

    if (active) {
      if (!wasGlass.current) {
        // Запоминаем тему, к которой вернёмся после выхода из Glass.
        try {
          const prev = localStorage.getItem("winchat_theme_id");
          if (prev && prev !== GLASS_THEME_ID) {
            localStorage.setItem(GLASS_PREV_THEME_KEY, prev);
          }
        } catch {
          /* no-op */
        }
      }
      wasGlass.current = true;
      saveThemeId(GLASS_THEME_ID);
      applyTheme(getThemeById(GLASS_THEME_ID) ?? THEMES[0]);
      document.title = "WinChat Glass";
      return;
    }

    const leavingGlass = wasGlass.current;
    wasGlass.current = false;

    // После перезагрузки адрес может снова стать /chats (или /), но тема
    // WinChat Glass уже выбрана — не сбрасываем её, а возвращаем в Glass.
    // /login и /registration: после OOBE и входа путь в состоянии ещё
    // /login (URL переписан replaceState без popstate) — без этих путей
    // пользователь залипал в классическом мессенджере с .theme-glass на
    // <html> («комбинированная тема») вместо нормального Glass.
    if (
      savedId === GLASS_THEME_ID &&
      !leavingGlass &&
      !youMode &&
      (path === "/chats" || path === "/" || path === "" || path === "/login" || path === "/registration")
    ) {
      window.history.replaceState({}, "", `${GLASS_PREFIX}/chat`);
      window.dispatchEvent(new PopStateEvent("popstate"));
      return;
    }

    // Пользователь выбрал другую тему или ушёл в You — не перетираем.
    if (savedId !== GLASS_THEME_ID || youMode) {
      if (!themedMode) document.title = "WinChat";
      return;
    }

    // Вышли из /themes/glass/* — возвращаем тему, которая была до Glass.
    let prev: string = THEMES[0].id;
    try {
      prev = localStorage.getItem(GLASS_PREV_THEME_KEY) || THEMES[0].id;
    } catch {
      /* no-op */
    }
    if (isWinProTheme(prev) && !isWinProActive(profile)) prev = THEMES[0].id;
    saveThemeId(prev);
    applyTheme(getThemeById(prev) ?? THEMES[0]);
    if (!themedMode) document.title = "WinChat";
  }, [profile, glassMode, path, youMode, themedMode]);

  /* ---------- Новогодняя (поверх Glass): короткий адрес → чат ---------- */
  useEffect(() => {
    if (path !== NEWYEAR_PREFIX) return;
    window.history.replaceState({}, "", `${NEWYEAR_PREFIX}/chat`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [path]);

  /* ---------- Новогодняя: включение/выключение режима (поверх базы Glass) ---------- */
  useEffect(() => {
    if (!profile) return;
    const active = newyearMode;
    if (active) {
      if (!wasNewYear.current) {
        try {
          const prev = localStorage.getItem("winchat_theme_id");
          if (prev && prev !== NEWYEAR_THEME_ID) {
            localStorage.setItem(NEWYEAR_PREV_THEME_KEY, prev);
          }
        } catch {
          /* no-op */
        }
      }
      wasNewYear.current = true;
      saveThemeId(NEWYEAR_THEME_ID);
      applyTheme(getThemeById(NEWYEAR_THEME_ID) ?? THEMES[0]);
      document.title = "WinChat 2027";
      return;
    }

    const leavingNewYear = wasNewYear.current;
    wasNewYear.current = false;
    const savedId = (getCurrentTheme() as { id?: string }).id ?? THEMES[0].id;

    // После перезагрузки путь снова /chats (или /login), а тема — Новогодняя:
    // возвращаемся в /themes/newyear/chat, как это делает Glass.
    if (
      savedId === NEWYEAR_THEME_ID &&
      !leavingNewYear &&
      !youMode &&
      !glassMode &&
      (path === "/chats" || path === "/" || path === "" || path === "/login" || path === "/registration")
    ) {
      window.history.replaceState({}, "", `${NEWYEAR_PREFIX}/chat`);
      window.dispatchEvent(new PopStateEvent("popstate"));
      return;
    }

    // Пользователь выбрал другую тему или ушёл в You/Glass — не перетираем.
    if (savedId !== NEWYEAR_THEME_ID || youMode || glassMode) {
      if (!themedMode) document.title = "WinChat";
      return;
    }

    // Вышли из /themes/newyear/* — возвращаем тему, которая была до неё.
    let prev: string = THEMES[0].id;
    try {
      prev = localStorage.getItem(NEWYEAR_PREV_THEME_KEY) || THEMES[0].id;
    } catch {
      /* no-op */
    }
    if (isWinProTheme(prev) && !isWinProActive(profile)) prev = THEMES[0].id;
    saveThemeId(prev);
    applyTheme(getThemeById(prev) ?? THEMES[0]);
    if (!themedMode) document.title = "WinChat";
  }, [profile, newyearMode, path, youMode, glassMode, themedMode]);

  /* Офлайн-игры на весь экран: кнопка на заставке (сервер молчит >6 с)
     или прямая ссылка /offline-games. Работают без сессии и без сети. */
  if (offlineOpen || path === "/offline-games") {
    return (
      <GamesHub
        standalone
        userId={profile?.id ?? session?.user.id ?? null}
        backLabel="К загрузке"
        onBack={() => {
          setOfflineOpen(false);
          if (path === "/offline-games") navigate(profile ? "/chats" : "/login");
        }}
      />
    );
  }

  if (!splashDone || booting || (session && !profile)) {
    /* Первый запуск после установки/обновления показывает выбранную заставку дольше. */
    const bootReady = !booting && !(session && !profile);
    const bootScreen = bootStyle === "winchat_you_liquid" ? (
      <BootAnimationGlass
        ready={bootReady}
        long={longBoot}
        onDone={() => setSplashDone(true)}
      />
    ) : useYouBoot ? (
      <BootAnimationYou
        ready={bootReady}
        long={longBoot}
        onDone={() => setSplashDone(true)}
      />
    ) : (
      <BootAnimation
        ready={bootReady}
        long={longBoot}
        variant={bootStyle === "dots" ? "dots" : "classic"}
        onDone={() => setSplashDone(true)}
      />
    );
    return (
      <>
        {bootScreen}
        {serverSlow && (!bootReady || !isOnline) && (
          /* z-index выше заставок (у них 2147483000 в boot.css/You_boot.css/Glass_boot.css),
             иначе кнопка рендерится под бут-анимацией и невидима. */
          <div className="animate-fade-in fixed inset-x-0 bottom-10 z-[2147483001] flex flex-col items-center gap-2 px-6">
            <p className="text-center text-sm font-semibold text-black/50 dark:text-white/60">
              Сервер отвечает дольше обычного — возможно, нет интернета
            </p>
            <button
              type="button"
              onClick={() => setOfflineOpen(true)}
              className="flex items-center gap-2.5 rounded-full bg-ink px-6 py-3.5 text-[15px] font-extrabold text-white shadow-2xl transition hover:bg-ink/85 active:scale-95"
            >
              <Gamepad2 className="h-5 w-5" strokeWidth={2.2} aria-hidden />
              Сыграть в офлайн-игры
            </button>
          </div>
        )}
      </>
    );
  }

  /* ---------- OOBE: приветствие первого скачивания ---------- */
  if (showInstallOobe) {
    document.title = "WinChat 10 — установка";
    return (
      <OobeInstall10
        hasSession={!!session}
        profile={profile}
        onFinish={finishInstallOobe}
      />
    );
  }

  /* ---------- OOBE: приветствие после обновления ---------- */
  if (showUpdateOobe) {
    document.title = "WinChat 10 — Liquid Glass";
    return (
      <OobeUpdate10
        winPro={profile ? isWinProActive(profile) : session ? null : false}
        onFinish={finishUpdateOobe}
      />
    );
  }

  /* __WC_SETTINGS_PREVIEW__ */
  if (path === "/__preview/settings") return <SettingsPreview />;
  if (path === "/__preview/glass") return <GlassPreview />;

  /* ---------- Маршруты старого интерфейса ---------- */
  if (path.startsWith(LEGACY_PREFIX)) {
    if (!session || !profile) {
      // не авторизован — сначала вход
      window.history.replaceState({}, "", "/login");
      return <Auth />;
    }
    return (
      <LegacyScreen
        me={profile}
        /** Роут ведёт сразу в старый интерфейс, минуя плашку выбора. */
        skipAsk
        onStayNew={() => {
          declineLegacyUi();
          setLegacyAsk(false);
          window.history.pushState({}, "", "/chats");
          window.dispatchEvent(new PopStateEvent("popstate"));
        }}
      />
    );
  }

  /* ---------- Не авторизован: /login и /registration ---------- */
  if (!session || !profile) {
    const route = path === "/registration" ? "register" : "login";
    // нормализуем адрес, если пользователь открыл корень
    // (служебный маршрут WinChat 11 оставляем, чтобы после входа он сработал)
    if (
      path !== "/login" &&
      path !== "/registration" &&
      !isWinchat11ActiveRoute(path)
    ) {
      window.history.replaceState({}, "", `/${route}`);
    }
    return <Auth initialMode={route} />;
  }
  /* Авторизован на странице входа — уводим в чаты */
  if (path === "/login" || path === "/registration") {
    window.history.replaceState({}, "", "/chats");
  }
  if (banned)
    return (
      <div className="font-app flex min-h-dvh items-center justify-center bg-paper px-6">
        <div className="animate-scale-in w-full max-w-md rounded-[28px] bg-white p-8 text-center shadow-2xl">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] bg-red-500/10">
            <span className="text-2xl">🚫</span>
          </div>
          <h2 className="text-xl font-extrabold tracking-tight">Доступ заблокирован</h2>
          <p className="mt-3 text-sm font-medium text-black/50">{banReason}</p>
          <p className="mt-5 text-[13px] font-semibold text-black/35">
            Если вы считаете это ошибкой, свяжитесь с администрацией.
          </p>
        </div>
      </div>
    );

  if (isLegacyUi() && !isStoreApp)
    return (
      <LegacyScreen
        me={profile}
        onStayNew={() => {
          declineLegacyUi();
          setLegacyAsk(false);
        }}
      />
    );
  if (legacyAsk && !isStoreApp)
    return (
      <LegacyScreen
        me={profile}
        onStayNew={() => {
          declineLegacyUi();
          setLegacyAsk(false);
        }}
      />
    );

  /* ---------- /themes/you/* — Material You только для WinPro ---------- */
  if (youMode && !isWinProActive(profile) && !isYouOnlyApp) {
    return (
      <YouLocked
        me={profile}
        onBack={() => navigate("/chats")}
        onGetWinPro={() => navigate("/settings/status/winpro")}
      />
    );
  }

  /* ---------- /settings, /settings/status/winpro, /themes/{you,glass}/settings ---------- */
  const winchat11Active = isWinchat11ActiveRoute(path);
  const settingsTab =
    path === "/settings/status/winpro" ||
    path === "/themes/you/winpro" ||
    path === "/themes/glass/winpro" ||
    path === "/themes/newyear/winpro"
      ? "winpro" as const
      : path === "/settings"
        ? "profile" as const
        : path === "/themes/you/settings" || path === "/themes/glass/settings" || path === "/themes/newyear/settings"
          ? "customization" as const
          : null;

  /* Отладка на ПК: /setting_phone=1 (и в темах You/Glass/NewYear) — открыть
     полноэкранные Android-настройки */
  const phoneSettingsRoute =
    path.startsWith("/setting_phone") ||
    path.startsWith("/themes/you/setting_phone") ||
    path.startsWith("/themes/glass/setting_phone") ||
    path.startsWith("/themes/newyear/setting_phone");

  return (
    <>
      <Messenger
        me={profile}
        onProfileSaved={setProfile}
        onLogout={() => supabase.auth.signOut()}
        onSwitchAccount={switchToAccount}
        onShowLegacy={() => {
          resetLegacyChoice(); // сбрасываем «user_declined» — плашка снова доступна
          setLegacyAsk(true);
        }}
        initialSettingsOpen={!!settingsTab || phoneSettingsRoute || winchat11Active}
        initialSettingsTab={settingsTab ?? (winchat11Active ? "update" : undefined)}
        forcePhoneSettings={phoneSettingsRoute}
        youMode={themedMode}
        initialChatId={youMode ? youChatId : glassMode ? glassChatId : newyearMode ? newyearChatId : null}
        onYouChatRoute={(id) =>
          navigate(id ? `${themeRoutePrefix}/chat/${id}` : `${themeRoutePrefix}/chat`)
        }
        onExitYou={() => navigate("/chats")}
        onOpenYouSettings={() => navigate(`${themeRoutePrefix}/settings`)}
        onYouSettingsClosed={() => {
          if (themedMode) navigate(`${themeRoutePrefix}/chat`);
        }}
        inviteChatId={inviteOpenChatId}
      />

      {/* Новогодняя тема: снегопад поверх интерфейса + анимация при выборе. */}
      <NewYearSnow />
      <NewYearIntro />

      <YouBootPrompt
        open={youBootAsk}
        onAccept={() => {
          saveBootStyle("you");
          markYouBootAsked();
          setYouBootAsk(false);
        }}
        onDecline={() => {
          markYouBootAsked();
          setYouBootAsk(false);
        }}
      />
    </>
  );
}
