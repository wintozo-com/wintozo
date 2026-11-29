import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Mic, Server } from "lucide-react";
import {
  audioInputLabel,
  getSelectedAudioInput,
  listAudioInputs,
  requestAudioInputAccess,
  saveSelectedAudioInput,
} from "../lib/audioDevices";
import {
  getTurnCredentialsUrl,
  saveTurnCredentialsUrl,
  testTurnCredentialsUrl,
} from "../lib/iceServers";
import { cn } from "../utils/cn";

/** Выбор микрофона для звонков — общий для мобильных и десктопных настроек. */
export default function AudioDevicePicker() {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selected, setSelected] = useState<string>(() => getSelectedAudioInput());
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [turnUrl, setTurnUrl] = useState(() => getTurnCredentialsUrl());
  const [turnTesting, setTurnTesting] = useState(false);
  const [turnStatus, setTurnStatus] = useState<string | null>(null);
  const stopTestRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let alive = true;
    void listAudioInputs()
      .then((list) => alive && setDevices(list))
      .catch(() => alive && setError("Не удалось получить список микрофонов."));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => () => stopTestRef.current?.(), []);

  function stopTest() {
    stopTestRef.current?.();
    stopTestRef.current = null;
    setTesting(false);
    setLevel(0);
  }

  async function startTest() {
    stopTest();
    setError(null);
    setTesting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          ...(selected ? { deviceId: { exact: selected } } : {}),
        },
      });
      const AudioCtx =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) throw new Error("AudioContext unavailable");
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let raf = 0;
      let frame = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) {
          const x = (v - 128) / 128;
          sum += x * x;
        }
        if (++frame % 3 === 0) setLevel(Math.min(1, Math.sqrt(sum / data.length) * 8));
        raf = requestAnimationFrame(tick);
      };
      tick();
      stopTestRef.current = () => {
        cancelAnimationFrame(raf);
        source.disconnect();
        void ctx.close();
        stream.getTracks().forEach((t) => t.stop());
      };
    } catch {
      setError("Не удалось открыть выбранный микрофон. Проверьте разрешение и выбор устройства.");
      setTesting(false);
    }
  }

  function pick(deviceId: string) {
    saveSelectedAudioInput(deviceId);
    setSelected(deviceId);
    stopTest();
  }

  async function testTurn() {
    setTurnTesting(true);
    setTurnStatus(null);
    try {
      const count = await testTurnCredentialsUrl(turnUrl);
      saveTurnCredentialsUrl(turnUrl);
      setTurnStatus(`Подключено TURN-серверов: ${count}. Настройка сохранена на этом устройстве.`);
    } catch (e) {
      setTurnStatus(e instanceof Error ? e.message : "Не удалось проверить TURN-сервер.");
    } finally {
      setTurnTesting(false);
    }
  }

  return (
    <div>
      <p className="mb-1 flex items-center gap-2 text-[13px] font-extrabold tracking-tight text-ink">
        <Mic className="h-4 w-4" />
        Микрофон для звонков
      </p>
      <p className="mb-4 text-[12px] font-semibold leading-relaxed text-black/45">
        Выбранный микрофон используется в звонках и голосовых сообщениях на этом устройстве.
      </p>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setError(null);
            void requestAudioInputAccess()
              .then((list) => setDevices(list))
              .catch(() => setError("Доступ к микрофону не получен. Разрешите его в браузере."))
              .finally(() => setLoading(false));
          }}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3 text-[14px] font-bold text-white transition active:scale-[0.99]"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <Mic className="h-4 w-4" />
          Разрешить доступ и обновить список
        </button>
        <button
          type="button"
          onClick={() => (testing ? stopTest() : void startTest())}
          className="flex items-center justify-center gap-2 rounded-2xl border border-accent/25 bg-accent/10 px-4 py-3 text-[14px] font-bold text-accent transition active:scale-[0.99]"
        >
          {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
          {testing ? "Остановить проверку" : "Проверить микрофон"}
        </button>
      </div>

      {testing && (
        <div className="mb-3 rounded-2xl border border-black/6 bg-white/70 px-4 py-3">
          <div className="mb-2 flex h-3 items-end gap-1" aria-label="Уровень микрофона">
            {Array.from({ length: 16 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-3 w-1.5 rounded-full transition-colors duration-100",
                  i / 16 < level ? "bg-emerald-500" : "bg-black/10"
                )}
              />
            ))}
          </div>
          <p className="text-[11px] font-semibold text-black/45">
            Говорите — зелёные полоски должны двигаться. Если не двигаются, выбран не тот микрофон.
          </p>
        </div>
      )}

      {error && (
        <p className="mb-3 rounded-xl bg-red-500/10 px-3 py-2 text-[12px] font-semibold text-red-600">
          {error}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-black/8 bg-white/60">
        <button
          type="button"
          onClick={() => pick("")}
          className={cn(
            "flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition",
            !selected ? "bg-accent/10" : "hover:bg-black/[0.03]"
          )}
        >
          <span className="text-[14px] font-bold text-ink">Автоматически</span>
          {!selected && <Check className="h-4 w-4 text-accent" />}
        </button>
        {devices.map((device, i) => (
          <button
            key={device.deviceId || `mic-${i}`}
            type="button"
            onClick={() => pick(device.deviceId)}
            className={cn(
              "flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition",
              i > 0 && "border-t border-black/5",
              selected === device.deviceId ? "bg-accent/10" : "hover:bg-black/[0.03]"
            )}
          >
            <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">
              {device.label || `Микрофон ${i + 1}`}
            </span>
            {selected === device.deviceId && <Check className="h-4 w-4 shrink-0 text-accent" />}
          </button>
        ))}
        {devices.length === 0 && (
          <p className="px-4 py-3 text-[12px] font-semibold text-black/45">
            Микрофоны не найдены. Нажмите «Разрешить доступ…».
          </p>
        )}
      </div>
      <p className="mt-2 text-[11px] font-semibold text-black/35">
        Сейчас: {audioInputLabel(devices, selected)}
      </p>

      <div className="mt-6 border-t border-black/8 pt-5">
        <p className="mb-1 flex items-center gap-2 text-[13px] font-extrabold tracking-tight text-ink">
          <Server className="h-4 w-4" />
          TURN-сервер для звонков
        </p>
        <p className="mb-3 text-[12px] font-semibold leading-relaxed text-black/45">
          Нужна ссылка на ключи из личного кабинета Metered. Без неё звонки могут не проходить
          через закрытые сети. Введите ссылку на обоих устройствах.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={turnUrl}
            onChange={(e) => setTurnUrl(e.target.value)}
            placeholder="https://app.metered.live/api/v1/turn/credentials?apiKey=..."
            className="min-w-0 flex-1 rounded-2xl border border-black/8 bg-white/70 px-4 py-3 text-[12px] font-semibold text-ink outline-none placeholder:text-black/25 focus:border-accent/40"
          />
          <button
            type="button"
            onClick={() => {
              saveTurnCredentialsUrl(turnUrl);
              setTurnStatus(turnUrl.trim() ? "Ссылка сохранена. Нажмите «Проверить»." : "Ссылка удалена.");
            }}
            className="rounded-2xl border border-black/8 bg-white/70 px-4 py-3 text-[13px] font-bold text-ink transition active:scale-[0.99]"
          >
            Сохранить
          </button>
          <button
            type="button"
            onClick={() => void testTurn()}
            disabled={turnTesting || !turnUrl.trim()}
            className="flex items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3 text-[13px] font-bold text-white transition active:scale-[0.99] disabled:opacity-40"
          >
            {turnTesting && <Loader2 className="h-4 w-4 animate-spin" />}
            Проверить
          </button>
        </div>
        {turnStatus && (
          <p className="mt-2 break-all text-[11px] font-semibold text-black/45">{turnStatus}</p>
        )}
      </div>
    </div>
  );
}
