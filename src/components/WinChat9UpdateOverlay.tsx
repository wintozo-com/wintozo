import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { registerAndroidBack } from "../lib/androidBack";
import { installOta, type OtaInfo } from "../lib/ota";
import "./winchat9-update.css";

interface Props {
  onClose: () => void;
  /** Реальная OTA-запись 9.x. Без неё экран работает как демо-анонс. */
  ota?: OtaInfo | null;
}

/**
 * Демо-роут /winchat_9_update_active/ и анонс любого обновления 9.x.
 *
 * Сценарий: чёрный экран → логотип Cordy улетает вниз → появляется
 * лого WinChat (чёрный квадрат с белой W) и тонкое белое имя WinChat →
 * через ~2 секунды рядом выезжает синее Open (оба переливаются) →
 * цифра 8 плавно становится 9 → текст → белая кнопка «Установить» →
 * окно установки с цифрой 9, надписью «Установка…» и процентами.
 */
export default function WinChat9UpdateOverlay({ onClose, ota = null }: Props) {
  const [installing, setInstalling] = useState(false);
  const [percent, setPercent] = useState(0);
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState("Установка…");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = "WinChat Open 9.0";
    return () => {
      document.title = prev;
    };
  }, []);

  /* Android back: сначала закрывает окно установки, затем весь экран. */
  useEffect(
    () =>
      registerAndroidBack(130, () => {
        if (installing) {
          setInstalling(false);
          return true;
        }
        onClose();
        return true;
      }),
    [installing, onClose]
  );

  /* Плавный прогресс установки: 0 → 100%, затем «Готово». */
  useEffect(() => {
    if (!installing) return;
    let value = 0;
    setPercent(0);
    setDone(false);
    setStatus("Установка…");
    timerRef.current = window.setInterval(() => {
      value = Math.min(100, value + (value < 55 ? 3 : value < 82 ? 2 : 1));
      setPercent(value);
      if (value >= 100 && timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
        setDone(true);
      }
    }, 48);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [installing]);

  function startInstall() {
    setInstalling(true);
    if (ota) {
      setStatus("Загрузка…");
      void installOta(ota.url, ota.version);
    }
  }

  const overlay = (
    <div className="wc9-root" role="dialog" aria-modal="true" aria-label="WinChat Open 9.0">
      <div className="wc9-bg" aria-hidden />
      <div className="wc9-aurora" aria-hidden />
      <div className="wc9-vignette" aria-hidden />
      <div className="wc9-flash" aria-hidden />

      <button className="wc9-close" onClick={onClose} aria-label="Закрыть">
        <X size={18} />
      </button>

      <div className="wc9-stage">
        <div className="wc9-inner">
          {/* Цифра: белая 8 плавно исчезает и становится 9 */}
          <div className="wc9-digit-wrap" aria-hidden>
            <span className="wc9-digit wc9-digit--8">8</span>
            <span className="wc9-digit wc9-digit--9">9</span>
          </div>

          {/* WinChat Open */}
          <div className="wc9-brand">
            {/* Логотип Cordy, который улетает вниз */}
            <div className="wc9-cordy" aria-hidden>
              <img src="/cordy-logo.svg" alt="" draggable={false} />
            </div>

            <div className="wc9-mark" aria-hidden>
              <span className="wc9-mark-ring" />
              <span className="wc9-mark-shine" />
              <span className="wc9-mark-letter">W</span>
            </div>

            <div className="wc9-names">
              <span className="wc9-name">WinChat</span>
              <span className="wc9-open">Open</span>
            </div>
            <span className="wc9-names-glow" aria-hidden />
          </div>

          {/* Текст обновления */}
          <div className="wc9-copy">
            <p className="wc9-lead">
              Мы снова WinChat! Правда теперь мы <b>WinChat Open</b>.
            </p>
            <p className="wc9-sub">
              WinChat Open — новая современная соцсеть от разработчиков Cordy Messenger.
            </p>
            <p className="wc9-sub">
              Внутри будут сервера Cordy — ваши аккаунты, группы и сообщения не пропадут.
            </p>
            <div className="wc9-compare">
              <p className="wc9-compare-title">Сравнение с Cordy / WinChat (2.0–8.0)</p>
              <p>
                <span>Cordy</span> — мессенджер с группами и сообщениями.
              </p>
              <p>
                <span>WinChat Open</span> — соцсеть с фотографиями, чатами, историями и играми.
              </p>
            </div>
          </div>

          <button className="wc9-install" onClick={startInstall}>
            <span className="wc9-install-shine" aria-hidden />
            Установить
          </button>
        </div>
      </div>

      {installing && (
        <div
          className="wc9-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Установка WinChat Open"
        >
          <div className="wc9-modal-card">
            <span className="wc9-modal-halo" aria-hidden />
            <span className="wc9-modal-digit" aria-hidden>
              9
            </span>
            <p className="wc9-modal-title">{status}</p>
            <div className="wc9-progress">
              <span className="wc9-progress-fill" style={{ width: `${percent}%` }} />
            </div>
            <p className="wc9-percent">{percent}%</p>
            {done ? (
              <p className="wc9-done">Готово — добро пожаловать в WinChat Open!</p>
            ) : (
              <button className="wc9-modal-cancel" onClick={() => setInstalling(false)}>
                Отмена
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(overlay, document.body);
}
