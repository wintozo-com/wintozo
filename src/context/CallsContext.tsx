import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, type Profile } from "../lib/supabase";
import { useCalls, type CallsApi } from "../hooks/useCalls";
import CallOverlay from "../components/CallOverlay";
import { startCallWatch, stopCallWatch } from "../lib/nativeCalls";
import {
  playCallConnected,
  playMessageSound,
  startRingtone,
  stopRingtone,
  unlockSounds,
} from "../lib/sounds";

const CallsContext = createContext<CallsApi | null>(null);

/** Глобальный звонок: доступен из любого чата и любого экрана приложения. */
export function CallsProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Profile | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async (userId: string | null) => {
      if (!userId) {
        if (alive) setMe(null);
        return;
      }
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      if (alive) setMe((data as Profile | null) ?? null);
    };

    void supabase.auth.getUser().then(({ data }) => void load(data.user?.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      void load(session?.user?.id ?? null);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const calls = useCalls(me);

  /* Браузер разрешает звук только после первого касания/клика. */
  useEffect(() => {
    const onFirstTouch = () => unlockSounds();
    window.addEventListener("pointerdown", onFirstTouch);
    return () => window.removeEventListener("pointerdown", onFirstTouch);
  }, []);

  /* Звонок: повторяющийся вызов и короткий сигнал в момент соединения. */
  useEffect(() => {
    if (calls.status === "incoming" || calls.status === "outgoing") {
      startRingtone();
      return () => stopRingtone();
    }
    stopRingtone();
  }, [calls.status]);

  useEffect(() => {
    if (calls.status === "active") playCallConnected();
  }, [calls.status]);

  /* Звук входящего сообщения — из любого чата, не только открытого. */
  useEffect(() => {
    if (!me?.id) return;
    const channel = supabase
      .channel(`cordy-message-sound:${me.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const message = payload.new as { sender_id?: string };
          if (message.sender_id && message.sender_id !== me.id) playMessageSound();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [me?.id]);

  /* Нативный сервер входящих звонков нужен только на телефоне. */
  useEffect(() => {
    if (!me?.id) return;
    void startCallWatch(me.id);
    return () => void stopCallWatch();
  }, [me?.id]);

  return (
    <CallsContext.Provider value={calls}>
      {children}
      {(calls.status !== "idle" || calls.error) && (
        <CallOverlay
          status={calls.status}
          role={calls.role}
          peer={calls.peer}
          title={calls.title}
          peerStream={calls.peerStream}
          localStream={calls.localStream}
          elapsed={calls.elapsed}
          muted={calls.muted}
          error={calls.error}
          iceState={calls.iceState}
          callStats={calls.callStats}
          onDismissError={calls.clearError}
          onAccept={() => void calls.acceptCall()}
          onDecline={calls.declineCall}
          onCancel={calls.endCall}
          onEnd={calls.endCall}
          onToggleMute={calls.toggleMute}
        />
      )}
    </CallsContext.Provider>
  );
}

export function useGlobalCalls(): CallsApi {
  const ctx = useContext(CallsContext);
  if (!ctx) throw new Error("useGlobalCalls must be used inside CallsProvider");
  return ctx;
}
