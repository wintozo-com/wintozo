"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { navigate, usePath } from "@/lib/router";
import { adoptTheme, getTheme, initTheme, useTheme } from "@/lib/theme";
import { unlockSounds } from "@/lib/sounds";
import type { MeDTO } from "@/lib/types";
import { oobeKind } from "@/lib/version";
import { markOobeInstallDone, markOobeUpdateDone } from "@/lib/oobe";
import {
  getSbClient,
  readCachedProfile,
  readStoredSession,
  saveCachedProfile,
  type ProfileRow,
  type StoredSession,
} from "@/lib/auth-client";
import Auth from "./Auth";
import Boot from "./Boot";
import Messenger from "./Messenger";
import OobeInstall from "./oobe/OobeInstall";
import OobeUpdate from "./oobe/OobeUpdate";
import { ToastProvider } from "./ui";

type Phase = "loading" | "ready";

type AuthUserLike = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
};

function raceTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => done(fallback), ms);
    promise.then(done, () => done(fallback));
  });
}

/** Собрать MeDTO из данных Auth-сессии и (опционально) строки профиля. */
function buildMe(user: AuthUserLike, prof: ProfileRow | null | undefined): MeDTO {
  const meta = (user.user_metadata ?? {}) as { username?: string; nickname?: string };
  const username = prof?.username ?? meta.username ?? user.email?.split("@")[0] ?? "user";
  return {
    id: user.id,
    username,
    nickname: prof?.nickname ?? meta.nickname ?? "Пользователь",
    bio: prof?.bio ?? null,
    avatarUrl: prof?.avatar_url ?? null,
    verified: prof?.verified ?? false,
    isSystem: username.toLowerCase() === "winchat" || username.toLowerCase() === "admin",
    online: false,
    lastSeenAt: prof?.created_at ?? new Date().toISOString(),
    oobeVersion: (prof?.oobe_version as string | null) ?? null,
    settings: (prof?.settings as MeDTO["settings"]) ?? {},
    createdAt: prof?.created_at ?? new Date().toISOString(),
  };
}

export default function App() {
  const path = usePath();
  const theme = useTheme();
  const [phase, setPhase] = useState<Phase>("loading");
  const [booted, setBooted] = useState(false);
  const [me, setMe] = useState<MeDTO | null>(null);
  const [sbToken, setSbToken] = useState<string | null>(null);

  /* тема + звуки + проверка сессии Supabase */
  useEffect(() => {
    initTheme();
    unlockSounds();
    let cancelled = false;
    (async () => {
      try {
        const sb = getSbClient();
        let session: Pick<StoredSession, "access_token" | "user"> | null = null;

        /* Сначала пробуем локальную сессию — она не требует сети.
           getSession() с таймаутом на случай, если SDK полез обновлять токен. */
        session = readStoredSession();
        if (!session) {
          try {
            session = await raceTimeout<Pick<StoredSession, "access_token" | "user"> | null>(
              sb.auth
                .getSession()
                .then((res) => res?.data?.session ?? null)
                .catch(() => null),
              2500,
              null,
            );
          } catch {
            session = null;
          }
        }
        if (cancelled) return;

        const authUser = session?.user;
        if (session?.access_token && authUser?.id) {
          setSbToken(session.access_token);
          /* Интерфейс показываем сразу по сессии + кэшу профиля,
             не дожидаясь сетевого запроса к profiles. */
          const cached = readCachedProfile(authUser.id);
          adoptTheme(cached?.settings?.theme);
          setMe(buildMe(authUser, cached));

          /* Профиль догружаем в фоне: при ERR_CONNECTION_RESET просто
             остаёмся на данных сессии/кэша, без зависшего экрана. */
          const controller = new AbortController();
          const kill = setTimeout(() => controller.abort(), 6000);
          void sb
            .from("profiles")
            .select("*")
            .eq("id", authUser.id)
            .single()
            .retry(false)
            .abortSignal(controller.signal)
            .then(({ data, error }) => {
              clearTimeout(kill);
              if (cancelled || error || !data) return;
              const row = data as ProfileRow;
              saveCachedProfile(row);
              adoptTheme(row.settings?.theme);
              setMe(buildMe(authUser, row));
            }, () => {
              clearTimeout(kill);
            });
        }
      } catch {
        /* офлайн: покажем вход */
      }
      if (!cancelled) setPhase("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /* маршрутизация по состоянию сессии */
  useEffect(() => {
    if (phase !== "ready" || !booted) return;
    const isAuthRoute = path === "/login" || path === "/registration";
    if (!me && !isAuthRoute) navigate("/login", true);
    else if (me && isAuthRoute) navigate("/", true);
  }, [phase, booted, me, path]);

  const onAuth = useCallback((user: MeDTO, supabaseToken: string | null) => {
    adoptTheme(user.settings?.theme);
    setMe(user);
    setSbToken(supabaseToken ?? null);
    navigate("/", true);
  }, []);

  const logout = useCallback(async () => {
    const sb = getSbClient(sbToken);
    await sb.auth.signOut().catch(() => undefined);
    setSbToken(null);
    setMe(null);
    navigate("/login", true);
  }, [sbToken]);

  const finishOobe = useCallback(async (version: string) => {
    const sb = getSbClient(sbToken ?? undefined);
    try {
      await sb.from("profiles").update({ oobe_version: version } as never).eq("id", me!.id);
    } catch {
      /* RLS или офлайн — флаг в localStorage всё равно сохранит прохождение */
    }
    markOobeInstallDone();
    markOobeUpdateDone();
    if (me) setMe({ ...me, oobeVersion: version });
    navigate("/", true);
  }, [me, sbToken]);

  const authLost = useCallback(() => {
    setSbToken(null);
    setMe(null);
  }, []);

  let screen: React.ReactNode = null;
  if (phase === "ready") {
    const forced = path === "/oobe_install" || path === "/install_oobe" ? "install" : path === "/oobe_update" || path === "/cordy_8_oobe" ? "update" : null;
    const pending = me ? oobeKind(me) : null;
    const oobe = me ? (forced ?? pending) : null;

    if (!me) {
      screen = <Auth key={path} mode={path === "/registration" ? "registration" : "login"} onAuth={onAuth} />;
    } else if (oobe === "install") {
      screen = <OobeInstall me={me} onMe={setMe} onDone={finishOobe} />;
    } else if (oobe === "update") {
      screen = <OobeUpdate me={me} onMe={setMe} onDone={finishOobe} />;
    } else {
      screen = <Messenger me={me} onMe={setMe} onLogout={logout} onAuthLost={authLost} sbToken={sbToken ?? undefined} />;
    }
  }

  return (
    <ToastProvider>
      {screen}
      {!booted && <Boot ready={phase === "ready"} onFinish={() => setBooted(true)} />}
    </ToastProvider>
  );
}