import { useEffect, useRef, useState } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { get, num, post } from "../api";
import { useApi } from "../useApi";
import { Badge, Card, CardTitle, ChartTooltip, Kbd, Legend, Meter, PageHeader } from "../components/ui";

type Sugg = { word: string; score: number };
type Res = { context: string[]; completing: string; order_used: number; suggestions: Sugg[] };
const ORDER = ["", "unigram", "bigram", "trigram"];
const STARTERS = ["This movie was", "I would not", "The acting is", "One of the worst", "I highly", "The special effects"];

export default function Autocomplete() {
  const [text, setText] = useState("This movie was ");
  const [res, setRes] = useState<Res | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const stats = useApi("ngram", () => get("/ngram"));

  useEffect(() => {
    const id = setTimeout(() => {
      post("/autocomplete", { text, k: 5 }).then(setRes).catch(() => setRes(null));
    }, 90);
    return () => clearTimeout(id);
  }, [text]);

  const top = res?.suggestions[0]?.word;
  const ghost = top ? (res!.completing ? top.slice(res!.completing.length) : (text === "" || /\s$/.test(text) ? top : ` ${top}`)) : "";

  const accept = (word?: string) => {
    if (!res) return;
    const w = word ?? top;
    if (!w) return;
    let next = text;
    if (res.completing) next = text.slice(0, text.length - res.completing.length) + w;
    else next = text + (text === "" || /\s$/.test(text) ? "" : " ") + w;
    setText(next + " ");
    requestAnimationFrame(() => ref.current?.focus());
  };

  const perp = stats.data?.perplexity ?? [];
  return (
    <>
      <PageHeader eyebrow="Language" title="Smart autocomplete"
        description="A trigram language model written from scratch on 15,000 reviews. P(wᵢ | wᵢ₋₂, wᵢ₋₁) by the chain rule and the Markov assumption, with stupid backoff to bigrams and unigrams when a context is unseen." />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="relative">
            <div aria-hidden className="pointer-events-none absolute inset-0 whitespace-pre-wrap break-words rounded-xl border border-transparent px-5 py-4 text-[19px] leading-[1.7] tracking-[-0.01em]">
              <span className="text-transparent">{text}</span><span className="text-subtle">{ghost}</span>
            </div>
            <textarea
              ref={ref}
              autoFocus
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Tab" && ghost) { e.preventDefault(); accept(); } }}
              spellCheck={false}
              className="relative w-full resize-none rounded-xl border border-line bg-transparent px-5 py-4 text-[19px] leading-[1.7] tracking-[-0.01em] text-ink caret-ink outline-none transition focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)]"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {res?.suggestions.map((s, i) => (
                <button key={s.word} onClick={() => accept(s.word)}
                  className={i === 0 ? "rounded-lg bg-ink px-3 py-1.5 text-[13.5px] font-medium text-canvas transition hover:bg-ink-2" : "rounded-lg border border-line bg-card px-3 py-1.5 text-[13.5px] font-medium text-ink transition hover:border-subtle"}>
                  {s.word}
                </button>
              ))}
            </div>
            <span className="text-[12px] text-subtle"><Kbd>Tab</Kbd> accepts the top suggestion</span>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line-2 pt-4 text-[12.5px] text-muted">
            <span>Start with</span>
            {STARTERS.map((s) => <button key={s} onClick={() => { setText(s + " "); ref.current?.focus(); }} className="rounded-full border border-line px-3 py-1 text-[12.5px] transition hover:border-subtle hover:text-ink">{s}</button>)}
            <button onClick={() => { setText(""); ref.current?.focus(); }} className="ml-auto text-[12.5px] text-subtle hover:text-ink">Clear</button>
          </div>
        </Card>

        <Card>
          <CardTitle title="How this prediction was made" />
          {res && (
            <div className="space-y-5">
              <div>
                <div className="mb-1.5 text-[12px] text-muted">Context window</div>
                <div className="flex flex-wrap gap-1.5">
                  {res.context.length ? res.context.map((w, i) => <Badge key={i} tone="neutral">{w}</Badge>) : <Badge tone="outline">&lt;s&gt; sentence start</Badge>}
                  {res.completing && <Badge tone="outline">completing “{res.completing}…”</Badge>}
                </div>
              </div>
              <div>
                <div className="mb-1.5 text-[12px] text-muted">Highest-order n-gram that matched</div>
                <div className="flex gap-1.5">
                  {[3, 2, 1].map((o) => <span key={o} className={o === res.order_used ? "rounded-md bg-ink px-2.5 py-1 text-[12.5px] font-medium text-canvas" : "rounded-md bg-line-2 px-2.5 py-1 text-[12.5px] text-subtle"}>{ORDER[o]}</span>)}
                </div>
              </div>
              <div>
                <div className="mb-2 text-[12px] text-muted">Backoff score</div>
                <div className="space-y-2">
                  {res.suggestions.map((s) => (
                    <div key={s.word} className="grid grid-cols-[84px_1fr_44px] items-center gap-3 text-[13px]">
                      <span className="truncate text-ink-2">{s.word}</span>
                      <Meter value={s.score / (res.suggestions[0]?.score || 1)} color="var(--m-logreg)" height={5} />
                      <span className="text-right tabular-nums text-subtle">{s.score.toFixed(3)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      {stats.data && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardTitle title="Perplexity on 1,000 held-out reviews" subtitle="Lower is better. Add-one smoothing gives the unseen n-grams of higher orders too much mass, so it gets worse; interpolation fixes that."
              right={<Legend items={[{ label: "Add-one", color: "var(--m-vader)" }, { label: "Interpolated", color: "var(--m-logreg)" }]} />} />
            <div className="h-[230px]">
              <ResponsiveContainer>
                <BarChart data={perp} margin={{ left: 0 }} barGap={2} barCategoryGap="28%">
                  <XAxis dataKey="name" tick={{ fontSize: 12.5, fill: "var(--ink-2)" }} axisLine={false} tickLine={false} />
                  <YAxis scale="log" domain={[100, "auto"]} allowDataOverflow tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} tickFormatter={(v) => num(Math.round(v))} />
                  <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip format={(v) => v.toFixed(1)} />} />
                  <Bar dataKey="perplexity" name="Add-one" radius={[4, 4, 0, 0]}>{perp.map((p: { name: string }) => <Cell key={p.name} fill="var(--m-vader)" />)}</Bar>
                  <Bar dataKey="perplexity_interpolated" name="Interpolated" radius={[4, 4, 0, 0]}>{perp.map((p: { name: string }) => <Cell key={p.name} fill="var(--m-logreg)" />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 text-[11.5px] text-subtle">Log scale.</div>
          </Card>
          <Card>
            <CardTitle title="Model size" />
            <dl className="space-y-3 text-[13.5px]">
              {[["Training reviews", stats.data.train_docs], ["Vocabulary", stats.data.vocab_size], ["Distinct bigrams", stats.data.n_bigrams], ["Distinct trigrams", stats.data.n_trigrams]].map(([k, v]) => (
                <div key={k as string} className="flex justify-between border-b border-line-2 pb-2.5 last:border-0"><dt className="text-muted">{k}</dt><dd className="font-medium tabular-nums">{num(v as number)}</dd></div>
              ))}
            </dl>
            <table className="mt-4 w-full text-[13px]">
              <thead className="text-left text-[11.5px] uppercase tracking-wider text-subtle"><tr><th className="py-1 font-medium">Order</th><th className="py-1 text-right font-medium">Add-one</th><th className="py-1 text-right font-medium">Interp.</th></tr></thead>
              <tbody>
                {perp.map((p: { name: string; perplexity: number; perplexity_interpolated: number }) => (
                  <tr key={p.name} className="border-t border-line-2"><td className="py-1.5">{p.name}</td><td className="py-1.5 text-right tabular-nums">{p.perplexity.toFixed(0)}</td><td className="py-1.5 text-right tabular-nums">{p.perplexity_interpolated.toFixed(0)}</td></tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}
    </>
  );
}
