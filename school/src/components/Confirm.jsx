import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icons";

/* Красивое подтверждение действия. Использование:
   const [confirmNode, ask] = useConfirm();
   if (await ask({ title, text, confirmLabel })) { ... }
   и вставить {confirmNode} в разметку */
export function useConfirm() {
  const [st, setSt] = useState(null);

  const ask = useCallback(
    (opts) =>
      new Promise((resolve) => {
        setSt({ ...opts, resolve });
      }),
    []
  );

  const close = (value) => {
    st?.resolve(value);
    setSt(null);
  };

  const node = st
    ? createPortal(
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-5">
          <div className="anim-fade absolute inset-0 bg-[#120c33]/60 backdrop-blur-sm" onClick={() => close(false)} />
          <div
            role="alertdialog"
            className="anim-pop relative w-full max-w-[360px] rounded-[30px] bg-surface p-6 text-center"
            style={{ boxShadow: "var(--shadow-pop)" }}
          >
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] text-white ${
                st.danger === false ? "grad-accent" : "bg-gradient-to-br from-[#ff8a9b] to-[#f2415f]"
              }`}
            >
              <Icon name={st.icon || "trash"} size={30} />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-ink">{st.title}</h3>
            {st.text ? <p className="mt-1.5 text-sm font-semibold text-soft">{st.text}</p> : null}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button onClick={() => close(false)} className="btn-soft">
                Отмена
              </button>
              <button
                onClick={() => close(true)}
                className="btn-primary"
                style={st.danger === false ? undefined : { backgroundImage: "none", backgroundColor: "var(--danger)" }}
              >
                {st.confirmLabel || "Удалить"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  return [node, ask];
}
