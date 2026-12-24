import { useEffect } from "react";
import { Download, X } from "lucide-react";
import type { MessageDTO } from "@/lib/types";
import { Portal } from "./ui";

export default function MediaViewer({ m, onClose }: { m: MessageDTO | null; onClose: () => void }) {
  useEffect(() => {
    if (!m) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [m, onClose]);
  if (!m || !m.mediaUrl) return null;
  return (
    <Portal>
      <div className="wc-viewer" onClick={onClose}>
        <div className="bar" onClick={(e) => e.stopPropagation()}>
          <span>{m.sender?.nickname}</span>
          <div>
            <a className="wc-btn icon ghost" href={m.mediaUrl} download={m.mediaName ?? "image"} aria-label="Скачать">
              <Download size={20} />
            </a>
            <button className="wc-btn icon ghost" onClick={onClose} aria-label="Закрыть">
              <X size={22} />
            </button>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={m.mediaUrl} alt="" onClick={(e) => e.stopPropagation()} />
      </div>
    </Portal>
  );
}
