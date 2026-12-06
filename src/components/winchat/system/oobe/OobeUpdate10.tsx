import { useEffect, useState } from "react";
import { CheckCheck, Loader2, Rocket, ShieldCheck } from "lucide-react";
import { cn } from "../../../../utils/cn";
import { Oobe10Aurora, Oobe10Button, Oobe10Hero, Oobe10Steps } from "./Oobe10Shared";
import "./oobe10.css";

interface Props {
  /** Активен ли WinPro у пользователя (null — ещё проверяется). */
  winPro: boolean | null;
  /** Завершить OOBE и открыть WinChat. */
  onFinish: () => void;
}

const CHECKS = [
  "Подключение к серверу…",
  "Проверка обновления…",
  "Синхронизация настроек…",
  "Восстановление темы Liquid Glass…",
  "Проверка WinPro…",
  "Финальная проверка…",
];

/**
 * OOBE обновления на WinChat 10: прозрачная «10» → WinChat Glass →
 * логотип → проверка WinPro → вход в мессенджер.
 */
export default function OobeUpdate10({ winPro, onFinish }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [checkPhase, setCheckPhase] = useState(0);
  const [checksDone, setChecksDone] = useState(false);

  /* Плавная «реалистичная» проверка: 7.5–11 секунд, без резких скачков. */
  useEffect(() => {
    if (step !== 2) return;
    let alive = true;
    const timers: number[] = [];
    setCheckPhase(0);
    setChecksDone(false);

    const total = 7600 + Math.floor(Math.random() * 3400);
    const weights = [1, 1.15, 1.25, 1.35, 1.4, 1.5];
    const sum = weights.reduce((a, b) => a + b, 0);
    let acc = 0;

    weights.forEach((w, i) => {
      acc += w;
      timers.push(
        window.setTimeout(() => {
          if (!alive) return;
          if (i === weights.length - 1) setChecksDone(true);
          else setCheckPhase(i + 1);
        }, Math.round((acc / sum) * total))
      );
    });

    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [step]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  return (
    <div className="oob10-root oob10-font">
      <Oobe10Aurora />
      <Oobe10Steps step={step} total={2} />

      <div className="oob10-shell">
        {step === 1 && (
          <>
            <Oobe10Hero />
            <p className="oob10-copy">
              Обновление успешно завершено! Добро пожаловать в юбилейную{" "}
              <b>10 версию WinChat</b>! Liquid Glass тема снова вернулась и в
              улучшеном стиле!
            </p>
            <Oobe10Button onClick={() => setStep(2)}>Продолжить</Oobe10Button>
          </>
        )}

        {step === 2 && (
          <>
            <div className="oob10-card">
              {!checksDone ? (
                <>
                  <div className="oob10-checks">
                    {CHECKS.map((label, i) => {
                      const done = i < checkPhase;
                      const current = i === checkPhase;
                      return (
                        <div
                          key={label}
                          className={cn("oob10-check", !done && !current && "is-pending")}
                        >
                          <span
                            className={cn(
                              "oob10-check-dot",
                              done && "is-done",
                              current && "is-current"
                            )}
                          >
                            {done ? (
                              <CheckCheck className="h-3.5 w-3.5" strokeWidth={3} />
                            ) : current ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.8} />
                            ) : (
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            )}
                          </span>
                          <span className="oob10-check-label">{label}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="oob10-progress" aria-hidden>
                    <span />
                  </div>
                </>
              ) : (
                <div className="oob10-result">
                  <span className="oob10-result-icon">
                    {winPro ? (
                      <ShieldCheck className="h-6 w-6" strokeWidth={2.4} />
                    ) : (
                      <Rocket className="h-6 w-6" strokeWidth={2.4} />
                    )}
                  </span>
                  <p className="oob10-result-text">
                    {winPro
                      ? "WinPro активен — WinChat Glass уже выбрана как основная тема."
                      : "WinChat Glass доступна всем. WinPro можно получить у администратора или в раздаче."}
                  </p>
                  <p className="oob10-result-sub">
                    Настройки → Оформление → WinChat Glass
                  </p>
                </div>
              )}
            </div>

            <Oobe10Button disabled={!checksDone} onClick={onFinish}>
              Далее
            </Oobe10Button>
          </>
        )}
      </div>
    </div>
  );
}
