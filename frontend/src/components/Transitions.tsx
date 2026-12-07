import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp } from "lucide-react";
import { cx } from "./ui";

/** Vintage film camera with two spinning reels (original drawing). */
function RollingCamera() {
  const reel = (cx_: number) => (
    <g className="reel-spin" style={{ transformOrigin: `${cx_}px 38px` }}>
      <circle cx={cx_} cy="38" r="26" fill="#111113" />
      <circle cx={cx_} cy="38" r="26" />
      <circle cx={cx_} cy="38" r="4.5" fill="#fcd535" stroke="none" />
      {[0, 72, 144, 216, 288].map((a) => {
        const r = (a * Math.PI) / 180;
        return <circle key={a} cx={cx_ + 14 * Math.cos(r)} cy={38 + 14 * Math.sin(r)} r="5.5" />;
      })}
    </g>
  );
  return (
    <svg viewBox="0 0 220 150" fill="none" stroke="#fcd535" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="w-[230px] max-w-[60vw]">
      {/* film running between the reels and into the body */}
      <path d="M62 64 C 70 74, 96 74, 104 64 C 112 54, 132 54, 140 64" opacity=".5" />
      {reel(62)}
      {reel(140)}
      <rect x="34" y="66" width="128" height="60" rx="9" fill="#111113" />
      <path d="M162 84 L 200 70 L 200 122 L 162 108 Z" fill="#111113" />
      <circle cx="58" cy="86" r="5" fill="#eb6263" stroke="none" className="rec-blink" />
      <path d="M78 112 L 140 112" opacity=".45" />
      <path d="M98 126 L 86 146 M98 126 L 110 146 M98 126 L 98 146" opacity=".6" />
    </svg>
  );
}

/** Full-screen "camera rolling" moment whenever the page (path) changes. */
export function RouteTransition() {
  const { pathname } = useLocation();
  const first = useRef(true);
  const [key, setKey] = useState(0);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setKey((k) => k + 1);
    setShow(true);
    const t = setTimeout(() => setShow(false), 950);
    return () => clearTimeout(t);
  }, [pathname]);

  if (!show) return null;
  return (
    <div key={key} className="camera-overlay pointer-events-none fixed inset-0 z-[100] grid place-items-center bg-[#09090b]/95 backdrop-blur-sm" aria-hidden="true">
      <div className="flex flex-col items-center">
        <RollingCamera />
        <div className="mt-5 flex items-center gap-2 font-brand text-[26px] tracking-[0.3em] text-[#fcd535]">
          ROLLING<span className="rec-blink">●</span>
        </div>
      </div>
      <div className="film-pass absolute inset-x-0 bottom-[14%] h-10" />
    </div>
  );
}

/** Round "back to top" button, bottom right, once the page has scrolled. */
export function ScrollTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const on = () => setVisible(window.scrollY > 500);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label="Back to top" title="Back to top"
      className={cx(
        "fixed bottom-6 right-6 z-40 grid h-12 w-12 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_10px_30px_-8px_var(--accent)] transition-all duration-300 hover:-translate-y-1 hover:bg-accent-hover",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}>
      <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
    </button>
  );
}
