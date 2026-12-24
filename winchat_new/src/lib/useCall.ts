import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { playConnected, playEnd, startRingtone, stopRingtone } from "./sounds";
import type { CallDTO, SyncDTO } from "./types";
import type { SyncBus } from "./useMessenger";

export type CallPhase = "idle" | "outgoing" | "incoming" | "connecting" | "active";

const ICE: RTCConfiguration = {
  iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
};

const DONE = new Set(["ended", "missed", "declined"]);

/** Аудио/видеозвонки 1:1: WebRTC, сигналинг идёт через /api/calls и общий sync-цикл. */
export function useCall(bus: SyncBus, onError: (msg: string) => void) {
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [call, setCall] = useState<CallDTO | null>(null);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [activeSince, setActiveSince] = useState<number | null>(null);

  const phaseRef = useRef<CallPhase>("idle");
  const callRef = useRef<CallDTO | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const offerRef = useRef<RTCSessionDescriptionInit | null>(null);
  const errRef = useRef(onError);
  useEffect(() => {
    errRef.current = onError;
  }, [onError]);

  const setPh = useCallback((p: CallPhase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  const cleanup = useCallback(
    (sound = true) => {
      pcRef.current?.close();
      pcRef.current = null;
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
      pendingIce.current = [];
      offerRef.current = null;
      bus.call.id = null;
      bus.call.sig = 0;
      stopRingtone();
      if (sound && phaseRef.current !== "idle") playEnd();
      callRef.current = null;
      setLocal(null);
      setRemote(null);
      setCall(null);
      setMuted(false);
      setCamOff(false);
      setActiveSince(null);
      setPh("idle");
    },
    [bus, setPh],
  );

  const signal = useCallback(async (callId: string, kind: "offer" | "answer" | "ice", payload: string) => {
    await api(`/api/calls/${callId}`, { body: { action: "signal", kind, payload } }).catch(() => undefined);
  }, []);

  const makePc = useCallback(
    (callId: string, stream: MediaStream) => {
      const pc = new RTCPeerConnection(ICE);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (e) => {
        if (e.candidate) void signal(callId, "ice", JSON.stringify(e.candidate));
      };
      pc.ontrack = (e) => setRemote(e.streams[0] ?? new MediaStream([e.track]));
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          stopRingtone();
          if (phaseRef.current !== "active") {
            playConnected();
            setActiveSince(Date.now());
            setPh("active");
          }
        } else if (pc.connectionState === "failed") {
          errRef.current("Соединение потеряно");
          void api(`/api/calls/${callId}`, { body: { action: "end" } }).catch(() => undefined);
          cleanup();
        }
      };
      pcRef.current = pc;
      return pc;
    },
    [cleanup, setPh, signal],
  );

  const getMedia = useCallback(async (video: boolean) => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: video ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      });
      localRef.current = s;
      setLocal(s);
      return s;
    } catch {
      errRef.current(video ? "Нет доступа к камере или микрофону" : "Нет доступа к микрофону");
      return null;
    }
  }, []);

  const flushIce = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) return;
    for (const c of pendingIce.current.splice(0)) await pc.addIceCandidate(c).catch(() => undefined);
  }, []);

  /* ---------- исходящий ---------- */
  const start = useCallback(
    async (chatId: string, video: boolean) => {
      if (phaseRef.current !== "idle") return;
      if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
        errRef.current("Браузер не поддерживает звонки");
        return;
      }
      setPh("outgoing");
      const stream = await getMedia(video);
      if (!stream) {
        setPh("idle");
        return;
      }
      try {
        const r = await api<{ call: CallDTO }>("/api/calls", { body: { chatId, video } });
        callRef.current = r.call;
        setCall(r.call);
        bus.call.id = r.call.id;
        bus.call.sig = 0;
        const pc = makePc(r.call.id, stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await signal(r.call.id, "offer", JSON.stringify(pc.localDescription));
        startRingtone("out");
      } catch (e) {
        errRef.current((e as Error).message || "Не удалось начать звонок");
        cleanup(false);
      }
    },
    [bus, cleanup, getMedia, makePc, setPh, signal],
  );

  /* ---------- входящий ---------- */
  const accept = useCallback(async () => {
    const c = callRef.current;
    if (!c || phaseRef.current !== "incoming") return;
    stopRingtone();
    setPh("connecting");
    const stream = await getMedia(c.video);
    if (!stream) {
      await api(`/api/calls/${c.id}`, { body: { action: "decline" } }).catch(() => undefined);
      cleanup(false);
      return;
    }
    try {
      for (let i = 0; i < 40 && !offerRef.current; i++) await new Promise((r) => setTimeout(r, 150));
      if (!offerRef.current) throw new Error("Не получено предложение соединения");
      const pc = makePc(c.id, stream);
      await pc.setRemoteDescription(offerRef.current);
      await flushIce();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await signal(c.id, "answer", JSON.stringify(pc.localDescription));
      await api(`/api/calls/${c.id}`, { body: { action: "accept" } });
    } catch (e) {
      errRef.current((e as Error).message || "Не удалось ответить");
      await api(`/api/calls/${c.id}`, { body: { action: "end" } }).catch(() => undefined);
      cleanup(false);
    }
  }, [cleanup, flushIce, getMedia, makePc, setPh, signal]);

  const hangup = useCallback(async () => {
    const c = callRef.current;
    const wasIncoming = phaseRef.current === "incoming";
    if (c) await api(`/api/calls/${c.id}`, { body: { action: wasIncoming ? "decline" : "end" } }).catch(() => undefined);
    cleanup();
  }, [cleanup]);

  /* ---------- события sync ---------- */
  useEffect(() => {
    const onSync = (d: SyncDTO) => {
      // новый входящий
      if (d.incoming && phaseRef.current === "idle" && !callRef.current) {
        callRef.current = d.incoming;
        setCall(d.incoming);
        bus.call.id = d.incoming.id;
        bus.call.sig = 0;
        setPh("incoming");
        startRingtone("in");
        return;
      }
      const cur = callRef.current;
      if (!cur || !d.call || d.call.id !== cur.id) return;

      callRef.current = d.call;
      setCall(d.call);
      if (DONE.has(d.call.status)) {
        cleanup();
        return;
      }
      if (d.call.status === "active" && phaseRef.current === "outgoing") {
        stopRingtone();
        setPh("connecting");
      }

      for (const s of d.signals) {
        bus.call.sig = Math.max(bus.call.sig, s.id);
        const pc = pcRef.current;
        try {
          if (s.kind === "offer") {
            offerRef.current = JSON.parse(s.payload) as RTCSessionDescriptionInit;
          } else if (s.kind === "answer" && pc && !pc.remoteDescription) {
            void pc.setRemoteDescription(JSON.parse(s.payload) as RTCSessionDescriptionInit).then(flushIce);
          } else if (s.kind === "ice") {
            const cand = JSON.parse(s.payload) as RTCIceCandidateInit;
            if (pc?.remoteDescription) void pc.addIceCandidate(cand).catch(() => undefined);
            else pendingIce.current.push(cand);
          }
        } catch {
          /* битый сигнал */
        }
      }
    };
    bus.listeners.add(onSync);
    return () => {
      bus.listeners.delete(onSync);
    };
  }, [bus, cleanup, flushIce, setPh]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }, [muted]);

  const toggleCam = useCallback(() => {
    const next = !camOff;
    localRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    setCamOff(next);
  }, [camOff]);

  useEffect(() => () => cleanup(false), [cleanup]);

  return { phase, call, local, remote, muted, camOff, activeSince, start, accept, hangup, toggleMute, toggleCam };
}

export type CallController = ReturnType<typeof useCall>;
