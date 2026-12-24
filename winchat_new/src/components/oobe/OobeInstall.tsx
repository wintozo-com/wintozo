import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  Mic,
  ShieldAlert,
  Video,
  Volume2,
} from "lucide-react";
import { api, uploadFile } from "@/lib/api";
import { squareAvatar } from "@/lib/media";
import { SEEDS, resolveMode, useTheme } from "@/lib/theme";
import { setTheme } from "@/lib/theme";
import type { MeDTO } from "@/lib/types";
import { APP_VERSION } from "@/lib/version";
import { cn, copyText } from "@/lib/utils";
import Avatar from "../Avatar";
import { Spinner, Switch, useToast } from "../ui";
import { AppearancePicker, DoneBurst, FEATURES, FeatureCard, HeroLogo, OobeShell } from "./OobeShared";

type Perm = "unknown" | "granted" | "denied" | "unsupported";
type PermName = "notifications" | "microphone" | "camera";

async function queryPerm(name: PermName): Promise<Perm> {
  if (name === "notifications") {
    if (typeof Notification === "undefined") return "unsupported";
    return Notification.permission === "granted" ? "granted" : Notification.permission === "denied" ? "denied" : "unknown";
  }
  if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
  try {
    const r = await navigator.permissions.query({ name: name as PermissionName });
    return r.state === "granted" ? "granted" : r.state === "denied" ? "denied" : "unknown";
  } catch {
    return "unknown";
  }
}

async function requestPerm(name: PermName): Promise<Perm> {
  try {
    if (name === "notifications") {
      const r = await Notification.requestPermission();
      return r === "granted" ? "granted" : r === "denied" ? "denied" : "unknown";
    }
    const s = await navigator.mediaDevices.getUserMedia(name === "microphone" ? { audio: true } : { video: true });
    s.getTracks().forEach((t) => t.stop());
    return "granted";
  } catch {
    return "denied";
  }
}

const TOTAL = 7;

