/** Original line illustration for the sidebar: film reel, popcorn bucket and clapperboard. */
export function CinemaArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 224 150" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {/* film reel with a strip unrolling along the floor */}
      <g>
        <circle cx="52" cy="78" r="34" />
        <circle cx="52" cy="78" r="5" />
        {[0, 72, 144, 216, 288].map((a) => {
          const r = (a * Math.PI) / 180;
          return <circle key={a} cx={52 + 19 * Math.cos(r)} cy={78 + 19 * Math.sin(r)} r="7" />;
        })}
        <path d="M52 112 C 60 128, 80 136, 104 136 L 196 136" />
        <path d="M58 120 C 66 132, 84 141, 104 142 L 196 142" opacity=".5" />
        {Array.from({ length: 9 }).map((_, i) => <rect key={i} x={108 + i * 10} y="137.5" width="5" height="3" rx="1" fill="currentColor" stroke="none" opacity=".55" />)}
      </g>
      {/* popcorn bucket */}
      <g>
        <path d="M112 64 L 120 124 L 160 124 L 168 64 Z" />
        <path d="M126 64 L 130 124 M140 64 L 140 124 M154 64 L 150 124" opacity=".55" />
        <path d="M118 66 L 162 66" opacity=".3" strokeWidth="6" />
        {[[116, 58], [126, 50], [138, 54], [148, 46], [160, 54], [132, 42], [154, 60], [144, 60], [122, 60]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 7 : 6} fill="var(--surface)" />
        ))}
      </g>
      {/* clapperboard */}
      <g transform="translate(176 76)">
        <rect x="0" y="16" width="40" height="30" rx="3" />
        <path d="M0 16 L 40 16" />
        <g transform="rotate(-18 0 16)">
          <rect x="0" y="4" width="40" height="11" rx="2" />
          <path d="M8 4 L 14 15 M20 4 L 26 15 M32 4 L 38 15" />
        </g>
        <path d="M8 28 L 30 28 M8 36 L 22 36" opacity=".5" />
      </g>
      {/* sparkles */}
      <path d="M98 22 l0 10 M93 27 l10 0" opacity=".7" />
      <path d="M190 30 l0 7 M186.5 33.5 l7 0" opacity=".5" />
      <circle cx="20" cy="30" r="1.6" fill="currentColor" stroke="none" opacity=".6" />
      <circle cx="176" cy="12" r="1.4" fill="currentColor" stroke="none" opacity=".5" />
    </svg>
  );
}
