import type { RealtimeChannel } from "@supabase/supabase-js";

export type RelayPacket = {
  callId: string;
  from: string;
  to: string;
  kind: "start" | "stop" | "audio";
  data?: string;
  rate?: number;
};

type RelayDeps = {
  getChannel: () => RealtimeChannel | null;
  getCallId: () => string;
  getFrom: () => string;
  getTo: () => string;
  onRemoteStream: (stream: MediaStream) => void;
};

function encodePcm(samples: Float32Array): string {
  const ints = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    ints[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  const bytes = new Uint8Array(ints.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x4000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x4000));
  }
  return btoa(binary);
}

function decodePcm(data: string): Float32Array {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const ints = new Int16Array(bytes.buffer);
  const out = new Float32Array(ints.length);
  for (let i = 0; i < ints.length; i += 1) out[i] = ints[i] / 0x8000;
  return out;
}

/**
 * Глобальный звуковой релей через Supabase Realtime.
 * Не WebRTC/TURN: PCM-кадры идут через WebSocket Supabase, поэтому звонок
 * проходит через NAT/оператора. Используется как резерв, когда прямое
 * соединение не поднялось.
 */
export class CordyRelay {
  private readonly deps: RelayDeps;
  private ctx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private playback: MediaStreamAudioDestinationNode | null = null;
  private silentGain: GainNode | null = null;
  private nextPlayTime = 0;
  private playing = false;

  constructor(deps: RelayDeps) {
    this.deps = deps;
  }

  get active(): boolean {
    return Boolean(this.ctx && this.processor);
  }

  start(localTrack: MediaStreamTrack): boolean {
    if (this.ctx) return true;
    const AudioCtx =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      const ctx = new AudioCtx();
      void ctx.resume();
      const source = ctx.createMediaStreamSource(new MediaStream([localTrack]));
      const processor = ctx.createScriptProcessor(8192, 1, 1);
      const destination = ctx.createMediaStreamDestination();
      const playback = ctx.createMediaStreamDestination();
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      source.connect(processor);
      processor.connect(destination);
      // Без подключения к ctx.destination Chrome может не вызывать
      // onaudioprocess. Gain = 0 не даёт эха с микрофона в динамики.
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
      processor.onaudioprocess = (event) => {
        const channel = this.deps.getChannel();
        if (!channel || !this.playing) return;
        const packet: RelayPacket = {
          callId: this.deps.getCallId(),
          from: this.deps.getFrom(),
          to: this.deps.getTo(),
          kind: "audio",
          data: encodePcm(event.inputBuffer.getChannelData(0)),
          rate: ctx.sampleRate,
        };
        void channel.send({ type: "broadcast", event: "relay", payload: packet });
      };
      this.ctx = ctx;
      this.source = source;
      this.processor = processor;
      this.destination = destination;
      this.playback = playback;
      this.silentGain = silentGain;
      this.nextPlayTime = ctx.currentTime;
      this.deps.onRemoteStream(playback.stream);
      return true;
    } catch {
      return false;
    }
  }

  play(packet: RelayPacket): boolean {
    if (!this.ctx || !packet.data || !packet.rate) return false;
    try {
      void this.ctx.resume();
      const samples = decodePcm(packet.data);
      const buffer = this.ctx.createBuffer(1, samples.length, packet.rate);
      const copy = new Float32Array(samples.length);
      copy.set(samples);
      buffer.copyToChannel(copy, 0);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.playback ?? this.ctx.destination);
      // Плавная очередь: кадры играются подряд, без наложений при джиттере.
      const now = this.ctx.currentTime;
      if (this.nextPlayTime < now || this.nextPlayTime - now > 0.6) {
        this.nextPlayTime = now;
      }
      source.start(this.nextPlayTime);
      this.nextPlayTime += buffer.duration;
      return true;
    } catch {
      return false;
    }
  }

  markPlaying(): void {
    this.playing = true;
  }

  stop(): void {
    this.playing = false;
    try {
      if (this.processor) this.processor.onaudioprocess = null;
      this.source?.disconnect();
      this.processor?.disconnect();
      this.destination?.disconnect();
      this.playback?.disconnect();
      this.silentGain?.disconnect();
      void this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = null;
    this.source = null;
    this.processor = null;
    this.destination = null;
    this.playback = null;
    this.silentGain = null;
    this.nextPlayTime = 0;
  }
}
