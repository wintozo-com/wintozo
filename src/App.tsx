import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  isGlassGranted,
  isWinProActive,
  getChatByInvite,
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
  saveThemeId,
  THEMES,
  YOU_THEME_ID,
} from "./lib/themes";
import { getAnimationId } from "./lib/animations";
import { initSecureAccountStore, rememberAccount } from "./lib/secureAccountStore";
import {
  APP_VERSION,
  UPDATE7_ROUTE,
  UPDATE8_ROUTE,
  UPDATE9_ROUTE,
  applyLegacyGate,
  declineLegacyUi,
  isLegacyUi,
  resetLegacyChoice,
  clearOta7Dismissed,
  setUpdate7DemoActive,
  setUpdate8DemoActive,
  setUpdate9DemoActive,
} from "./lib/checkVersion";
import { OTA7_SHOW_EVENT, getDemoOta7, getDemoOta8, reportDeviceStatus } from "./lib/ota";
import OtaUpdate7Overlay from "./components/OtaUpdate7Overlay";
import UpdateCenterOverlay from "./components/UpdateCenterOverlay";
import WinChat9UpdateOverlay from "./components/WinChat9UpdateOverlay";
import {
  getOobeUpdateExpectedKey,
  isPhoneDevice,
  markOobeInstallDone,
  markOobeUpdateDone,
  OOBE_INSTALL_KEY,
  readOobeUpdateKey,
} from "./lib/oobe";
import { navigate } from "./lib/router";
import { prepareCallPreviewInBackground } from "./lib/callPreviewMedia";
import { installAndroidBackBridge, registerAndroidBack } from "./lib/androidBack";
import { devLog } from "./lib/devLogs";
import { APP_BRAND, isStoreApp, isYouOnlyApp } from "./lib/appVariant";
import Auth from "./components/Auth";
import {
  AuthSecurityCheck,
  AuthWinpassGift,
  type AuthFlow,
} from "./components/AuthWinterFlow";
import BootAnimation from "./components/BootAnimation";
import BootAnimationYou from "./components/BootAnimation_you";
import BootAnimationPoka from "./components/BootAnimationPoka";
import YouBootPrompt from "./components/YouBootPrompt";
import StoreApp from "./components/StoreApp";
import {
  getBootStyle,
  isYouBootAsked,
  markYouBootAsked,
  saveBootStyle,
} from "./lib/bootAnimation";
import Messenger from "./components/Messenger";
import SocialApp from "./components/social/SocialApp";
import LegacyScreen from "./components/LegacyScreen";
import YouLocked from "./components/YouLocked";
import GlassLocked from "./components/GlassLocked";
import DesktopNewYearWidget from "./components/DesktopNewYearWidget";
import OobeUpdate7 from "./components/oobe/OobeUpdate7";
import CordyOobe from "./components/oobe/CordyOobe";
import WinChatOpenOobe9 from "./components/oobe/WinChatOpenOobe9";
import type { OobeVariant } from "./components/oobe/OobeThemeChooser";
/* OOBE прошлых версий (например 5.0) — назначается через терминал (/set oobe). */
import OobeUpdate5 from "./components/oobe/OobeUpdate5";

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
/** Прямые ссылки-превью OOBE: /winchat_6_oobe, /winchat_7_oobe, /cordy_8_oobe */
const OOBE_PREVIEW_PATH = "/winchat_6_oobe";
const OOBE_PREVIEW_PATH_7 = "/winchat_7_oobe";
const OOBE_PREVIEW_PATH_8 = "/cordy_8_oobe";
/** Превью OOBE WinChat Open 9.0. */
const OOBE_PREVIEW_PATH_9 = "/winchat_9_oobe";
const YOU_PREFIX = "/themes/you";
const YOU_PREV_THEME_KEY = "winchat_you_prev_theme";
const GLASS_PREFIX = "/themes/glass";
const GLASS_PREV_THEME_KEY = "winchat_glass_prev_theme";
/** Версия, при первом запуске которой уже показали долгий boot-сплэш. */
const BOOT_LONG_VERSION_KEY = "winchat_boot_long_version";
/** Токен долгой заставки: новая версия приложения или новая ступень OOBE. */
function longBootToken(): string {
  return `${APP_VERSION}:oobe${getOobeUpdateExpectedKey()}`;
}

