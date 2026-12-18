import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase, rpc, checkBackend, humanError } from "../lib/supabase";
import { addDays, todayISO } from "../lib/dates";
import { mergeLessons, resolveSubject } from "../lib/subjects";
import { applyVisualTheme } from "../lib/themes";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const LS_SESSION = "cordy.session.v1";
const LS_SETTINGS = "cordy.settings.v1";
// visual: classic (прежний School) | glass (Liquid Glass) | you (Material You)
const DEFAULT_SETTINGS = {
  theme: "auto",
  accent: "violet",
  textSize: "normal",
  visual: "classic",
  youSeed: "lavender",
  // Squircle по умолчанию: кнопки You сразу режутся силуэтом, а не «как классика»
  youShape: "squircle",
};

function readJSON(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function AppProvider({ children }) {
  const [backend, setBackend] = useState("checking"); // checking | ok | setup | offline | error
  const [session, setSession] = useState(() => readJSON(LS_SESSION, null));
  const [settings, setSettings] = useState(() => {
    const merged = { ...DEFAULT_SETTINGS, ...readJSON(LS_SETTINGS, {}) };
    // Одноразовая миграция: старый дефолт «rounded» выглядел как классика —
    // переводим на squircle один раз (флаг youShapeV2), дальше выбор свободный.
    if (merged.youShape === "rounded" && !merged.youShapeV2) {
      merged.youShape = "squircle";
      merged.youShapeV2 = true;
    }
    return merged;
  });
  const [scheduleRows, setScheduleRows] = useState([]);
  const [homework, setHomework] = useState([]);
  const [customRows, setCustomRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [dataError, setDataError] = useState("");
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  /* ---------- Оформление: classic / Liquid Glass / Material You ---------- */
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => applyVisualTheme(settings);
    apply();
    mq.addEventListener?.("change", apply);
    return () => mq.removeEventListener?.("change", apply);
  }, [settings.visual, settings.theme, settings.accent, settings.youSeed, settings.youShape]);

  useEffect(() => {
    document.documentElement.style.fontSize = settings.textSize === "large" ? "17.5px" : "16px";
  }, [settings.textSize]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  }, [settings]);

  const updateSettings = useCallback((patch) => setSettings((s) => ({ ...s, ...patch })), []);

  /* ---------- Сессия ---------- */
  const saveSession = useCallback((data) => {
    const s = { id: data.id, name: data.name, token: data.token, is_admin: !!data.is_admin };
    setSession(s);
    try {
      localStorage.setItem(LS_SESSION, JSON.stringify(s));
    } catch {
      /* ignore */
    }
    return s;
  }, []);

  const signOut = useCallback(() => {
    setSession(null);
    try {
      localStorage.removeItem(LS_SESSION);
    } catch {
      /* ignore */
    }
  }, []);

  /* ---------- Проверка сервера ---------- */
  const recheck = useCallback(async () => {
    setBackend("checking");
    const r = await checkBackend();
    if (aliveRef.current) setBackend(r);
    return r;
  }, []);

  useEffect(() => {
    recheck();
  }, [recheck]);

  // Проверяем, что сохранённая сессия ещё жива, и обновляем права админа
  const token = session?.token;
  useEffect(() => {
    if (backend !== "ok" || !token) return;
    let cancelled = false;
    (async () => {
      try {
        const me = await rpc("cordy_me", { p_token: token });
        if (cancelled) return;
        if (!me) signOut();
        else saveSession(me);
      } catch {
        /* нет связи - оставляем как есть */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [backend, token, signOut, saveSession]);

  /* ---------- Загрузка данных ---------- */
  const loadData = useCallback(async () => {
    const from = addDays(todayISO(), -45);
    try {
      const [s, h, l] = await Promise.all([
        supabase.from("winchat_raspisanie").select("*").gte("lesson_date", from).order("lesson_date").order("lesson_no"),
        supabase.from("domaska").select("*").gte("lesson_date", from).order("created_at", { ascending: false }),
        supabase.from("nik_admin").select("*").eq("kind", "lesson").order("created_at"),
      ]);
      const err = s.error || h.error || l.error;
      if (!aliveRef.current) return;
      if (err) {
        setDataError(humanError(err));
        return;
      }
      setScheduleRows(s.data || []);
      setHomework(h.data || []);
      setCustomRows(l.data || []);
      setDataError("");
      setLoaded(true);
    } catch (e) {
      if (aliveRef.current) setDataError(humanError(e));
    }
  }, []);

  const hasSession = !!token;
  useEffect(() => {
    if (backend !== "ok" || !hasSession) return undefined;
    loadData();

    let timer = null;
    const bump = () => {
      clearTimeout(timer);
      timer = setTimeout(loadData, 350);
    };

    let channel = null;
    try {
      channel = supabase
        .channel(`cordy-data-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "winchat_raspisanie" }, bump)
        .on("postgres_changes", { event: "*", schema: "public", table: "domaska" }, bump)
        .on("postgres_changes", { event: "*", schema: "public", table: "nik_admin" }, bump)
        .subscribe();
    } catch {
      channel = null;
    }

    const poll = setInterval(loadData, 45000);
    const onVisible = () => document.visibilityState === "visible" && loadData();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) supabase.removeChannel(channel);
    };
  }, [backend, hasSession, loadData]);

  /* ---------- Производные данные ---------- */
  const lessons = useMemo(() => mergeLessons(customRows), [customRows]);

  const scheduleByDate = useMemo(() => {
    const m = {};
    for (const r of scheduleRows) (m[r.lesson_date] ||= []).push(r);
    for (const k of Object.keys(m)) m[k].sort((a, b) => a.lesson_no - b.lesson_no);
    return m;
  }, [scheduleRows]);

  const subjectOf = useCallback((title) => resolveSubject(title, lessons), [lessons]);

  const isAdmin = !!session?.is_admin;

  /* ---------- Действия ---------- */
  const need = () => {
    if (!session?.token) throw new Error("Войди в аккаунт");
    return session.token;
  };

  const signUp = useCallback(
    async (name, password) => saveSession(await rpc("cordy_register", { p_name: name, p_password: password })),
    [saveSession]
  );
  const signIn = useCallback(
    async (name, password) => saveSession(await rpc("cordy_login", { p_name: name, p_password: password })),
    [saveSession]
  );

  const changePassword = async (oldPass, newPass) => {
    const data = await rpc("cordy_change_password", { p_token: need(), p_old: oldPass, p_new: newPass });
    saveSession(data);
  };

  const saveDay = async (date, subjects) => {
    await rpc("winchat_save_day", { p_token: need(), p_date: date, p_subjects: subjects });
    await loadData();
  };

  const deleteDay = async (date) => {
    await rpc("winchat_delete_day", { p_token: need(), p_date: date });
    await loadData();
  };

  const addHomework = async ({ date, subject, task }) => {
    await rpc("domaska_add", { p_token: need(), p_date: date, p_subject: subject, p_task: task });
    await loadData();
  };

  const deleteHomework = async (id) => {
    const t = need();
    setHomework((h) => h.filter((x) => x.id !== id));
    try {
      await rpc("domaska_delete", { p_token: t, p_id: id });
    } finally {
      await loadData();
    }
  };

  const clearHomework = async (ids) => {
    const t = need();
    try {
      await Promise.all(ids.map((id) => rpc("domaska_delete", { p_token: t, p_id: id })));
    } finally {
      await loadData();
    }
  };

  const addLesson = async ({ title, color, icon }) => {
    await rpc("nik_add_lesson", { p_token: need(), p_title: title, p_color: color, p_icon: icon });
    await loadData();
  };

  const deleteLesson = async (id) => {
    await rpc("nik_delete_lesson", { p_token: need(), p_id: id });
    await loadData();
  };

  const value = {
    backend,
    recheck,
    session,
    isAdmin,
    signIn,
    signUp,
    signOut,
    changePassword,
    settings,
    updateSettings,
    loaded,
    dataError,
    reload: loadData,
    scheduleRows,
    scheduleByDate,
    homework,
    customRows,
    lessons,
    subjectOf,
    saveDay,
    deleteDay,
    addHomework,
    deleteHomework,
    clearHomework,
    addLesson,
    deleteLesson,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