export default function OobeInstall({
  me,
  onMe,
  onDone,
}: {
  me: MeDTO;
  onMe: (m: MeDTO) => void;
  onDone: (version: string) => void | Promise<void>;
}) {
  const toast = useToast();
  const theme = useTheme();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [finishing, setFinishing] = useState(false);

  // профиль
  const [nickname, setNickname] = useState(me.nickname);
  const [bio, setBio] = useState(me.bio ?? "");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // разрешения
  const [perms, setPerms] = useState<Record<PermName, Perm>>({ notifications: "unknown", microphone: "unknown", camera: "unknown" });

  // WinPass
  const [winpass, setWinpass] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const go = useCallback((n: number) => {
    setStep((cur) => {
      setDir(n >= cur ? 1 : -1);
      return n;
    });
  }, []);

  useEffect(() => {
    void Promise.all((["notifications", "microphone", "camera"] as PermName[]).map(async (k) => [k, await queryPerm(k)] as const)).then((r) =>
      setPerms(Object.fromEntries(r) as Record<PermName, Perm>),
    );
    api<{ winpass: string }>("/api/auth/security")
      .then((r) => setWinpass(r.winpass))
      .catch(() => undefined);
  }, []);

  async function pickAvatar(f: File | undefined) {
    if (!f) return;
    setAvatarBusy(true);
    try {
      const blob = await squareAvatar(f);
      const up = await uploadFile(blob, "avatar.jpg");
      const r = await api<{ user: MeDTO }>("/api/auth/me", { method: "PATCH", body: { avatarMediaId: up.id } });
      onMe(r.user);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function saveProfile() {
    const nick = nickname.trim();
    if (nick === me.nickname && (bio.trim() || "") === (me.bio ?? "")) return go(4);
    setSaving(true);
    try {
      const r = await api<{ user: MeDTO }>("/api/auth/me", { method: "PATCH", body: { nickname: nick, bio } });
      onMe(r.user);
      go(4);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function ask(name: PermName) {
    const r = await requestPerm(name);
    setPerms((p) => ({ ...p, [name]: r }));
    if (r === "denied") toast("Доступ отклонён — его можно включить позже в настройках браузера", "info");
  }

  function downloadWinpass() {
    if (!winpass) return;
    const blob = new Blob([`WinChat WinPass\nАккаунт: @${me.username}\nКлюч: ${winpass}\n\nХраните ключ в безопасном месте. С его помощью можно войти без пароля.\n`], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `winpass-${me.username}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
    setSaved(true);
  }

  async function finish() {
    setFinishing(true);
    await onDone(APP_VERSION);
  }

  const seed = SEEDS.find((s) => s.id === theme.seed)?.name ?? "Glass";
  const modeLabel = theme.appearance === "system" ? "Системная" : resolveMode(theme) === "dark" ? "Тёмная" : "Светлая";
  const backdropLabel = { orbs: "Пульсирующие орбы", aurora: "Аврора", grid: "Сетка", plain: "Без фона" }[theme.backdrop];

  const common = { kind: "install" as const, step, total: TOTAL, dir };

  /* 0 · Приветствие */
  if (step === 0) {
    return (
      <OobeShell {...common} bare hideNav>
        <div className="oobe-hero">
          <HeroLogo />
          <span className="wc-pill hello">
            <Avatar name={me.nickname} src={me.avatarUrl} size={22} /> {me.nickname}
          </span>
          <h1 className="oobe-title">
            Добро пожаловать
            <br />
            <span className="grad">в WinChat</span>
          </h1>
          <p className="oobe-lead">Давайте настроим мессенджер под вас: стиль, профиль и разрешения. Это займёт около минуты.</p>
          <button className="wc-btn primary lg oobe-cta" onClick={() => go(1)}>
            Начать настройку <ArrowRight size={18} />
          </button>
        </div>
      </OobeShell>
    );
  }

  /* 1 · Оформление */
  if (step === 1) {
    return (
      <OobeShell {...common} onBack={() => go(0)} onNext={() => go(2)}>
        <div className="oobe-head-block">
          <h2 className="oobe-h2">Выберите свой стиль</h2>
          <p className="oobe-sub">Изменения применяются сразу — посмотрите на фон за окном. Всё можно поменять позже в настройках.</p>
        </div>
        <AppearancePicker />
      </OobeShell>
    );
  }

  /* 2 · Родные функции */
  if (step === 2) {
    return (
      <OobeShell {...common} onBack={() => go(1)} onNext={() => go(3)}>
        <div className="oobe-head-block">
          <h2 className="oobe-h2">Всё нужное — уже внутри</h2>
          <p className="oobe-sub">Родные функции WinChat работают сразу, без плагинов и сторонних приложений.</p>
        </div>
        <div className="oobe-features">
          {FEATURES.map((f, i) => (
            <FeatureCard key={f.title} f={f} i={i} />
          ))}
        </div>
      </OobeShell>
    );
  }

  /* 3 · Профиль */
  if (step === 3) {
    return (
      <OobeShell {...common} onBack={() => go(2)} onNext={saveProfile} nextBusy={saving} nextDisabled={nickname.trim().length < 1} onSkip={() => go(4)}>
        <div className="oobe-head-block">
          <h2 className="oobe-h2">Расскажите о себе</h2>
          <p className="oobe-sub">Так вас увидят собеседники. Аватар и описание — по желанию.</p>
        </div>
        <div className="oobe-profile">
          <button className="oobe-avatar" onClick={() => fileRef.current?.click()} aria-label="Загрузить аватар">
            <span className="halo" />
            <Avatar name={nickname || me.nickname} src={me.avatarUrl} size={132} />
            <span className="cam">{avatarBusy ? <Spinner /> : <Camera size={20} />}</span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pickAvatar(e.target.files?.[0])} />
          <div className="oobe-profile-form">
            <div>
              <label className="wc-label">Имя</label>
              <input className="wc-input" value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={40} />
            </div>
            <div>
              <label className="wc-label">Имя пользователя</label>
              <input className="wc-input" value={`@${me.username}`} disabled />
            </div>
            <div>
              <label className="wc-label">О себе</label>
              <textarea className="wc-input" rows={3} maxLength={200} placeholder="Пара слов о вас" value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
          </div>
        </div>
      </OobeShell>
    );
  }

  /* 4 · Разрешения */
  if (step === 4) {
    const rows: { name: PermName; icon: typeof Bell; title: string; text: string }[] = [
      { name: "notifications", icon: Bell, title: "Уведомления", text: "Узнавайте о новых сообщениях, даже когда вкладка свёрнута." },
      { name: "microphone", icon: Mic, title: "Микрофон", text: "Нужен для голосовых сообщений и звонков." },
      { name: "camera", icon: Video, title: "Камера", text: "Нужна для видеозвонков." },
    ];
    return (
      <OobeShell {...common} onBack={() => go(3)} onNext={() => go(5)} onSkip={() => go(5)}>
        <div className="oobe-head-block">
          <h2 className="oobe-h2">Разрешения</h2>
          <p className="oobe-sub">Включите то, чем планируете пользоваться. Доступ запрашивается один раз.</p>
        </div>
        <div className="oobe-perms">
          {rows.map((r, i) => {
            const st = perms[r.name];
            return (
              <div key={r.name} className="oobe-perm" style={{ animationDelay: `${0.06 + i * 0.07}s` }}>
                <span className="ico">
                  <r.icon size={22} />
                </span>
                <div className="txt">
                  <h5>{r.title}</h5>
                  <p>{r.text}</p>
                </div>
                {st === "granted" ? (
                  <span className="chip ok">
                    <CheckCircle2 size={15} /> Разрешено
                  </span>
                ) : st === "unsupported" ? (
                  <span className="chip">Недоступно</span>
                ) : (
                  <button className={cn("wc-btn sm", st === "denied" ? "" : "primary")} onClick={() => void ask(r.name)}>
                    {st === "denied" ? "Повторить" : "Разрешить"}
                  </button>
                )}
              </div>
            );
          })}
          <div className="oobe-perm" style={{ animationDelay: "0.27s" }}>
            <span className="ico">
              <Volume2 size={22} />
            </span>
            <div className="txt">
              <h5>Звуки интерфейса</h5>
              <p>Мелодии сообщений и звонков, синтезируются в приложении.</p>
            </div>
            <Switch checked={theme.sounds} onChange={(v) => setTheme({ sounds: v })} label="Звуки" />
          </div>
        </div>
      </OobeShell>
    );
  }

  /* 5 · WinPass */
  if (step === 5) {
    const groups = (winpass ?? "WC-••••-••••-••••-••••").split("-");
    return (
      <OobeShell {...common} onBack={() => go(4)} onNext={() => go(6)} nextDisabled={!saved}>
        <div className="oobe-head-block">
          <h2 className="oobe-h2">Ваш ключ WinPass</h2>
          <p className="oobe-sub">Это единственный способ восстановить доступ, если вы забудете пароль. Сохраните его в надёжном месте.</p>
        </div>
        <div className="oobe-winpass">
          <div className="key">
            <span className="glow" />
            {groups.map((g, i) => (
              <span key={i} className={cn("grp", i === 0 && "pre")}>
                {g}
              </span>
            ))}
          </div>
          <div className="actions">
            <button
              className="wc-btn"
              onClick={() => {
                if (winpass) void copyText(winpass).then(() => toast("WinPass скопирован", "success"));
              }}
              disabled={!winpass}
            >
              <Copy size={17} /> Скопировать
            </button>
            <button className="wc-btn" onClick={downloadWinpass} disabled={!winpass}>
              <Download size={17} /> Скачать .txt
            </button>
          </div>
          <div className="warn">
            <ShieldAlert size={20} />
            <span>Никому не показывайте WinPass: тот, у кого он есть, может войти в ваш аккаунт.</span>
          </div>
          <label className="oobe-check">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            <i />
            <span>Я сохранил(а) свой WinPass</span>
          </label>
        </div>
      </OobeShell>
    );
  }

  /* 6 · Готово */
  return (
    <OobeShell {...common} bare onBack={() => go(5)} onNext={finish} nextLabel="Открыть WinChat" nextBusy={finishing}>
      <div className="oobe-hero done">
        <DoneBurst />
        <h1 className="oobe-title">
          Всё готово,
          <br />
          <span className="grad">{me.nickname.split(" ")[0]}</span>
        </h1>
        <p className="oobe-lead">WinChat настроен. Вас уже ждут приветствие от команды и канал с новостями.</p>
        <div className="oobe-summary">
          <span className="wc-pill">Тема: {modeLabel}</span>
          <span className="wc-pill">Акцент: {seed}</span>
          <span className="wc-pill">Фон: {backdropLabel}</span>
        </div>
      </div>
    </OobeShell>
  );
}
