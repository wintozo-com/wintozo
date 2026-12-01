import { useApp } from "../context/AppContext";
import { LogoMark, SetupArt } from "../components/Art";
import Icon from "../components/Icons";
import SqlPanel from "../components/SqlPanel";

export function Splash() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5">
      <div className="anim-float">
        <LogoMark size={92} />
      </div>
      <div className="flex items-center gap-2 text-sm font-extrabold text-soft">
        <Icon name="refresh" size={18} className="anim-spin" /> Подключаемся к серверу
      </div>
    </div>
  );
}

const STEPS = [
  "Открой свой проект на supabase.com и зайди в раздел SQL Editor",
  "Нажми «Скопировать SQL» и вставь код в новый запрос",
  "Нажми Run, а потом вернись сюда и нажми «Проверить снова»",
];

/* Экран, который показывается, пока сервер не готов */
export default function SetupScreen() {
  const { backend, recheck } = useApp();

  if (backend === "checking") return <Splash />;

  if (backend === "offline") {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[460px] flex-col items-center justify-center px-6 text-center">
        <div className="anim-pop flex h-24 w-24 items-center justify-center rounded-[32px] bg-surface text-a1" style={{ boxShadow: "var(--shadow-card)" }}>
          <Icon name="wifiOff" size={44} />
        </div>
        <h1 className="anim-rise mt-6 font-display text-2xl font-bold">Нет связи</h1>
        <p className="anim-rise mt-2 text-soft" style={{ "--d": "80ms" }}>
          Не получается достучаться до сервера. Проверь интернет и попробуй ещё раз.
        </p>
        <button onClick={recheck} className="btn-primary anim-rise mt-7" style={{ "--d": "160ms" }}>
          <Icon name="refresh" size={20} /> Повторить
        </button>
      </div>
    );
  }

  const isError = backend === "error";

  return (
    <div className="mx-auto min-h-dvh max-w-[460px] px-5 pt-10 pb-12">
      <div className="anim-rise text-center">
        <SetupArt className="mx-auto w-52" />
        <h1 className="mt-2 font-display text-2xl leading-tight font-bold">
          {isError ? "Сервер ответил ошибкой" : "Осталось настроить базу"}
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-soft">
          {isError
            ? "Скорее всего, SQL выполнился не полностью. Запусти его ещё раз - повторный запуск безопасен."
            : "Приложение подключилось к Supabase, но в нём ещё нет таблиц для расписания, домашки и чата."}
        </p>
      </div>

      <ol className="anim-rise card mt-6 space-y-4 p-5" style={{ "--d": "100ms" }}>
        {STEPS.map((s, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="grad-accent flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold text-white">
              {i + 1}
            </span>
            <span className="pt-1 text-[0.95rem] font-bold text-ink">{s}</span>
          </li>
        ))}
      </ol>

      <div className="anim-rise card mt-4 p-5" style={{ "--d": "180ms" }}>
        <div className="mb-3 flex items-center gap-2 font-display text-sm font-bold">
          <Icon name="database" size={20} className="text-a1" /> SQL для базы данных
        </div>
        <SqlPanel collapsed />
      </div>

      <button onClick={recheck} className="btn-primary anim-rise mt-5 w-full" style={{ "--d": "240ms" }}>
        <Icon name="refresh" size={20} /> Проверить снова
      </button>
      <p className="mt-4 text-center text-xs font-bold text-faint">
        Первым зарегистрируйся под именем «Никита» - этот аккаунт станет админом.
      </p>
    </div>
  );
}