function isYouPath(path: string): boolean {
  return path === YOU_PREFIX || path.startsWith(`${YOU_PREFIX}/`);
}

function isGlassPath(path: string): boolean {
  return path === GLASS_PREFIX || path.startsWith(`${GLASS_PREFIX}/`);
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

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  /* Сессия, полученная при входе, держится до красивого постовходного экрана. */
  const [pendingSession, setPendingSession] = useState<Session | null>(null);
  const [authFlow, setAuthFlow] = useState<AuthFlow | null>(null);
  const authFlowRef = useRef<AuthFlow | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [booting, setBooting] = useState(true);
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
  const usePokaBoot = bootStyle === "poka";
  /* Плашка «переключить заставку на You-стиль?» после активации темы. */
  const [youBootAsk, setYouBootAsk] = useState(false);
  /* Ивент «Память о Wintozo»: показывать ли legacy-экран выбора/старый UI */
  const [legacyAsk, setLegacyAsk] = useState(false);
  /* OOBE: приветствия после обновления и при первом скачивании */
  const [oobeUpdateShown, setOobeUpdateShown] = useState(true);
  const [oobeInstallShown, setOobeInstallShown] = useState(true);
  /* OOBE в WinChat 7.0 — новогодний стиль, выбор варианта в начале убран. */
  const [oobeTheme] = useState<OobeVariant>("you");
  /* Лёгкий роутер: путь синхронизируется с экранами приложения */
  const path = useRoute();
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

  useEffect(() => {
    authFlowRef.current = authFlow;
  }, [authFlow]);

  /* На всякий случай: если ивент SIGNED_IN пришёл позже колбэка формы,
   * всё равно подтягиваем сессию, чтобы флоу не завис. */
  useEffect(() => {
    if (!authFlow || pendingSession) return;
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive && data.session) setPendingSession(data.session);
    });
    return () => {
      alive = false;
    };
  }, [authFlow, pendingSession]);
  /** Активный «особый» режим интерфейса: You или Glass. */
  const themedMode = youMode || glassMode;
  const themeRoutePrefix = glassMode ? GLASS_PREFIX : YOU_PREFIX;

  /* ---------- Ссылка-приглашение: /channel/invite/<code> или /group/invite/<code> ---------- */
  const inviteMatch = path.match(/^\/(?:channel|group)\/invite\/([^/?#]+)/);
  const inviteChatId = inviteMatch ? decodeURIComponent(inviteMatch[1]) : null;
  const [inviteOpenChatId, setInviteOpenChatId] = useState<string | null>(null);

  /* Логи режима разработчика: текущий маршрут приложения. */
  useEffect(() => {
    devLog(`route: ${path}`);
  }, [path]);

  /* Демо-роут /update_7_active:
     открываем настройки (ПК или телефон) и показываем новогодний экран
     «доступна 7.x». Ни версию сервера, ни реальный OTA это не меняет. */
  const update7Route = path === UPDATE7_ROUTE;
  useEffect(() => {
    if (!update7Route) return;
    setUpdate7DemoActive(true);
    // Старый ключ от прежней сломанной версии не должен прятать демо.
    clearOta7Dismissed();
    window.dispatchEvent(
      new CustomEvent(OTA7_SHOW_EVENT, { detail: getDemoOta7() })
    );
  }, [update7Route]);

  /* Демо-роут /update_8_active/: флаг живёт только в памяти, как и у демо 7. */
  const update8Route =
    path === UPDATE8_ROUTE || path === "/update_8_active";
  useEffect(() => {
    setUpdate8DemoActive(update8Route);
  }, [update8Route]);

  /* Демо-роут /winchat_9_update_active/: предпросмотр WinChat Open 9. */
  const update9Route =
    path === UPDATE9_ROUTE || path === "/winchat_9_update_active";
  useEffect(() => {
    setUpdate9DemoActive(update9Route);
  }, [update9Route]);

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

  /* ---------- OOBE: приветствия (телефоны − автоматически, ПК − по адресу) ---------- */
  /* Прямые ссылки-превью OOBE: /winchat_6_oobe и /winchat_7_oobe (со слэшем). */
  const isOobePreview =
    path === OOBE_PREVIEW_PATH ||
    path.startsWith(`${OOBE_PREVIEW_PATH}/`) ||
    path === OOBE_PREVIEW_PATH_7 ||
    path.startsWith(`${OOBE_PREVIEW_PATH_7}/`);
  const oobePreview8 =
    path === OOBE_PREVIEW_PATH_8 || path.startsWith(`${OOBE_PREVIEW_PATH_8}/`);
  /* Превью OOBE 9.0 — открывается и без аккаунта. */
  const oobePreview9 =
    path === OOBE_PREVIEW_PATH_9 || path.startsWith(`${OOBE_PREVIEW_PATH_9}/`);
  const oobeForceUpdate =
    path.startsWith("/oobe_update") || oobePreview8 || oobePreview9;
  const oobeForceInstall = path.startsWith("/install_oobe") || isOobePreview;
  /* OOBE какой версии назначена пользователю через терминал (/set oobe):
     «5.0», «6.0» или «7.0» — покажется при следующем входе даже без обновления. */
  const forcedOobeVersion = (profile?.oobe_version ?? "").trim();
  const showInstallOobe =
    !isStoreApp &&
    (oobeForceInstall || (isPhoneDevice() && !oobeInstallShown && !banned));
  const showUpdateOobe =
    !isStoreApp &&
    (oobeForceUpdate ||
      (!!forcedOobeVersion && !banned) ||
      (isPhoneDevice() && !oobeUpdateShown && !!profile && !banned));

  const finishUpdateOobe = () => {
    /* Прямая ссылка /oobe_update — только превью: не «съедаем» настоящий OOBE. */
    if (!oobeForceUpdate) markOobeUpdateDone();
    setOobeUpdateShown(true);
    navigate(profile ? "/feed" : "/login");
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
    /* Прямые ссылки превью — состояние не меняем. */
    if (!oobeForceInstall) markOobeInstallDone();
    setOobeInstallShown(true);
    /* После установки экран обновления показывать не нужно — даже в этой
       же сессии, пока профиль уже загрузился (иначе OOBE activation мигает). */
    setOobeUpdateShown(true);
    navigate(profile ? "/feed" : "/login");
    if (!oobeForceInstall && profile?.oobe_version) {
      setProfile({ ...profile, oobe_version: null });
      void supabase
        .from("profiles")
        .update({ oobe_version: null })
        .eq("id", profile.id)
        .then(undefined, () => undefined);
    }
  };

  /* Аппаратная кнопка «Назад»: мост + приоритеты закрытия. */
  useEffect(() => installAndroidBackBridge(), []);

  /* OOBE обязательный: back не должен выкинуть пользователя из приветствия. */
  useEffect(() => {
    if (!(showInstallOobe || showUpdateOobe || oobeForceInstall || oobeForceUpdate)) return;
    return registerAndroidBack(40, () => true);
  }, [showInstallOobe, showUpdateOobe, oobeForceInstall, oobeForceUpdate]);

  /* Фолбэк роутинга: из внутреннего экрана возвращаемся в ленту. */
  useEffect(() => {
    if (!isPhoneDevice()) return;
    return registerAndroidBack(0, () => {
      if (path === "/feed" || path === "/chats" || path === "/login" || path === "/") return false;
      navigate("/feed");
      return true;
    });
  }, [path]);

  useEffect(() => {
    try {
      // OOBE обновления показываем, пока пользователь не дошёл ключом
      // до текущей версии: 0 — не обновлялся, 1 — прошёл 5.0, 2 — closed beta
      // 6.0, 3 — релиз 6.0, 4 — новогодний 7.0 closed beta и т.д.
      setOobeUpdateShown(readOobeUpdateKey() >= getOobeUpdateExpectedKey());
      setOobeInstallShown(localStorage.getItem(OOBE_INSTALL_KEY) === "1");
    } catch {
      /* no-op */
    }
  }, []);

  /* Сохраняем выбранный стиль OOBE (You). */
  useEffect(() => {
    try {
      if (oobeTheme) localStorage.setItem("winchat_oobe_theme", oobeTheme);
      else localStorage.removeItem("winchat_oobe_theme");
    } catch {
      /* no-op */
    }
  }, [oobeTheme]);

  /* Долгий You-сплэш — один раз на версию приложения и ступень OOBE.
     Прямые OOBE-ссылки не «съедают» показ: им заставка не нужна. */
  useEffect(() => {
    if (!longBoot || oobeForceInstall || oobeForceUpdate) return;
    try {
      localStorage.setItem(BOOT_LONG_VERSION_KEY, longBootToken());
    } catch {
      /* no-op */
    }
  }, [longBoot, oobeForceInstall, oobeForceUpdate]);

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

      // OTA: отправить статус устройства (is_wintozo_web_true / _no).
      // Сам поиск OTA делает CheckVersion после входа (см. lib/ota.ts).
      void reportDeviceStatus();

      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      if (!authFlowRef.current) setSession(data.session);
      setBooting(false);

      /* Access-token живёт ~1 час: после перезагрузки ПК/браузера или просто
       * повторного входа на сайт он мог устареть — принудительно обновляем
       * сессию, чтобы пользователь не вылетал из аккаунта. */
      if (data.session) {
        try {
          const { data: refreshed } = await supabase.auth.refreshSession();
          if (!alive) return;
          if (refreshed.session && !authFlowRef.current) setSession(refreshed.session);
        } catch {
          /* refreshSession сам дошлёт SIGNED_OUT через onAuthStateChange —
           * здесь просто не оставляем «висящий» промис без обработки. */
        }
      }
    })();

    const {
      data: { subscription },
    } = onAnyAuthStateChange((event, s) => {
      if (!s) {
        setSession(null);
        setPendingSession(null);
        setAuthFlow(null);
        return;
      }
      /* SIGNED_IN приходит из формы входа — сначала показываем зимний флоу,
       * и только после него пускаем пользователя в приложение. */
      if (event === "SIGNED_IN" || authFlowRef.current) {
        setPendingSession(s);
      } else {
        setSession(s);
      }
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  /* Запоминаем профиль в зашифрованном хранилище при входе/обновлении. */
  useEffect(() => {
    if (profile) rememberAccount(profile);
  }, [profile]);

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
      "winpro-bg-nebula"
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
        "winpro-bg-nebula"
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

  /* ---------- WinChat Glass: включение/выключение режима (только по флагу админа) ---------- */
  useEffect(() => {
    if (!profile) return;
    const allowed = isGlassGranted(profile);
    const active = glassMode && allowed;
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
      document.title = "Cordy Glass";
      return;
    }

    const leavingGlass = wasGlass.current;
    wasGlass.current = false;

    // После перезагрузки адрес может снова стать /chats (или /), но тема
    // WinChat Glass уже выбрана — не сбрасываем её, а возвращаем в Glass.
    if (
      savedId === GLASS_THEME_ID &&
      allowed &&
      !leavingGlass &&
      !youMode &&
      (path === "/chats" || path === "/" || path === "")
    ) {
      window.history.replaceState({}, "", `${GLASS_PREFIX}/chat`);
      window.dispatchEvent(new PopStateEvent("popstate"));
      return;
    }

    // Пользователь выбрал другую тему или ушёл в You — не перетираем.
    if (savedId !== GLASS_THEME_ID || youMode) {
      if (!themedMode) document.title = APP_BRAND;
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
    if (!themedMode) document.title = APP_BRAND;
  }, [profile, glassMode, path, youMode, themedMode]);

  /* Демо /update_8_active/: показываем переход WinChat 7 → Cordy 8
     в центре обновлений сразу, без авторизации и без OOBE. */
  if (update8Route) {
    return (
      <UpdateCenterOverlay
        ota={getDemoOta8()}
        onClose={() => navigate("/login")}
      />
    );
  }

  /* Демо /winchat_9_update_active/: анонс WinChat Open 9 без авторизации. */
  if (update9Route) {
    return <WinChat9UpdateOverlay onClose={() => navigate("/login")} />;
  }

  /* ---------- Красивый зимний флоу сразу после входа/регистрации ---------- */
  if (authFlow && pendingSession) {
    const finishAuthGate = () => {
      setSession(pendingSession);
      setAuthFlow(null);
      setPendingSession(null);
    };
    document.title = "WinChat Open 9.0";
    if (authFlow.kind === "register") {
      return <AuthWinpassGift winpass={authFlow.winpass} onDone={finishAuthGate} />;
    }
    return <AuthSecurityCheck userId={pendingSession.user.id} onDone={finishAuthGate} />;
  }

  if (!splashDone || booting || (session && !profile)) {
    /* Демо /update_7_active: без авторизации сразу показываем экран,
       иначе после логина — обычные настройки с наложенным демо-оверлеем. */
    if (update7Route && !session) {
      return (
        <OtaUpdate7Overlay
          ota={getDemoOta7()}
          version={getDemoOta7().version}
          url={getDemoOta7().url}
          onClose={() => navigate("/login")}
        />
      );
    }

    /* Прямая ссылка на OOBE (/winchat_7_oobe, /install_oobe) — без заставки,
       чтобы экран можно было смотреть и отлаживать сразу. */
    if (!banned && oobeForceInstall) {
      return (
        <CordyOobe
          install
          hasSession={false}
          profile={profile}
          onFinish={finishInstallOobe}
          variant={oobeTheme}
        />
      );
    }
    /* Заставка уже доиграла, а сессия только что появилась и профиль ещё
       грузится: не перезапускаем boot, если сейчас идёт OOBE установки. */
    if (splashDone && !booting && !banned && showInstallOobe) {
      return (
        <CordyOobe
          install
          hasSession={!!session}
          profile={null}
          onFinish={finishInstallOobe}
          variant={oobeTheme}
        />
      );
    }
    /* Первый запуск после установки/обновления показывает выбранную заставку дольше. */
    if (usePokaBoot) {
      return (
        <BootAnimationPoka
          ready={!booting && !(session && !profile)}
          long={longBoot}
          onDone={() => setSplashDone(true)}
        />
      );
    }
    return useYouBoot ? (
      <BootAnimationYou
        ready={!booting && !(session && !profile)}
        long={longBoot}
        onDone={() => setSplashDone(true)}
      />
    ) : (
      <BootAnimation
        ready={!booting && !(session && !profile)}
        long={longBoot}
        variant={bootStyle}
        onDone={() => setSplashDone(true)}
      />
    );
  }

  /* ---------- OOBE: приветствия WinChat 7.0 (обновление / установка) ---------- */
  if (showInstallOobe) {
    document.title = "Добро пожаловать в Cordy";
    return (
      <CordyOobe
        install
        hasSession={!!session}
        profile={profile}
        onFinish={finishInstallOobe}
        variant={oobeTheme}
      />
    );
  }
  if (showUpdateOobe) {
    /* OOBE прошлых версий назначается через терминал (/set oobe). */
    if (forcedOobeVersion === "5.0") {
      document.title = "Cordy 5.0";
      return (
        <OobeUpdate5
          winPro={profile ? isWinProActive(profile) : session ? null : false}
          onFinish={finishUpdateOobe}
          variant={oobeTheme}
        />
      );
    }
    if (forcedOobeVersion === "7.0") {
      document.title = "Cordy 7.0";
      return (
        <OobeUpdate7
          winPro={profile ? isWinProActive(profile) : session ? null : false}
          onFinish={finishUpdateOobe}
          variant={oobeTheme}
        />
      );
    }
    /* WinChat Open 9.0: чёрный экран, WinChat Open и цифра 9. */
    const isVersion9Oobe =
      APP_VERSION.startsWith("9.") || forcedOobeVersion === "9.0" || oobePreview9;
    if (isVersion9Oobe) {
      document.title = "WinChat Open 9.0";
      return (
        <WinChatOpenOobe9
          hasSession={!!session}
          winPro={profile ? isWinProActive(profile) : session ? null : false}
          profile={profile}
          onFinish={finishUpdateOobe}
          variant={oobeTheme}
        />
      );
    }
    /* С 8.0 обновление встречает преображение WinChat → Cordy. */
    document.title = "Cordy 8.0 — новое имя мессенджера";
    return (
      <CordyOobe
        winPro={profile ? isWinProActive(profile) : session ? null : false}
        onFinish={finishUpdateOobe}
        variant={oobeTheme}
      />
    );
  }

  /* ---------- Маршруты старого интерфейса ---------- */
  if (path.startsWith(LEGACY_PREFIX)) {
    if (!session || !profile) {
      // не авторизован — сначала вход
      window.history.replaceState({}, "", "/login");
      return <Auth onAuthenticated={setAuthFlow} />;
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
    if (update7Route) {
      const demo = getDemoOta7();
      return (
        <OtaUpdate7Overlay
          ota={demo}
          version={demo.version}
          url={demo.url}
          onClose={() => navigate("/login")}
        />
      );
    }
    const route = path === "/registration" ? "register" : "login";
    // нормализуем адрес, если пользователь открыл корень
    if (path !== "/login" && path !== "/registration") {
      window.history.replaceState({}, "", `/${route}`);
    }
    return <Auth initialMode={route} onAuthenticated={setAuthFlow} />;
  }
  /* Авторизован на странице входа — уводим в ленту WinChat Open */
  if (path === "/login" || path === "/registration") {
    window.history.replaceState({}, "", "/feed");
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

  if (isStoreApp) {
    document.title = APP_BRAND;
    return (
      <StoreApp
        me={profile}
        session={session}
        onLogout={() => supabase.auth.signOut()}
      />
    );
  }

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

  /* ---------- /themes/glass/* — WinChat Glass (только по флагу админа) ---------- */
  if (glassMode && !isGlassGranted(profile)) {
    return (
      <GlassLocked
        me={profile}
        onBack={() => navigate("/chats")}
      />
    );
  }

  /* ---------- /settings, /settings/status/winpro, /themes/{you,glass}/settings ---------- */
  const settingsTab = update7Route
    ? "profile" as const
    : path === "/settings/status/winpro" ||
      path === "/themes/you/winpro" ||
      path === "/themes/glass/winpro"
      ? "winpro" as const
      : path === "/settings"
        ? "profile" as const
        : path === "/themes/you/settings" || path === "/themes/glass/settings"
          ? "customization" as const
          : null;

  /* Отладка на ПК: /setting_phone=1 (и в темах You/Glass) — открыть
     полноэкранные Android-настройки */
  const phoneSettingsRoute =
    (update7Route && isPhoneDevice()) ||
    path.startsWith("/setting_phone") ||
    path.startsWith("/themes/you/setting_phone") ||
    path.startsWith("/themes/glass/setting_phone");

  /* WinChat Open 9.0 — соцсеть. Мессенджер живёт отдельно, в «Прошлом»:
     он открывается по /chats, а также когда нужны его настройки или темы. */
  const messengerMode =
    path === "/chats" ||
    path.startsWith("/chats/") ||
    !!settingsTab ||
    phoneSettingsRoute ||
    youMode ||
    glassMode;

  if (!messengerMode) {
    document.title = APP_BRAND;
    return (
      <SocialApp
        me={profile}
        onProfileSaved={setProfile}
        onLogout={() => supabase.auth.signOut()}
        onOpenMessenger={() => navigate("/chats")}
      />
    );
  }

  return (
    <>
      <Messenger
        me={profile}
        onProfileSaved={setProfile}
        onLogout={() => supabase.auth.signOut()}
        onShowLegacy={() => {
          resetLegacyChoice(); // сбрасываем «user_declined» — плашка снова доступна
          setLegacyAsk(true);
        }}
        initialSettingsOpen={!!settingsTab || phoneSettingsRoute}
        initialSettingsTab={settingsTab ?? undefined}
        forcePhoneSettings={phoneSettingsRoute}
        youMode={themedMode}
        initialChatId={youMode ? youChatId : glassMode ? glassChatId : null}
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

      {!isPhoneDevice() && <DesktopNewYearWidget />}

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
