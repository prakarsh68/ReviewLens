import { useMemo } from "react";

type W = { term: string; count: number };

/** A typographic word cloud: size encodes frequency, order is shuffled deterministically. */
export default function WordCloud({ words, color = "#111318", max = 70, onPick }: {
  words: W[]; color?: string; max?: number; onPick?: (w: string) => void;
}) {
  const items = useMemo(() => {
    const ws = words.slice(0, max);
    if (!ws.length) return [];
    const hi = Math.sqrt(ws[0].count);
    const lo = Math.sqrt(ws[ws.length - 1].count);
    const scaled = ws.map((w, i) => {
      const t = hi === lo ? 1 : (Math.sqrt(w.count) - lo) / (hi - lo);
      return { ...w, size: 13 + t * 30, weight: t > 0.55 ? 650 : t > 0.25 ? 550 : 450, opacity: 0.5 + t * 0.5, rank: i };
    });
    // deterministic shuffle so big words are spread out
    return scaled
      .map((w) => ({ w, k: Math.sin((w.term.length + 1) * 9301 + w.rank * 49297) }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.w);
  }, [words, max]);

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 px-2 py-4 leading-none">
      {items.map((w) => (
        <button
          key={w.term}
          title={`${w.term} · ${w.count.toLocaleString()}`}
          onClick={() => onPick?.(w.term)}
          className="tracking-[-0.02em] transition-opacity hover:opacity-100"
          style={{ fontSize: w.size, fontWeight: w.weight, color, opacity: w.opacity, cursor: onPick ? "pointer" : "default" }}
        >
          {w.term}
        </button>
      ))}
    </div>
  );
}
