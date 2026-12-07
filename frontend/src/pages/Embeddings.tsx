import { useEffect, useMemo, useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import { get } from "../api";
import { useAction, useApi } from "../useApi";
import { Button, Card, CardTitle, Empty, ErrorNote, Input, Legend, LoadingBlock, Meter, PageHeader, Segmented, Spinner } from "../components/ui";

type N = { word: string; similarity: number };
type P = { word: string; x: number; y: number };
const C_CBOW = "var(--m-logreg)";
const C_SG = "var(--m-lstm)";

function EmbeddingMap({ points, highlight, query, color, onPick }: { points: P[]; highlight: Set<string>; query?: string; color: string; onPick: (w: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const W = 760, H = 480, pad = 28;
  const sx = (x: number) => pad + ((x + 1) / 2) * (W - pad * 2);
  const sy = (y: number) => pad + ((1 - y) / 2) * (H - pad * 2);
  const active = highlight.size > 0;
  // greedy label placement: try right, left, above, below; skip a label if every slot collides
  const placed = useMemo(() => {
    const boxes: { x: number; y: number; w: number; h: number }[] = [];
    const pos = new Map<string, { x: number; y: number; anchor: "start" | "end" }>();
    const hits = points.filter((p) => highlight.has(p.word)).sort((a, b) => (a.word === query ? -1 : b.word === query ? 1 : 0));
    for (const p of hits) {
      const cx = sx(p.x), cy = sy(p.y), w = p.word.length * 7.2 + 4, h = 15;
      const cands = [
        { x: cx + 7, y: cy + 4, anchor: "start" as const, bx: cx + 6 },
        { x: cx - 7, y: cy + 4, anchor: "end" as const, bx: cx - 6 - w },
        { x: cx - w / 2, y: cy - 9, anchor: "start" as const, bx: cx - w / 2 },
        { x: cx - w / 2, y: cy + 18, anchor: "start" as const, bx: cx - w / 2 },
      ];
      for (const c of cands) {
        const box = { x: c.bx, y: c.y - 11, w, h };
        if (!boxes.some((b) => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)) {
          boxes.push(box);
          pos.set(p.word, { x: c.x, y: c.y, anchor: c.anchor });
          break;
        }
      }
    }
    return pos;
  }, [points, highlight, query]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
      <rect x={0} y={0} width={W} height={H} rx={14} fill="var(--surface-2)" />
      <line x1={W / 2} x2={W / 2} y1={pad} y2={H - pad} stroke="var(--line)" />
      <line y1={H / 2} y2={H / 2} x1={pad} x2={W - pad} stroke="var(--line)" />
      {points.map((p) => {
        const hi = highlight.has(p.word);
        const hv = hover === p.word;
        const dim = active && !hi;
        return (
          <g key={p.word} onMouseEnter={() => setHover(p.word)} onMouseLeave={() => setHover(null)} onClick={() => onPick(p.word)} className="cursor-pointer">
            <circle cx={sx(p.x)} cy={sy(p.y)} r={12} fill="transparent" />
            <circle cx={sx(p.x)} cy={sy(p.y)} r={p.word === query ? 6 : hi ? 4.5 : 3} fill={p.word === query ? "var(--ink)" : hi ? color : "var(--subtle)"} stroke="var(--surface-2)" strokeWidth={2} opacity={dim ? 0.3 : 1} />
            {hi && placed.has(p.word) ? (
              <text x={placed.get(p.word)!.x} y={placed.get(p.word)!.y} textAnchor={placed.get(p.word)!.anchor} fontSize={12.5} fontWeight={600}
                fill="var(--ink)" paintOrder="stroke" stroke="var(--surface-2)" strokeWidth={3}>{p.word}</text>
            ) : hv || (!active && !hi) ? (
              <text x={sx(p.x) + 6} y={sy(p.y) + 3.5} fontSize={hv ? 12.5 : 10} fontWeight={hv ? 600 : 400}
                fill={hv ? "var(--ink)" : "var(--subtle)"} opacity={!active && !hv ? 0.75 : 1}>{p.word}</text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export default function Embeddings() {
  const meta = useApi("emb", () => get("/embeddings"));
  const [word, setWord] = useState("");
  const [mapKind, setMapKind] = useState<"cbow" | "skipgram">("skipgram");
  const nb = useAction((w: string) => get(`/embeddings/neighbours?word=${encodeURIComponent(w)}&k=10`));
  const [pos, setPos] = useState("bad, great");
  const [neg, setNeg] = useState("good");
  const an = useAction((p: string, n: string) => get(`/embeddings/analogy?positive=${encodeURIComponent(p)}&negative=${encodeURIComponent(n)}`));

  const [points, setPoints] = useState<P[] | null>(null);
  useEffect(() => {
    const w = nb.data?.in_vocab ? nb.data.word : "";
    get(`/embeddings/map?kind=${mapKind}&word=${encodeURIComponent(w)}`).then((d) => setPoints(d.points)).catch(() => setPoints(null));
  }, [mapKind, nb.data]);

  const lookup = (w: string) => { const x = w.trim().toLowerCase(); if (x) { setWord(x); nb.run(x); } };
  const highlight = useMemo(() => {
    if (!nb.data) return new Set<string>();
    return new Set<string>([nb.data.word, ...(nb.data[mapKind] ?? []).map((n: N) => n.word)]);
  }, [nb.data, mapKind]);

  return (
    <>
      <PageHeader eyebrow="Language" title="Word embeddings"
        description="Two Word2Vec models trained on the reviews. CBOW predicts a word from its context; Skip-gram predicts the context from a word. Words used in similar contexts end up close together." />
      {meta.error && <ErrorNote message={meta.error} />}
      {meta.loading && !meta.data && <LoadingBlock rows={3} />}
      {meta.data && (
        <div className="space-y-6">
          <Card>
            <form onSubmit={(e) => { e.preventDefault(); lookup(word); }} className="flex flex-wrap gap-3">
              <div className="relative min-w-[240px] flex-1">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
                <Input className="h-11 pl-10 text-[15px]" placeholder="Type a word, e.g. boring" value={word} onChange={(e) => setWord(e.target.value)} />
              </div>
              <Button type="submit" className="h-11" disabled={nb.loading}>{nb.loading && <Spinner />}Find neighbours</Button>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">
              {meta.data.probe_words.map((w: string) => (
                <button key={w} onClick={() => lookup(w)} className="rounded-full border border-line px-3 py-1 text-[12.5px] text-muted transition hover:border-subtle hover:text-ink">{w}</button>
              ))}
            </div>
          </Card>

          {nb.error && <ErrorNote message={nb.error} />}
          {nb.data && !nb.data.in_vocab && <Empty title={`“${nb.data.word}” is not in the vocabulary`} text="Words that occur fewer than 5 times are not given a vector." />}
          {nb.data?.in_vocab && (
            <div className="grid gap-6 md:grid-cols-2">
              {(["cbow", "skipgram"] as const).map((k) => (
                <Card key={k}>
                  <CardTitle title={k === "cbow" ? "CBOW" : "Skip-gram"} subtitle={`Nearest neighbours of “${nb.data.word}” by cosine similarity · ${(meta.data[`${k}_vocab`] ?? 0).toLocaleString()} words`} />
                  <div className="space-y-2.5">
                    {nb.data[k].map((n: N, i: number) => (
                      <button key={n.word} onClick={() => lookup(n.word)} className="grid w-full grid-cols-[20px_110px_1fr_48px] items-center gap-3 text-left text-[13.5px] hover:opacity-80">
                        <span className="text-[12px] tabular-nums text-subtle">{i + 1}</span>
                        <span className="truncate font-medium text-ink">{n.word}</span>
                        <Meter value={n.similarity} color={k === "cbow" ? C_CBOW : C_SG} height={5} />
                        <span className="text-right tabular-nums text-subtle">{n.similarity.toFixed(2)}</span>
                      </button>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardTitle title="Embedding map" subtitle="The 260 most frequent content words projected to 2-D with PCA; a looked-up word and its neighbours are placed on the same axes. Click any word."
                right={<Segmented size="sm" value={mapKind} onChange={setMapKind} options={[{ value: "cbow", label: "CBOW" }, { value: "skipgram", label: "Skip-gram" }]} />} />
              <EmbeddingMap points={points ?? meta.data.map[mapKind]} highlight={highlight} query={nb.data?.word} color={mapKind === "cbow" ? C_CBOW : C_SG} onPick={lookup} />
            </Card>
            <Card>
              <CardTitle title="Vector arithmetic" subtitle="Analogies with Skip-gram vectors: add the positive words, subtract the negative ones" />
              <div className="space-y-3">
                <label className="block text-[12px] font-medium text-muted">Positive (+)<Input className="mt-1" value={pos} onChange={(e) => setPos(e.target.value)} /></label>
                <label className="block text-[12px] font-medium text-muted">Negative (−)<Input className="mt-1" value={neg} onChange={(e) => setNeg(e.target.value)} /></label>
                <Button variant="secondary" className="w-full" onClick={() => an.run(pos, neg)} disabled={an.loading}>{an.loading && <Spinner />}Compute</Button>
              </div>
              <p className="mt-3 text-[12px] text-subtle">bad + great − good ≈ ? · actor + woman − man ≈ ?</p>
              {an.data && (
                <div className="mt-4 space-y-2">
                  {an.data.results.map((r: N) => (
                    <div key={r.word} className="grid grid-cols-[1fr_80px_40px] items-center gap-3 text-[13.5px]">
                      <span className="font-medium">{r.word}</span>
                      <Meter value={r.similarity} color={C_SG} height={4} />
                      <span className="text-right tabular-nums text-subtle">{r.similarity.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-6"><Legend items={[{ label: "CBOW", color: C_CBOW }, { label: "Skip-gram", color: C_SG }]} /></div>
              <div className="mt-2 text-[12px] text-subtle">Trained in {meta.data.cbow_seconds?.toFixed(0)} s (CBOW) and {meta.data.skipgram_seconds?.toFixed(0)} s (Skip-gram); 100 dimensions, window 5.</div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
