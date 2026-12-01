import { useState } from "react";
import schemaSql from "../../supabase/schema.sql?raw";
import Icon from "./Icons";
import { copyText } from "../lib/clipboard";
import { toast } from "./Toast";

/* Готовый SQL для Supabase + кнопка копирования */
export default function SqlPanel({ collapsed = false }) {
  const [open, setOpen] = useState(!collapsed);

  const copy = async () => {
    const ok = await copyText(schemaSql);
    if (ok) toast.ok("SQL скопирован. Вставь его в Supabase SQL Editor");
    else toast.error("Не получилось скопировать. Выдели текст вручную");
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button onClick={copy} className="btn-primary !px-4 !py-3 text-sm">
          <Icon name="copy" size={18} /> Скопировать SQL
        </button>
        <button onClick={() => setOpen((v) => !v)} className="btn-soft !py-3 text-sm">
          <Icon name={open ? "chevU" : "chevD"} size={18} /> {open ? "Скрыть код" : "Показать код"}
        </button>
      </div>
      {open ? (
        <pre className="no-scrollbar anim-fade mt-3 max-h-72 overflow-auto rounded-2xl bg-[#14112e] p-4 text-left text-[11.5px] leading-relaxed font-medium text-[#d8d3ff] select-all">
          {schemaSql}
        </pre>
      ) : null}
    </div>
  );
}
