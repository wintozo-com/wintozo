import { useEffect, useState } from "react";

/**
 * Liquid Glass backdrop (WWDC25-inspired).
 * Renders animated blobs, light beams, a fine grid and glass orbs.
 * Hidden by default; shown only under `.theme-glass` via CSS.
 */
export default function LiquidGlassBackdrop() {
  const [on, setOn] = useState(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("theme-glass") &&
      !document.documentElement.classList.contains("theme-newyear")
  );

  useEffect(() => {
    const sync = () =>
      setOn(
        document.documentElement.classList.contains("theme-glass") &&
          !document.documentElement.classList.contains("theme-newyear")
      );
    sync();
    window.addEventListener("winchat-theme-change", sync);
    // also observe class changes on <html> as a fallback
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      window.removeEventListener("winchat-theme-change", sync);
      obs.disconnect();
    };
  }, []);

  if (!on) return null;

  return (
    <div className="lg-backdrop" aria-hidden="true">
      <div className="lg-bg-base" />
      <div className="lg-grid" />
      <div className="lg-beams">
        <span className="lg-beam lg-beam-a" />
        <span className="lg-beam lg-beam-b" />
        <span className="lg-beam lg-beam-c" />
      </div>
      <div className="lg-blobs">
        <span className="lg-blob lg-blob-a" />
        <span className="lg-blob lg-blob-b" />
        <span className="lg-blob lg-blob-c" />
        <span className="lg-blob lg-blob-d" />
      </div>
      <div className="lg-orbs">
        <span className="lg-orb lg-orb-a" />
        <span className="lg-orb lg-orb-b" />
        <span className="lg-orb lg-orb-c" />
      </div>
      <div className="lg-noise" />
      <div className="lg-vignette" />
    </div>
  );
}
