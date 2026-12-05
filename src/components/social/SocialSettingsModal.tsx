import { useState } from "react";
import { Bug, Crown, Info, Palette, ShieldCheck, X } from "lucide-react";
import type { Profile } from "../../lib/supabase";
import DevModePanel from "../DevModePanel";
import AdminPanel from "../AdminPanel";
import AdminTerminal from "../AdminTerminal";
import { isDevMode, subscribeDevMode } from "../../lib/devMode";
import {
  getFeatureFlags,
  setFeatureFlag,
  subscribeFeatureFlags,
  type FeatureFlags,
} from "../../lib/featureFlags";
import { APP_BRAND, APP_VERSION } from "../../lib/checkVersion";
import { getYouSeed, getYouSeedId, YOU_SEEDS, applyYouPalette } from "../../lib/materialYou";
import { cn } from "../../utils/cn";
import { MiniAvatar } from "./MiniAvatar";
import { navigate } from "../../lib/router";
import { hasWinPro } from "../../lib/winpro";
import { useSubscription } from "../../hooks/useSubscription";

type Tab = "profile" | "themes" | "dev" | "admin";

interface Props {
  me: Profile;
  onClose: () => void;
  onProfileUpdated?: () => void;
  isAdmin?: boolean;
}

export default function SocialSettingsModal({ me, onClose, onProfileUpdated, isAdmin }: Props) {
  const [tab, setTab] = useState<Tab>("profile");
  const [devMode, setDevModeState] = useState(() => isDevMode());
  const [flags, setFlags] = useState<FeatureFlags>(() => getFeatureFlags());
  const [termOpen, setTermOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [youSeed, setYouSeed] = useState(() => getYouSeedId());

  useSubscription(subscribeDevMode, () => setDevModeState(isDevMode()));
  useSubscription(subscribeFeatureFlags, () => setFlags(getFeatureFlags()));

  const winPro = hasWinPro(me);

  const tabs = [
    { id: "profile" as Tab, label: "Профиль", Icon: Info },
    { id: "themes" as Tab, label: "Темы", Icon: Palette },
    ...(devMode ? [{ id: "dev" as Tab, label: "Разработчик", Icon: Bug }] : []),
    ...(isAdmin ? [{ id: "admin" as Tab, label: "Админ", Icon: ShieldCheck }] : []),
  ];

  function handleYouSeedChange(seedId: string) {
    const seed = YOU_SEEDS.find((s) => s.id === seedId);
    if (!seed) return;
    setYouSeed(seedId);
    applyYouPalette(seedId);
    setFeatureFlag("is_material_you_active", true);
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="flex h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white text-ink shadow-2xl">
        {/* Header */}
        <div className="shrink-0 border-b border-black/8 bg-white/90 px-5 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <MiniAvatar url={me.avatar_url} name={me.nickname} seed={me.username} size={40} radius={14} />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold">{me.nickname}</p>
                <p className="truncate font-mono text-[11px] text-black/40">@{me.username}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-black/40 transition hover:bg-black/5 hover:text-ink"
              aria-label="Закрыть"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Tabs */}
          <div className="mt-4 flex gap-1.5 rounded-2xl border border-black/8 bg-black/[0.02] p-1.5">
            {tabs.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold transition",
                  tab === id
                    ? "bg-ink text-white shadow-md shadow-ink/15"
                    : "text-black/45 hover:bg-white hover:text-ink"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {tab === "profile" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-black/8 bg-white/70 p-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-black/35">{APP_BRAND}</p>
                <p className="mt-1 text-sm font-semibold text-black/60">Версия {APP_VERSION}</p>
                {winPro && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2">
                    <Crown className="h-4 w-4 text-amber-600" />
                    <span className="text-xs font-bold text-amber-900">WinPro активен</span>
                  </div>
                )}
              </div>

              {me.bio && (
                <div className="rounded-2xl border border-black/8 bg-white/70 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-black/35">О себе</p>
                  <p className="mt-1.5 text-sm text-black/70">{me.bio}</p>
                </div>
              )}

              <button
                onClick={onClose}
                className="w-full rounded-2xl border border-black/10 bg-white py-3 text-sm font-bold transition hover:bg-black/5"
              >
                Назад в ленту
              </button>
            </div>
          )}

          {tab === "themes" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-black/8 bg-white/70 p-4">
                <p className="text-[11px] font-bold text-black/50">Material You</p>
                <p className="mt-0.5 text-[10px] text-black/40">Выберите цветовую палитру интерфейса</p>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {YOU_SEEDS.slice(0, 6).map((seed) => (
                    <button
                      key={seed.id}
                      onClick={() => handleYouSeedChange(seed.id)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border-2 p-2.5 transition",
                        youSeed === seed.id
                          ? "border-accent bg-accent/5"
                          : "border-black/8 hover:border-black/15"
                      )}
                    >
                      <span
                        className="h-8 w-8 rounded-full shadow-sm"
                        style={{ background: seed.primary }}
                      />
                      <span className="text-[9px] font-bold text-black/60">{seed.name}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => setFeatureFlag("is_material_you_active", false)}
                    className="flex-1 rounded-xl border border-black/10 py-2 text-[11px] font-bold transition hover:bg-black/5"
                  >
                    Обычная тема
                  </button>
                  <button
                    onClick={() => navigate("/themes/you/chat")}
                    className="flex-1 rounded-xl bg-ink py-2 text-[11px] font-bold text-white transition hover:bg-black"
                  >
                    Открыть You
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-black/8 bg-white/70 p-4">
                <p className="text-[11px] font-bold text-black/50">Флаг Material You</p>
                <label className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-[12px] font-semibold">is_material_you_active</span>
                  <input
                    type="checkbox"
                    checked={flags.is_material_you_active}
                    onChange={(e) => setFeatureFlag("is_material_you_active", e.target.checked)}
                    className="h-5 w-5 accent-emerald-600"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === "dev" && (
            <DevModePanel
              you={flags.is_material_you_active}
              isAdmin={isAdmin}
              onOpenTerminal={() => setTermOpen(true)}
            />
          )}

          {tab === "admin" && isAdmin && (
            <div className="space-y-3">
              <button
                onClick={() => setPanelOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-3 text-sm font-bold text-white transition hover:bg-black"
              >
                <ShieldCheck className="h-4 w-4" />
                Открыть админ-панель
              </button>
              <button
                onClick={() => setTermOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700"
              >
                <Bug className="h-4 w-4" />
                Открыть админ-терминал
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Модалки */}
      {panelOpen && <AdminPanel meId={me.id} onClose={() => setPanelOpen(false)} />}
      {termOpen && (
        <AdminTerminal
          me={me}
          open={termOpen}
          onClose={() => setTermOpen(false)}
          onProfileUpdated={() => onProfileUpdated?.()}
        />
      )}
    </div>
  );
}
