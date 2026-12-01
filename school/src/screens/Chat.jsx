import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../context/AppContext";
import { supabase, rpc, humanError } from "../lib/supabase";
import Icon from "../components/Icons";
import { Avatar } from "../components/SubjectBadge";
import { EmptyArt } from "../components/Art";
import { toast } from "../components/Toast";
import { dayKeyOfTs, formatTime, plural, prettyDate, relativeLabel } from "../lib/dates";

const isNikita = (name) => String(name || "").trim().toLowerCase() === "никита";

export default function Chat() {
  const { session, isAdmin } = useApp();
  const [msgs, setMsgs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [active, setActive] = useState(null);
  const stick = useRef(true);
  const firstScroll = useRef(true);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("cordy_messeges")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150);
    if (err) {
      setError(humanError(err));
      return;
    }
    setError("");
    setMsgs((data || []).slice().reverse());
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
    const poll = setInterval(load, 4000);
    let channel = null;
    try {
      channel = supabase
        .channel(`cordy-chat-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "cordy_messeges" }, load)
        .subscribe();
    } catch {
      channel = null;
    }
    return () => {
      clearInterval(poll);
      if (channel) supabase.removeChannel(channel);
    };
  }, [load]);

  // «Приклеиваемся» к низу, только если пользователь и так внизу
  useEffect(() => {
    const onScroll = () => {
      stick.current = window.innerHeight + window.scrollY >= document.body.scrollHeight - 180;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (stick.current || firstScroll.current) {
      window.scrollTo({ top: document.body.scrollHeight, behavior: firstScroll.current ? "auto" : "smooth" });
      firstScroll.current = false;
    }
  }, [msgs, loaded]);

  const send = async (e) => {
    e?.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await rpc("cordy_send_message", { p_token: session.token, p_body: body });
      setText("");
      stick.current = true;
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const remove = async (m) => {
    try {
      setMsgs((list) => list.filter((x) => x.id !== m.id));
      setActive(null);
      await rpc("cordy_delete_message", { p_token: session.token, p_id: m.id });
    } catch (err) {
      toast.error(err.message);
    } finally {
      load();
    }
  };

  // Разметка: разделители дней и группировка сообщений подряд
  const items = useMemo(() => {
    const out = [];
    let prev = null;
    for (const m of msgs) {
      const day = dayKeyOfTs(m.created_at);
      if (!prev || dayKeyOfTs(prev.created_at) !== day) out.push({ type: "day", key: `d-${day}`, day });
      const sameAuthor =
        prev &&
        dayKeyOfTs(prev.created_at) === day &&
        prev.account_id === m.account_id &&
        prev.author_name === m.author_name &&
        new Date(m.created_at) - new Date(prev.created_at) < 5 * 60 * 1000;
      out.push({ type: "msg", key: m.id, m, grouped: !!sameAuthor });
      prev = m;
    }
    return out;
  }, [msgs]);

  return (
    <div className="pb-56">
      <header className="px-5 pt-6">
        <p className="text-sm font-bold text-soft">Общий разговор</p>
        <div className="flex items-end justify-between gap-3">
          <h1 className="font-display text-[1.9rem] leading-tight font-extrabold">
            <span className="text-grad">Чат класса</span>
          </h1>
          <span className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs font-extrabold text-soft" style={{ boxShadow: "var(--shadow-card)" }}>
            <span className="h-2 w-2 animate-pulse rounded-full bg-ok" /> онлайн
          </span>
        </div>
      </header>

      <div className="mt-5 px-4">
        {error ? (
          <div className="card flex flex-col items-center gap-3 p-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger/10 text-danger">
              <Icon name="wifiOff" size={28} />
            </span>
            <p className="text-sm font-bold text-soft">{error}</p>
            <button onClick={load} className="btn-soft">
              <Icon name="refresh" size={18} /> Повторить
            </button>
          </div>
        ) : !loaded ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={`skeleton h-14 ${i % 2 ? "ml-auto w-2/3" : "w-3/4"}`} />
            ))}
          </div>
        ) : msgs.length === 0 ? (
          <div className="card anim-rise px-6 py-8 text-center">
            <EmptyArt className="mx-auto w-44" />
            <h4 className="font-display text-lg font-bold">Здесь пока тихо</h4>
            <p className="mx-auto mt-1 max-w-xs text-sm font-semibold text-soft">Напиши первое сообщение и поздоровайся с классом.</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {items.map((it) => {
              if (it.type === "day") {
                const rel = relativeLabel(it.day);
                const label = ["Сегодня", "Вчера"].includes(rel) ? rel : prettyDate(it.day);
                return (
                  <div key={it.key} className="flex justify-center py-3">
                    <span className="rounded-full bg-surface px-3.5 py-1 text-xs font-extrabold text-soft" style={{ boxShadow: "var(--shadow-card)" }}>
                      {label}
                    </span>
                  </div>
                );
              }
              const m = it.m;
              const mine = m.account_id === session.id;
              const canDelete = isAdmin || mine;
              const open = active === m.id;
              return (
                <div key={it.key} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""} ${it.grouped ? "" : "mt-2.5"}`}>
                  {mine ? null : it.grouped ? (
                    <span className="w-8 shrink-0" />
                  ) : (
                    <Avatar name={m.author_name} size={32} />
                  )}
                  <div className={`flex max-w-[78%] flex-col ${mine ? "items-end" : "items-start"}`}>
                    {!mine && !it.grouped ? (
                      <span className="mb-1 ml-1 flex items-center gap-1 text-xs font-extrabold text-soft">
                        {m.author_name}
                        {isNikita(m.author_name) ? (
                          <span className="grad-accent inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] text-white">
                            <Icon name="shield" size={10} stroke={2.6} /> админ
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                    <button
                      onClick={() => setActive(open ? null : m.id)}
                      className={`anim-rise px-4 py-2.5 text-left text-[0.95rem] leading-snug font-semibold break-words whitespace-pre-wrap ${
                        mine ? "grad-accent rounded-[22px] rounded-br-md text-white" : "card !rounded-[22px] !rounded-bl-md text-ink"
                      }`}
                      style={mine ? { boxShadow: "0 12px 22px -14px color-mix(in srgb, var(--a1) 90%, transparent)" } : undefined}
                    >
                      {m.body}
                      <span className={`ml-2 inline-block translate-y-0.5 text-[10px] font-bold ${mine ? "text-white/70" : "text-faint"}`}>
                        {formatTime(m.created_at)}
                      </span>
                    </button>
                    {open && canDelete ? (
                      <button
                        onClick={() => remove(m)}
                        className="anim-pop mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-danger/10 px-3 py-1.5 text-xs font-extrabold text-danger"
                      >
                        <Icon name="trash" size={14} /> Удалить
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {loaded && msgs.length > 0 ? (
          <p className="mt-6 text-center text-xs font-bold text-faint">
            {msgs.length} {plural(msgs.length, "сообщение", "сообщения", "сообщений")}
          </p>
        ) : null}
      </div>

      {/* Поле ввода */}
      <form
        onSubmit={send}
        className="pointer-events-none fixed inset-x-0 bottom-[102px] z-30 flex justify-center px-4"
      >
        <div
          className="glass pointer-events-auto flex w-full max-w-[430px] items-center gap-2 rounded-[26px] border border-line p-2 pl-4"
          style={{ boxShadow: "var(--shadow-pop)" }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Напиши сообщение..."
            maxLength={500}
            className="min-w-0 flex-1 bg-transparent py-2 font-bold text-ink outline-none placeholder:font-semibold placeholder:text-faint"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            aria-label="Отправить"
            className="btn-primary tap !h-12 !w-12 !rounded-[20px] !p-0"
          >
            {sending ? <Icon name="refresh" size={20} className="anim-spin" /> : <Icon name="send" size={21} stroke={2.2} />}
          </button>
        </div>
      </form>
    </div>
  );
}
