import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Gift, MessageCircle, Music, Pause, Play, Sparkles, X } from "lucide-react";
import { Snowflake } from "./NewYearSnow";
import { getThemeById, isNewYearTheme, NEWYEAR_THEME_ID, applyTheme, saveThemeId } from "../lib/themes";
import { navigate } from "../lib/router";
import "./newyear.css";

/* ================= НОВОГОДНЯЯ ПРЕЗЕНТАЦИЯ: «WinChat 2027» =================
   Полноэкранная зимняя сцена поверх Glass:
   — гирлянды с мерцающими лампочками по верхнему краю
   — луна, звёзды, холмы с ёлками и снегопад
   — заголовок «WinChat 2027» с побуквенной анимацией
   — обратный отсчёт карточками, превью чата, фичи темы и мелодии
   Esc / «Выйти» — закрыть без изменений.
   Весь шрифт — Pixel Sans из темы You ("Google Sans WinChat",
   см. .newyear-intro в newyear.css). */

const TITLE = "WinChat 2027";
const NEW_YEAR_DATE = new Date(Date.UTC(2027, 0, 1, 0, 0, 0));

/* ---------- обратный отсчёт до Нового года ---------- */
interface Remaining { days: number; hours: number; mins: number; secs: number; }

function useNewYearCountdown(): Remaining {
  const [remaining, setRemaining] = useState<Remaining>({ days: 0, hours: 0, mins: 0, secs: 0 });
  useEffect(() => {
    const update = () => {
      const diff = NEW_YEAR_DATE.getTime() - Date.now();
      if (diff <= 0) { setRemaining({ days: 0, hours: 0, mins: 0, secs: 0 }); return; }
      setRemaining({
        days: Math.floor(diff / 86_400_000),
        hours: Math.floor(diff / 3_600_000) % 24,
        mins: Math.floor(diff / 60_000) % 60,
        secs: Math.floor(diff / 1_000) % 60,
      });
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);
  return remaining;
}

/* ---------- гирлянда: провисшие провода с лампочками ---------- */
const BULB_COLORS = ["#ffd76a", "#ff7a7a", "#7dd3fc", "#6ee7b7", "#f9a8d4"] as const;
const BULB_CLASS = ["ny-bulb-gold", "ny-bulb-red", "ny-bulb-sky", "ny-bulb-mint", "ny-bulb-pink"] as const;

function quadPoint(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, t: number) {
  const u = 1 - t;
  return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2] as const;
}

function GarlandSwag({ x1, y1, cx, cy, x2, y2, bulbs, offset }: {
  x1: number; y1: number; cx: number; cy: number; x2: number; y2: number; bulbs: number; offset: number;
}) {
  return (
    <g>
      <path d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`} fill="none" stroke="rgba(220,238,255,0.4)" strokeWidth="2" />
      {Array.from({ length: bulbs }, (_, i) => {
        const [x, y] = quadPoint(x1, y1, cx, cy, x2, y2, (i + 1) / (bulbs + 1));
        const idx = (i + offset) % BULB_COLORS.length;
        return (
          <g key={i}>
            <line x1={x} y1={y} x2={x} y2={y + 6} stroke="rgba(220,238,255,0.5)" strokeWidth="1.6" />
            <circle
              cx={x} cy={y + 11} r={5} fill={BULB_COLORS[idx]}
              className={`ny-bulb ${BULB_CLASS[idx]}`}
              style={{ animationDelay: `${(i % 5) * 0.35 + offset * 0.12}s` }}
            />
          </g>
        );
      })}
    </g>
  );
}

function Garland() {
  return (
    <svg className="absolute top-0 left-0 h-[96px] w-full sm:h-[110px]" viewBox="0 0 1440 110" preserveAspectRatio="xMidYMin slice" aria-hidden>
      <GarlandSwag x1={-20} y1={2} cx={240} cy={104} x2={480} y2={2} bulbs={9} offset={0} />
      <GarlandSwag x1={480} y1={2} cx={720} cy={104} x2={960} y2={2} bulbs={9} offset={2} />
      <GarlandSwag x1={960} y1={2} cx={1200} cy={104} x2={1460} y2={2} bulbs={9} offset={4} />
    </svg>
  );
}

/* ---------- ёлка для зимней сцены ---------- */
function Pine({ x, y, s, fill, opacity = 1 }: { x: number; y: number; s: number; fill: string; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill} opacity={opacity}>
      <rect x={-4} y={-10} width={8} height={16} rx={2} />
      <polygon points="0,-96 31,-40 -31,-40" />
      <polygon points="0,-70 38,-12 -38,-12" />
      <polygon points="0,-44 44,18 -44,18" />
    </g>
  );
}

function WinterScene() {
  return (
    <svg className="newyear-hill absolute bottom-0 left-0 h-[280px] w-full sm:h-[340px]" viewBox="0 0 1440 360" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <path d="M0 196 C240 112 480 176 720 134 C960 92 1200 156 1440 104 L1440 360 L0 360 Z" fill="#8fb8e8" opacity="0.5" />
      <Pine x={118} y={178} s={0.72} fill="#2b4c7e" opacity={0.55} />
      <Pine x={205} y={190} s={0.52} fill="#2b4c7e" opacity={0.5} />
      <Pine x={1160} y={172} s={0.66} fill="#2b4c7e" opacity={0.55} />
      <Pine x={1265} y={184} s={0.48} fill="#2b4c7e" opacity={0.5} />
      <path d="M0 252 C260 178 520 238 780 198 C1040 158 1240 226 1440 176 L1440 360 L0 360 Z" fill="#cfe6fb" />
      <Pine x={292} y={236} s={0.8} fill="#1d3d68" opacity={0.75} />
      <Pine x={1085} y={228} s={0.86} fill="#1d3d68" opacity={0.75} />
      <path d="M0 306 C360 264 720 306 1080 278 C1240 266 1370 284 1440 292 L1440 360 L0 360 Z" fill="#eef7ff" />
      <Pine x={96} y={330} s={1.15} fill="#14315c" />
      <Pine x={196} y={342} s={0.82} fill="#14315c" />
      <Pine x={1248} y={332} s={1.22} fill="#14315c" />
      <Pine x={1352} y={344} s={0.88} fill="#14315c" />
      <circle cx={420} cy={318} r={2.4} fill="#ffffff" opacity={0.9} />
      <circle cx={640} cy={332} r={2} fill="#ffffff" opacity={0.8} />
      <circle cx={890} cy={314} r={2.4} fill="#ffffff" opacity={0.9} />
      <circle cx={1040} cy={330} r={2} fill="#ffffff" opacity={0.75} />
    </svg>
  );
}

/* ---------- фичи темы ---------- */
const FEATURES = [
  {
    title: "Чаты со снегом",
    text: "Снегопад поверх интерфейса — каждая переписка как улица в зимнюю ночь.",
    icon: <MessageCircle className="h-5 w-5" />,
  },
  {
    title: "Мелодии Нового года",
    text: "Три колокольчика на чистом WebAudio — послушать можно прямо здесь.",
    icon: <Music className="h-5 w-5" />,
    badge: "3",
  },
  {
    title: "Морозное стекло",
    text: "Liquid Glass, покрытый инеем: глубже тени, холоднее свет, луна под стеклом.",
    icon: <Snowflake variant={0} size={20} />,
  },
] as const;

const CHIPS = ["Снегопад", "Гирлянды", "Луна", "Frosted Glass", "Колокольчики"];

/* ================= главный экран презентации ================= */

export function NewYearIntro() {
  const [open, setOpen] = useState(false);
  const [wasActive, setWasActive] = useState(false);
  const { playingId, toggle, stop } = useBells();
  const countdown = useNewYearCountdown();

  useEffect(() => {
    const trigger = () => {
      setWasActive(isNewYearTheme(localStorage.getItem("winchat_theme_id") || ""));
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { stop(); setOpen(false); }
    };
    window.addEventListener("winchat:newyear-intro", trigger);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("winchat:newyear-intro", trigger);
      window.removeEventListener("keydown", onKey);
    };
  }, [stop]);

  const close = useCallback(() => { stop(); setOpen(false); }, [stop]);

  const activate = useCallback(() => {
    const t = getThemeById(NEWYEAR_THEME_ID);
    if (t) { saveThemeId(t.id); applyTheme(t); }
    stop();
    setOpen(false);
    navigate("/themes/newyear/chat");
  }, [stop]);

  const stars = useMemo(() => Array.from({ length: 80 }, (_, i) => ({
    id: i, left: Math.random() * 100, top: Math.random() * 58,
    size: 1 + Math.random() * 2.2, delay: Math.random() * 3, dur: 2 + Math.random() * 2.5,
  })), [open]);

  const flakes = useMemo(() => Array.from({ length: 56 }, (_, i) => {
    const duration = 5 + Math.random() * 6;
    return {
      id: i, left: Math.random() * 100, size: 6 + Math.random() * 15, duration,
      delay: -Math.random() * duration, sway: -60 + Math.random() * 130,
      variant: Math.floor(Math.random() * 3), opacity: 0.35 + Math.random() * 0.45,
    };
  }), [open]);

  if (!open) return null;

  const theme = getThemeById(NEWYEAR_THEME_ID);
  const units = [
    { value: countdown.days, label: "дней" },
    { value: countdown.hours, label: "часов" },
    { value: countdown.mins, label: "минут" },
    { value: countdown.secs, label: "секунд" },
  ];

  return (
    <div className="newyear-intro fixed inset-0 z-[2147483000] overflow-hidden" role="dialog" aria-modal="true" aria-label="Новогодняя тема WinChat 2027">
      {/* --- сцена: звёзды, луна, гирлянды, холмы, снег --- */}
      <div className="absolute inset-0" aria-hidden>
        {stars.map((s) => (
          <span key={s.id} className="newyear-star absolute rounded-full bg-white" style={{
            left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size,
            animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s`,
          }} />
        ))}
      </div>

      <div className="newyear-moon absolute top-[3%] right-[5%] sm:right-[8%]" aria-hidden>
        <div className="ny-moon-halo" />
        <svg viewBox="0 0 100 100" className="relative h-[96px] w-[96px] sm:h-[132px] sm:w-[132px]">
          <circle cx="50" cy="50" r="42" fill="#fdf6d8" />
          <circle cx="34" cy="40" r="7" fill="#efe3b8" opacity="0.85" />
          <circle cx="63" cy="58" r="5" fill="#efe3b8" opacity="0.75" />
          <circle cx="57" cy="32" r="4" fill="#efe3b8" opacity="0.65" />
          <circle cx="44" cy="66" r="3.2" fill="#efe3b8" opacity="0.55" />
        </svg>
      </div>

      <Garland />
      <WinterScene />

      <div className="absolute inset-0" aria-hidden>
        {flakes.map((f) => (
          <span key={f.id} className="newyear-intro-flake" style={{
            left: `${f.left}%`, color: "#ffffff", animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`,
            "--sway": `${f.sway}px`, "--flake-opacity": f.opacity,
          } as React.CSSProperties}>
            <Snowflake variant={f.variant} size={f.size} />
          </span>
        ))}
      </div>

      <div className="ny-frost absolute inset-0" aria-hidden />

      {/* --- контент: центрированная колонка --- */}
      <div className="ny-content absolute inset-0 z-10 overflow-y-auto px-4 pt-[11vh] pb-[150px] sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          {/* заголовок */}
          <div className="flex flex-col items-center text-center">
            <span className="ny-badge ny-rise" style={{ animationDelay: "0.05s" }}>
              <Snowflake variant={1} size={14} aria-hidden /> Новогодняя тема
            </span>
            <h1 className="ny-title" aria-label={TITLE}>
              {TITLE.split("").map((ch, i) => (
                <span key={i} aria-hidden className="newyear-title-letter" style={{ animationDelay: `${0.3 + i * 0.06}s` }}>
                  {ch === " " ? "\u00A0" : ch}
                </span>
              ))}
            </h1>
            <p className="ny-rise mt-3 max-w-xl text-[14px] leading-relaxed font-medium text-sky-100/85 sm:text-[15px]" style={{ animationDelay: "1s" }}>
              {theme?.description}. Нажмите «Активировать тему» — и каждый чат станет заснеженной улицей под луной.
            </p>
          </div>

          {/* обратный отсчёт карточками */}
          <section className="ny-rise mt-9" style={{ animationDelay: "1.25s" }} aria-label="Обратный отсчёт до Нового года">
            <div className="mx-auto grid max-w-[560px] grid-cols-4 gap-2 sm:gap-3">
              {units.map((u) => (
                <div key={u.label} className="ny-count-card">
                  <p className="ny-count-value">{String(u.value).padStart(2, "0")}</p>
                  <p className="ny-count-label">{u.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-center text-[11px] font-bold tracking-[0.22em] text-amber-200/80 uppercase">
              до Нового года · 1 января 2027
            </p>
          </section>

          {/* превью чата в новогодней теме */}
          <section className="ny-panel ny-rise mt-8" style={{ animationDelay: "1.6s" }} aria-label="Предпросмотр чата в новогодней теме">
            <div className="flex items-center gap-3.5 px-5 pt-5 pb-4">
              <div className="ny-logo-wrap" aria-hidden>
                <img src="/logo.jpg" alt="" className="ny-logo-img" />
                <svg viewBox="0 0 64 48" className="ny-logo-hat">
                  <path d="M8 34 C20 10 38 2 52 6 L50 16 C38 13 26 20 20 36 Z" fill="#dc2626" />
                  <path d="M8 34 C20 10 38 2 52 6 L51 12 C37 8 24 17 17 34 Z" fill="rgba(255,255,255,0.32)" />
                  <rect x="4" y="32" width="26" height="9" rx="4.5" fill="#ffffff" />
                  <circle cx="53" cy="11" r="6.5" fill="#ffffff" />
                  <circle cx="53" cy="11" r="6.5" fill="none" stroke="#e2e8f0" strokeWidth="1" />
                </svg>
              </div>
              <div className="min-w-0 text-left">
                <p className="truncate text-[17px] font-extrabold text-white">WinChat</p>
                <p className="text-[12.5px] font-semibold text-sky-200">С Новым годом!</p>
              </div>
              <Sparkles className="ml-auto h-5 w-5 shrink-0 text-amber-300" aria-hidden />
            </div>
            <div className="space-y-2.5 px-5 pb-5">
              <div className="ny-bubble-other">
                С Новым годом! Смотри, как переоделись чаты
                <span className="ny-bubble-time">23:59</span>
              </div>
              <div className="ny-bubble-own">
                Вау, снег и луна под стеклом. Включаю тему
                <span className="ny-bubble-time ny-bubble-time-own">00:00</span>
              </div>
              <div className="ny-composer-mock" aria-hidden>
                <span>Сообщение…</span>
                <Snowflake variant={1} size={16} />
              </div>
            </div>
          </section>

          {/* фичи */}
          <div className="mt-4 grid gap-3 min-[640px]:grid-cols-3">
            {FEATURES.map((f, i) => (
              <section key={f.title} className="ny-panel ny-feature ny-rise" style={{ animationDelay: `${1.9 + i * 0.25}s` }} aria-label={f.title}>
                <span className="ny-menu-icon relative">
                  {f.icon}
                  {"badge" in f && f.badge && <span className="ny-menu-badge absolute -top-2 -right-2 ml-0">{f.badge}</span>}
                </span>
                <p className="mt-3 text-[14.5px] font-extrabold text-white">{f.title}</p>
                <p className="mt-1 text-[12.5px] leading-relaxed font-medium text-sky-100/75">{f.text}</p>
              </section>
            ))}
          </div>

          {/* мелодии */}
          <section className="ny-panel ny-rise mt-4 px-5 py-4 text-left" style={{ animationDelay: "2.7s" }} aria-label="Новогодние мелодии">
            <p className="mb-1 flex items-center gap-2 text-[13px] font-extrabold tracking-wide text-white uppercase">
              <Music className="h-4 w-4 text-sky-300" /> Новогодние мелодии
            </p>
            <p className="mb-3 text-[12px] font-medium text-sky-200/80">Колокольчики — нажмите play, чтобы послушать</p>
            {MELODIES.map((m) => {
              const playing = playingId === m.id;
              return (
                <div key={m.id} className={`ny-melody ${playing ? "is-playing" : ""}`}>
                  <button type="button" className="ny-melody-btn" onClick={() => toggle(m)} aria-label={playing ? `Остановить: ${m.title}` : `Слушать: ${m.title}`}>
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
                  </button>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold text-white">{m.title}</span>
                    <span className="block text-[11px] font-medium text-sky-200/75">{m.sub}</span>
                  </span>
                  <span className="ny-eq" aria-hidden>
                    <i /><i /><i /><i />
                  </span>
                </div>
              );
            })}
          </section>

          {/* о теме */}
          <section className="ny-panel ny-rise mt-4 px-5 py-4 text-left" style={{ animationDelay: "3s" }} aria-label="О новогодней теме">
            <p className="mb-1.5 flex items-center gap-2 text-[13px] font-extrabold tracking-wide text-white uppercase">
              <Gift className="h-4 w-4 text-sky-300" /> Тема «Новогодняя»
            </p>
            <p className="text-[13.5px] leading-relaxed font-medium text-sky-100/90">
              Зимняя ночь, падающие SVG-снежинки, гирлянды и стеклянные кнопки превращают каждый чат
              в заснеженную улицу под луной — а мелодии выше можно слушать прямо здесь, перед активацией.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {CHIPS.map((c) => (
                <span key={c} className="ny-chip">{c}</span>
              ))}
            </div>
          </section>

          <p className="ny-rise mt-6 flex items-center justify-center gap-1 text-center text-[12px] font-semibold text-sky-200/70" style={{ animationDelay: "3.2s" }}>
            Тема уже в списке — активируйте её кнопкой внизу <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </p>
        </div>
      </div>

      {/* нижняя панель с кнопками */}
      <div className="ny-actions">
        <div className="mx-auto flex w-full max-w-3xl gap-3 px-4 sm:gap-4 sm:px-6">
          <button type="button" className="ny-btn ny-btn-exit" onClick={close} aria-label="Выйти из презентации">
            <X className="h-[18px] w-[18px]" /> Выйти
          </button>
          <button type="button" className="ny-btn ny-btn-activate" onClick={activate} disabled={wasActive}>
            {wasActive ? <Check className="h-[18px] w-[18px]" /> : <Snowflake variant={1} size={18} />}
            <span>{wasActive ? "Тема уже активирована" : "Активировать тему"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ================= колокольчики (WebAudio) ================= */

const NOTE_BASE: Record<string, number> = {
  C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0, B: 493.88,
};

function noteFreq(name: string): number {
  const m = name.match(/^([A-G])(\d)$/);
  if (!m) return 0;
  return NOTE_BASE[m[1]] * Math.pow(2, Number(m[2]) - 4);
}

function useBells() {
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const timersRef = useRef<number[]>([]);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const stop = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    try { masterRef.current?.disconnect(); } catch { /* no-op */ }
    masterRef.current = null;
    setPlayingId(null);
  }, []);

  const toggle = useCallback((melody: (typeof MELODIES)[number]) => {
    if (playingId === melody.id) { stop(); return; }
    stop();
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext });
    if (!Ctx) return;
    const ctx = ctxRef.current ?? new Ctx();
    ctxRef.current = ctx;
    void ctx.resume().catch(() => undefined);
    const master = ctx.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.08);
    master.connect(ctx.destination);
    masterRef.current = master;
    setPlayingId(melody.id);

    const bell = (freq: number, at: number, dur: number) => {
      for (const [mult, amp] of [[1, 1], [2.76, 0.35], [5.4, 0.12]] as const) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq * mult;
        const peak = 0.5 * amp;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(peak, at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.5, dur * 1.8));
        osc.connect(g).connect(master);
        osc.start(at);
        osc.stop(at + Math.max(0.6, dur * 1.8) + 0.05);
      }
    };

    let t = ctx.currentTime + 0.06;
    let total = 0;
    for (const [name, beats] of melody.notes) {
      const f = noteFreq(name);
      const dur = beats * melody.tempo;
      if (f) bell(f, t, dur);
      t += dur;
      total += dur;
    }
    timersRef.current.push(window.setTimeout(() => stop(), (total + 1.2) * 1000));
  }, [playingId, stop]);

  useEffect(() => () => { timersRef.current.forEach((t) => window.clearTimeout(t)); }, []);
  return { playingId, toggle, stop };
}

/* ---------- мелодии ---------- */
const MELODIES: { id: string; title: string; sub: string; tempo: number; notes: [string, number][] }[] = [
  { id: "jingle", title: "Jingle Bells", sub: "хоровод у ёлки", tempo: 0.42,
    notes: [["E5",1],["E5",1],["E5",2],["E5",1],["E5",1],["E5",2],["E5",1],["G5",1],["C5",1.5],["D5",0.5],["E5",4],
      ["F5",1],["F5",1],["F5",1.5],["F5",0.5],["F5",1],["E5",1],["E5",1],["E5",0.5],["E5",0.5],["E5",1],["G5",1],["G5",1],["E5",1],["D5",2],["F5",1],["D5",2],["G5",2],
    ],
  },
  /* По схеме «В лесу родилась ёлочка» (JLiza.ru): 1=до, 2=ре, 4=фа, 5=соль,
     6=ля, 6|7 — ля→си быстрым переходом, 1↑ — до октавой выше. Здесь до=C5. */
  { id: "yolka", title: "В лесу родилась ёлочка", sub: "наша ёлка, малышка", tempo: 0.42,
    notes: [
      // В лесу родилась ёлочка: до ля ля соль ля фа до до
      ["C5",1],["A4",1],["A4",1],["G4",1],["A4",2],["F4",1],["C5",1],["C5",2],
      // В лесу она росла: до ля ля ля→си соль до↑
      ["C5",1],["A4",1],["A4",1],["A4",0.5],["B4",0.5],["G4",1],["C5",2],
      // Зимой и летом стройная: до↑ ре ре ля→си ля→си ля соль фа
      ["C5",1],["D5",1],["D5",1],["A4",0.5],["B4",0.5],["A4",0.5],["B4",0.5],["A4",1],["G4",1],["F4",2],
      // Зелёная была: фа ля ля соль ля фа
      ["F4",1],["A4",1],["A4",1],["G4",1],["A4",1],["F4",3],
    ],
  },
  { id: "carol", title: "Carol of the Bells", sub: "зимний перезвон", tempo: 0.36,
    notes: [["G4",0.75],["A4",0.75],["G4",0.75],["E4",1.5],
      ["G4",0.75],["A4",0.75],["G4",0.75],["E4",1.5],
      ["G4",0.75],["B4",0.75],["G4",0.75],["E4",1.5],
      ["G4",0.75],["A4",0.75],["G4",0.75],["E4",1.5],
      ["D5",0.75],["D5",0.75],["D5",0.75],["B4",1.5],
      ["D5",0.75],["D5",0.75],["D5",0.75],["B4",1.5],
    ],
  },
];
