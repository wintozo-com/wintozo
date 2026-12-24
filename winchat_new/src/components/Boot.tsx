import { useEffect, useState } from "react";
import { APP_VERSION } from "@/lib/version";
import { Logo } from "./Icons";
import Backdrop from "./Backdrop";

/** Загрузочный экран: пульсирующие кольца вокруг логотипа и световой прогресс. */
export default function Boot({ ready, onFinish }: { ready: boolean; onFinish: () => void }) {
  const [minDone, setMinDone] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setMinDone(true), 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!ready || !minDone) return;
    setLeaving(true);
    const t = setTimeout(onFinish, 650);
    return () => clearTimeout(t);
  }, [ready, minDone, onFinish]);

  return (
    <div className={leaving ? "wc-boot leaving" : "wc-boot"}>
      <Backdrop strong />
      <div className="wc-boot-center">
        <div className="wc-boot-logo">
          <span className="ring r1" />
          <span className="ring r2" />
          <span className="ring r3" />
          <span className="core" />
          <Logo size={92} glow />
        </div>
        <div className="wc-boot-word" aria-label="WinChat">
          {"WinChat".split("").map((ch, i) => (
            <span key={i} style={{ animationDelay: `${0.35 + i * 0.06}s` }}>
              {ch}
            </span>
          ))}
        </div>
        <div className="wc-boot-bar">
          <i />
        </div>
        <div className="wc-boot-ver">версия {APP_VERSION}</div>
      </div>
    </div>
  );
}
