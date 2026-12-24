import { useEffect, useRef, useState } from "react";
import { Bell, BellRing, Camera, Check, Copy, Eye, EyeOff, Info, KeyRound, LogOut, Palette, RefreshCw, Rocket, Shield, Sparkles, Trash2, UserRound, Volume2 } from "lucide-react";
import { api, uploadFile } from "@/lib/api";
import { squareAvatar } from "@/lib/media";
import { playMessage } from "@/lib/sounds";
import { setTheme, useTheme, type Shape } from "@/lib/theme";
import { navigate } from "@/lib/router";
import type { MeDTO } from "@/lib/types";
import { APP_CODENAME, APP_VERSION, CHANGELOG } from "@/lib/version";
import { cn, copyText } from "@/lib/utils";
import Avatar from "./Avatar";
import { Logo } from "./Icons";
import { AppearancePicker } from "./oobe/OobeShared";
import { Modal, Segmented, Spinner, Switch, useToast } from "./ui";

type Section = "profile" | "appearance" | "notifications" | "security" | "about";

const NAV: { id: Section; label: string; icon: typeof Palette }[] = [
  { id: "profile", label: "Профиль", icon: UserRound },
  { id: "appearance", label: "Оформление", icon: Palette },
  { id: "notifications", label: "Уведомления", icon: Bell },
  { id: "security", label: "Безопасность", icon: Shield },
  { id: "about", label: "О WinChat", icon: Info },
];

