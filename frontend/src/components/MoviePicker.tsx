import { useEffect, useRef, useState } from "react";
import { Clapperboard, Search as SearchIcon, Star } from "lucide-react";
import { get } from "../api";
import { cx, Spinner } from "./ui";

export type MovieHit = { id: string; title: string; year: string; poster: string | null; rating: number | null; votes: number | null };

/** Search box with a live dropdown of matching films. */
export default function MoviePicker({ onPick, placeholder = "Search a movie…", autoFocus, className, exclude }: {
  onPick: (m: MovieHit) => void; placeholder?: string; autoFocus?: boolean; className?: string; exclude?: string | null;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<MovieHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); return; }
    setLoading(true);
    const t = setTimeout(() => {
      get(`/live/search?q=${encodeURIComponent(term)}`)
        .then((d) => { setHits(d.results.filter((m: MovieHit) => m.id !== exclude).slice(0, 6)); setActive(0); setOpen(true); })
        .catch(() => setHits([]))
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (m: MovieHit) => { onPick(m); setQ(""); setHits([]); setOpen(false); };

  return (
    <div ref={box} className={cx("relative", className)}>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-raise px-3 transition focus-within:border-accent focus-within:shadow-[0_0_0_4px_var(--accent-soft)]">
        <SearchIcon className="h-4 w-4 shrink-0 text-subtle" />
        <input value={q} autoFocus={autoFocus} onChange={(e) => setQ(e.target.value)} onFocus={() => hits.length && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && hits[active]) { e.preventDefault(); pick(hits[active]); }
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder={placeholder} className="h-11 min-w-0 flex-1 bg-transparent text-[14.5px] text-ink outline-none placeholder:text-subtle focus-visible:outline-none" />
        {loading && <Spinner className="text-subtle" />}
      </div>
      {open && hits.length > 0 && (
        <div className="fade-up absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-xl border border-line bg-card shadow-[var(--shadow)]">
          {hits.map((m, i) => (
            <button key={m.id} onMouseEnter={() => setActive(i)} onClick={() => pick(m)}
              className={cx("flex w-full items-center gap-3 px-3 py-2 text-left transition", i === active ? "bg-raise" : "")}>
              {m.poster ? <img src={m.poster} alt="" className="h-12 w-8 shrink-0 rounded object-cover" />
                : <div className="grid h-12 w-8 shrink-0 place-items-center rounded bg-raise-2 text-subtle"><Clapperboard className="h-3.5 w-3.5" /></div>}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-medium text-ink">{m.title}</div>
                <div className="text-[12px] text-subtle">{m.year || "—"}</div>
              </div>
              {m.rating != null && m.votes ? <span className="inline-flex items-center gap-1 text-[12px] text-muted"><Star className="h-3 w-3 fill-[var(--accent)] text-accent" />{m.rating.toFixed(1)}</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
