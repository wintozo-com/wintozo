/**
 * Живой фон Liquid Glass: цветные сферы света и искры под стеклом.
 * Только transform/opacity в анимациях — мобильные устройства не дёргаются.
 */
export default function GlassBackdrop() {
  const sparks = Array.from({ length: 26 }, (_, i) => ({
    left: (i * 37 + 5) % 100,
    top: (i * 23 + 4) % 96,
    size: 3 + ((i * 7) % 5),
    delay: (i * 0.61) % 5,
    duration: 2.6 + ((i * 3) % 10) / 3,
    diamond: i % 5 === 2,
  }));

  return (
    <div className="glass-backdrop" aria-hidden>
      <span className="glass-orb glass-orb-a" />
      <span className="glass-orb glass-orb-b" />
      <span className="glass-orb glass-orb-c" />
      <span className="glass-orb glass-orb-d" />
      <span className="glass-orb glass-orb-e" />
      <span className="glass-sheen" />
      {sparks.map((s, i) => (
        <span
          key={i}
          className={`glass-spark${s.diamond ? " is-diamond" : ""}`}
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.duration}s`,
          }}
        />
      ))}
    </div>
  );
}
