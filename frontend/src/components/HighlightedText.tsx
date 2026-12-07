type Span = { start: number; end: number; weight: number };

/** Review text with words tinted by their contribution: blue pushes positive, red pushes negative. */
export default function HighlightedText({ text, spans, className }: { text: string; spans: Span[]; className?: string }) {
  const max = Math.max(0.0001, ...spans.map((s) => Math.abs(s.weight)));
  const parts: React.ReactNode[] = [];
  let cur = 0;
  spans.forEach((s, i) => {
    if (s.start < cur) return;
    parts.push(text.slice(cur, s.start));
    const a = Math.min(1, Math.abs(s.weight) / max);
    const pos = s.weight > 0;
    const v = pos ? "var(--pos)" : "var(--neg)";
    parts.push(
      <mark key={i} title={`${pos ? "+" : ""}${s.weight.toFixed(3)}`} className="rounded-[5px] px-[3px] py-[1px] text-ink"
        style={{ background: `color-mix(in srgb, ${v} ${Math.round(12 + a * 30)}%, transparent)`, boxShadow: a > 0.5 ? `inset 0 -2px 0 ${v}` : undefined }}>
        {text.slice(s.start, s.end)}
      </mark>,
    );
    cur = s.end;
  });
  parts.push(text.slice(cur));
  return <p className={className ?? "text-[16px] leading-[1.9] text-ink-2"}>{parts}</p>;
}
