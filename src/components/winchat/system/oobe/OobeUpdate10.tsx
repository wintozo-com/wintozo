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
 * OOBE обновления на WinChat 10: большой стеклянный герой → проверка
 * с живым прогрессом → вход в мессенджер.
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

  const pct = Math.round(
    ((checksDone ? CHECKS.length : checkPhase) / CHECKS.length) * 100
  );
  const currentCheck = CHECKS[Math.min(checkPhase, CHECKS.length - 1)];

  return (
    <div className="wx10-root wx10-font">
      <Oobe10Aurora />
      <Oobe10Steps step={step} total={2} />

      {step === 1 && (
        <div className="wx10-page">
          <Oobe10Hero>
            <p className="wx10-lead">
              Обновление успешно завершено! Добро пожаловать в юбилейную{" "}
              <b>10 версию WinChat</b>! Liquid Glass тема снова вернулась и в
              улучшеном стиле!
            </p>
            <Oobe10Button onClick={() => setStep(2)}>Продолжить</Oobe10Button>
          </Oobe10Hero>
        </div>
      )}

      {step === 2 && (
        <div className="wx10-page">
          <section className="wx10-check-layout">
            <aside className="wx10-check-aside">
              <div className={cn("wx10-progress-orb", checksDone && "is-done")}>
                <span className="wx10-progress-sheen" />
                <span className="wx10-progress-ring is-1" />
                <span className="wx10-progress-ring is-2" />
                <span className="wx10-progress-ring is-3" />

                <span className="wx10-progress-core">
                  {checksDone ? (
                    winPro ? (
                      <ShieldCheck className="h-9 w-9" strokeWidth={2.2} />
                    ) : (
                      <Rocket className="h-9 w-9" strokeWidth={2.2} />
                    )
                  ) : (
                    <>
                      <span className="wx10-progress-pct">
                        {pct}
                        <i>%</i>
                      </span>
                      <span className="wx10-progress-caption">
                        {currentCheck}
                      </span>
                    </>
                  )}
                </span>
              </div>
            </aside>

            <div className="wx10-check-main">
              <div className="wx10-panel">
                <div className="wx10-panel-head">
                  <span className="wx10-panel-brand">
                    <img src="/logo.jpg" alt="" />
                    <b>WinChat</b>
                    <i>10</i>
                  </span>
                </div>

                {!checksDone ? (
                  <>
                    <div className="wx10-check-list">
                      {CHECKS.map((label, i) => {
                        const done = i < checkPhase;
                        const current = i === checkPhase;
                        return (
                          <div
                            key={label}
                            className={cn(
                              "wx10-check-row",
                              done && "is-done",
                              current && "is-active",
                              !done && !current && "is-pending"
                            )}
                          >
                            <span className="wx10-check-num">
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            <span className="wx10-check-marker">
                              {done ? (
                                <CheckCheck className="h-4 w-4" strokeWidth={3} />
                              ) : current ? (
                                <Loader2
                                  className="h-4 w-4 animate-spin"
                                  strokeWidth={2.6}
                                />
                              ) : (
                                <span className="wx10-check-dot" />
                              )}
                            </span>
                            <span className="wx10-check-label">{label}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="wx10-progress" aria-hidden>
                      <span style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                  </>
                ) : (
                  <div className="wx10-result">
                    <span className="wx10-result-icon">
                      {winPro ? (
                        <ShieldCheck className="h-6 w-6" strokeWidth={2.4} />
                      ) : (
                        <Rocket className="h-6 w-6" strokeWidth={2.4} />
                      )}
                    </span>
                    <div className="wx10-result-copy">
                      <p className="wx10-result-text">
                        {winPro
                          ? "WinPro активен — WinChat Glass уже выбрана как основная тема."
                          : "WinChat Glass доступна всем. WinPro можно получить у администратора или в раздаче."}
                      </p>
                      <p className="wx10-result-sub">
                        Настройки → Оформление → WinChat Glass
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <Oobe10Button
                disabled={!checksDone}
                onClick={onFinish}
                className="is-block"
              >
                Далее
              </Oobe10Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