export default function SettingsModal({ open, onClose, me, onMe, onLogout }: { open: boolean; onClose: () => void; me: MeDTO; onMe: (m: MeDTO) => void; onLogout: () => void }) {
  const [section, setSection] = useState<Section>("profile");

  useEffect(() => {
    if (open) setSection("profile");
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} hideHeader width={900} className="wc-settings">
      <div className="wc-set">
        <nav className="wc-set-nav">
          <div className="who">
            <Avatar name={me.nickname} src={me.avatarUrl} size={46} online />
            <div>
              <b>{me.nickname}</b>
              <span>@{me.username}</span>
            </div>
          </div>
          {NAV.map((n) => (
            <button key={n.id} className={cn(section === n.id && "on")} onClick={() => setSection(n.id)}>
              <n.icon size={19} />
              <span>{n.label}</span>
            </button>
          ))}
          <button className="out" onClick={onLogout}>
            <LogOut size={19} />
            <span>Выйти</span>
          </button>
        </nav>
        <div className="wc-set-body">
          <div className="head">
            <h3>{NAV.find((n) => n.id === section)?.label}</h3>
            <button className="wc-btn ghost sm" onClick={onClose}>
              Готово
            </button>
          </div>
          <div className="content" key={section}>
            {section === "profile" && <ProfileSection me={me} onMe={onMe} />}
            {section === "appearance" && <AppearanceSection />}
            {section === "notifications" && <NotificationsSection />}
            {section === "security" && <SecuritySection />}
            {section === "about" && <AboutSection onClose={onClose} onLogout={onLogout} />}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function ProfileSection({ me, onMe }: { me: MeDTO; onMe: (m: MeDTO) => void }) {
  const toast = useToast();
  const [nickname, setNickname] = useState(me.nickname);
  const [bio, setBio] = useState(me.bio ?? "");
  const [busy, setBusy] = useState(false);
  const [avBusy, setAvBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = nickname.trim() !== me.nickname || bio.trim() !== (me.bio ?? "");

  async function patch(body: Record<string, unknown>) {
    const r = await api<{ user: MeDTO }>("/api/auth/me", { method: "PATCH", body });
    onMe(r.user);
  }

  async function save() {
    setBusy(true);
    try {
      await patch({ nickname, bio });
      toast("Профиль сохранён", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function avatar(f?: File) {
    if (!f) return;
    setAvBusy(true);
    try {
      const up = await uploadFile(await squareAvatar(f), "avatar.jpg");
      await patch({ avatarMediaId: up.id });
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setAvBusy(false);
    }
  }

  return (
    <div className="wc-form">
      <div className="avline">
        <div className="avbig">
          <span className="halo" />
          <Avatar name={me.nickname} src={me.avatarUrl} size={96} />
        </div>
        <div className="btns">
          <button className="wc-btn" onClick={() => fileRef.current?.click()} disabled={avBusy}>
            {avBusy ? <Spinner /> : <Camera size={18} />} Загрузить фото
          </button>
          {me.avatarUrl && (
            <button className="wc-btn ghost danger" onClick={() => void patch({ avatarMediaId: null })}>
              <Trash2 size={18} /> Удалить
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void avatar(e.target.files?.[0])} />
        </div>
      </div>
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
        <textarea className="wc-input" rows={3} maxLength={200} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Пара слов о вас" />
      </div>
      <div>
        <button className="wc-btn primary" onClick={() => void save()} disabled={!dirty || busy || !nickname.trim()}>
          {busy ? <Spinner /> : <Check size={18} />} Сохранить
        </button>
      </div>
    </div>
  );
}

function AppearanceSection() {
  const t = useTheme();
  return (
    <div className="wc-form">
      <AppearancePicker />
      <div className="oobe-block" style={{ marginTop: 0 }}>
        <h4>Форма элементов</h4>
        <Segmented<Shape>
          value={t.shape}
          onChange={(v) => setTheme({ shape: v })}
          options={[
            { value: "pill", label: "Пилюли" },
            { value: "soft", label: "Мягкие" },
            { value: "sharp", label: "Строгие" },
          ]}
        />
      </div>
      <div className="oobe-block" style={{ marginTop: 0 }}>
        <h4>Сила стекла · {t.glass}%</h4>
        <input className="wc-range" type="range" min={0} max={100} value={t.glass} onChange={(e) => setTheme({ glass: Number(e.target.value) })} />
      </div>
      <div className="wc-setrow">
        <span className="ico">
          <Sparkles size={20} />
        </span>
        <div>
          <b>Анимации интерфейса</b>
          <small>Пульсация орбов, плавные переходы и эффекты</small>
        </div>
        <Switch checked={t.motion} onChange={(v) => setTheme({ motion: v })} label="Анимации" />
      </div>
    </div>
  );
}

function NotificationsSection() {
  const t = useTheme();
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => {
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);
  return (
    <div className="wc-form">
      <div className="wc-setrow">
        <span className="ico">
          <BellRing size={20} />
        </span>
        <div>
          <b>Системные уведомления</b>
          <small>
            {perm === "granted" ? "Включены — мы сообщим о новых сообщениях" : perm === "denied" ? "Заблокированы в настройках браузера" : perm === "unsupported" ? "Ваш браузер не поддерживает уведомления" : "Показывайте уведомления, когда вкладка свёрнута"}
          </small>
        </div>
        {perm === "default" && (
          <button className="wc-btn primary sm" onClick={() => void Notification.requestPermission().then(setPerm)}>
            Включить
          </button>
        )}
        {perm === "granted" && (
          <span className="chip ok">
            <Check size={14} /> Включены
          </span>
        )}
      </div>
      <div className="wc-setrow">
        <span className="ico">
          <Volume2 size={20} />
        </span>
        <div>
          <b>Звуки</b>
          <small>Сообщения, звонки и системные сигналы</small>
        </div>
        <button className="wc-btn sm ghost" onClick={playMessage}>
          Проверить
        </button>
        <Switch checked={t.sounds} onChange={(v) => setTheme({ sounds: v })} label="Звуки" />
      </div>
    </div>
  );
}

function SecuritySection() {
  const toast = useToast();
  const [winpass, setWinpass] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState<"" | "pw" | "regen">("");

  useEffect(() => {
    api<{ winpass: string }>("/api/auth/security")
      .then((r) => setWinpass(r.winpass))
      .catch(() => undefined);
  }, []);

  async function act(action: "password" | "regen") {
    setBusy(action === "password" ? "pw" : "regen");
    try {
      const r = await api<{ winpass?: string }>("/api/auth/security", { body: { action, current: cur, next } });
      if (r.winpass) {
        setWinpass(r.winpass);
        setShow(true);
        toast("Выпущен новый WinPass. Старый больше не действует.", "success");
      } else toast("Пароль изменён", "success");
      setCur("");
      setNext("");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="wc-form">
      <div className="wc-secbox">
        <div className="h">
          <KeyRound size={20} />
          <b>Ваш WinPass</b>
        </div>
        <p>Ключ восстановления. Позволяет войти без пароля — не показывайте его никому.</p>
        <div className="key">
          <code>{winpass ? (show ? winpass : winpass.replace(/[A-Z0-9]/g, "•").replace(/^WC/, "WC")) : "…"}</code>
          <button className="wc-btn icon sm" onClick={() => setShow((s) => !s)} aria-label="Показать">
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button className="wc-btn icon sm" disabled={!winpass} onClick={() => winpass && void copyText(winpass).then(() => toast("WinPass скопирован", "success"))} aria-label="Копировать">
            <Copy size={16} />
          </button>
        </div>
      </div>

      <div className="wc-secbox">
        <div className="h">
          <Shield size={20} />
          <b>Подтверждение паролем</b>
        </div>
        <p>Для смены пароля или перевыпуска WinPass введите текущий пароль.</p>
        <input className="wc-input" type="password" placeholder="Текущий пароль" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" />
        <input className="wc-input" type="password" placeholder="Новый пароль (для смены)" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        <div className="row">
          <button className="wc-btn primary" disabled={!cur || next.length < 6 || !!busy} onClick={() => void act("password")}>
            {busy === "pw" ? <Spinner /> : <Check size={18} />} Сменить пароль
          </button>
          <button className="wc-btn" disabled={!cur || !!busy} onClick={() => void act("regen")}>
            {busy === "regen" ? <Spinner /> : <RefreshCw size={18} />} Перевыпустить WinPass
          </button>
        </div>
      </div>
    </div>
  );
}

function AboutSection({ onClose, onLogout }: { onClose: () => void; onLogout: () => void }) {
  return (
    <div className="wc-form">
      <div className="wc-about">
        <Logo size={64} glow />
        <div>
          <h4>WinChat {APP_VERSION}</h4>
          <span>
            «{APP_CODENAME}» · Supabase · Node.js + Vite
          </span>
        </div>
      </div>

      <div className="wc-setrow">
        <span className="ico">
          <Rocket size={20} />
        </span>
        <div>
          <b>Приветствие и обновление</b>
          <small>Повторно пройти экраны OOBE: установка и «что нового»</small>
        </div>
        <button
          className="wc-btn sm"
          onClick={() => {
            onClose();
            navigate("/oobe_install");
          }}
        >
          Установка
        </button>
        <button
          className="wc-btn sm"
          onClick={() => {
            onClose();
            navigate("/oobe_update");
          }}
        >
          Обновление
        </button>
      </div>

      {CHANGELOG.map((c) => (
        <div key={c.version} className="wc-changelog">
          <div className="h">
            <b>{c.version}</b>
            <span>{c.title}</span>
            <small>{c.date}</small>
          </div>
          <ul>
            {c.items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      ))}

      <button className="wc-btn danger block" onClick={onLogout}>
        <LogOut size={18} /> Выйти из аккаунта
      </button>
    </div>
  );
}
