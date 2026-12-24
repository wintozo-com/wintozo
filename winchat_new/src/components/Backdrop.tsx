/**
 * Живой фон: пульсирующие орбы, аврора, точечная сетка и зерно.
 * Стиль выбирается атрибутом html[data-backdrop] (см. wc.css).
 */
export default function Backdrop({ strong = false }: { strong?: boolean }) {
  return (
    <div className="wc-backdrop" data-strong={strong ? "1" : "0"} aria-hidden>
      <div className="orb o1" />
      <div className="orb o2" />
      <div className="orb o3" />
      <div className="orb o4" />
      <div className="orb o5" />
      <div className="aurora" />
      <div className="dotgrid" />
      <div className="noise" />
      <div className="vignette" />
    </div>
  );
}
