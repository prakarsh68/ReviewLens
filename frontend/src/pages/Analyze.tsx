import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowRight, Dices, ShieldCheck, Sparkles } from "lucide-react";
import { get, MODEL_COLORS, NEG, POS, pct, post } from "../api";
import { useAction } from "../useApi";
import HighlightedText from "../components/HighlightedText";
import {
  Badge, Button, Card, CardTitle, ConfidenceRow, Empty, ErrorNote, Kbd, Legend, LoadingBlock, Meter, PageHeader,
  Disclosure, PolarityBar, Section, SentimentBadge, Spinner, Tabs, Textarea,
} from "../components/ui";

const PRESETS = [
  { label: "Negation", text: "I don't think this movie is good at all. The cast is not bad, but nothing here is worth watching." },
  { label: "Mixed", text: "The first half is gripping and the score is gorgeous. Sadly the last act collapses into clichés and the dialogue becomes painfully dull." },
  { label: "Sarcasm", text: "Oh great, another two hours of my life I will never get back. What a masterpiece of boredom. Truly brilliant." },
  { label: "With PII", text: "Loved it!!! Best thriller of the year. Email me at jane.doe@example.com or call (555) 123-4567 — see www.example.com/review for my full take." },
];

type Pred = { model: string; name: string; family: string; label: "positive" | "negative"; positive: number; confidence: number; ms: number };

export default function Analyze() {
  const loc = useLocation() as { state?: { text?: string } };
  const [text, setText] = useState(loc.state?.text ?? "");
  const { data, error, loading, run } = useAction((t: string) => post("/analyze", { text: t }));
  const [tab, setTab] = useState<"models" | "drivers" | "pipeline" | "similar">("models");

  useEffect(() => { if (loc.state?.text) run(loc.state.text); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const analyze = (t = text) => { if (t.trim()) { setText(t); run(t); } };
  const random = async (label: number) => {
    const [s] = await get(`/samples?n=1&label=${label}`);
    if (s) analyze(s.text);
  };

  const preds: Pred[] = data?.predictions ?? [];
  const avg = preds.length ? preds.filter((p) => p.model !== "vader").reduce((a, p) => a + p.positive, 0) / Math.max(1, preds.filter((p) => p.model !== "vader").length) : 0.5;
  const agree = preds.filter((p) => p.label === (avg >= 0.5 ? "positive" : "negative")).length;

  return (
    <>
      <PageHeader eyebrow="Check a review" title="Is this review positive or negative?"
        description="Paste any review, from a movie, a product or a restaurant. You get a clear verdict and the words that decided it." />

      <Card>
        <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Paste a customer review…" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) analyze(); }} />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[12.5px] text-subtle">Try</span>
            {PRESETS.map((p) => (
              <Button key={p.label} variant="secondary" size="sm" onClick={() => analyze(p.text)}>{p.label}</Button>
            ))}
            <Button variant="ghost" size="sm" onClick={() => random(1)}><Dices className="h-3.5 w-3.5" />Random positive</Button>
            <Button variant="ghost" size="sm" onClick={() => random(0)}><Dices className="h-3.5 w-3.5" />Random negative</Button>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-[12px] text-subtle sm:inline"><Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd></span>
            <Button onClick={() => analyze()} disabled={loading || !text.trim()}>
              {loading ? <Spinner /> : <Sparkles className="h-4 w-4" />} Analyze
            </Button>
          </div>
        </div>
      </Card>

      <div className="mt-6">
        {error && <ErrorNote message={error} />}
        {loading && !data && <LoadingBlock rows={3} />}
        {!data && !loading && !error && (
          <Empty icon={<Sparkles className="h-6 w-6" />} title="Nothing analyzed yet" text="Paste a review above or pick one of the examples to see the full breakdown." />
        )}
        {data && (
          <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
            <div className="space-y-6">
                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-[12.5px] font-medium text-muted">Verdict</div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <span className="text-[30px] font-semibold tracking-[-0.03em]" style={{ color: avg >= 0.5 ? "var(--pos-text)" : "var(--neg-text)" }}>
                          {avg >= 0.5 ? "Positive" : "Negative"}
                        </span>
                        <Badge tone="outline">{strength(avg, agree, preds.length)}</Badge>
                      </div>
                    </div>
                    <div className="w-full max-w-[260px]">
                      <div className="mb-1.5 flex justify-between text-[12px] text-subtle"><span>Negative</span><span>Positive</span></div>
                      <PolarityBar positive={avg} height={8} />
                    </div>
                  </div>
                  <div className="mt-6 border-t border-line-2 pt-5">
                    <div className="mb-3 flex items-center justify-between">
                      <Section title="Words that decided it"><span /></Section>
                      <Legend items={[{ label: "Positive words", color: POS }, { label: "Negative words", color: NEG }]} />
                    </div>
                    <HighlightedText text={data.cleaning.cleaned} spans={data.highlights} />
                  </div>
                </Card>
              <Disclosure title={<span>Technical details <span className="ml-2 font-normal text-subtle">every model, the pipeline and similar reviews</span></span>}>
              <Tabs value={tab} onChange={setTab} tabs={[
                { value: "models", label: "Models", count: preds.length },
                { value: "drivers", label: "Drivers & topics" },
                { value: "pipeline", label: "Pipeline" },
                { value: "similar", label: "Similar reviews", count: data.similar.length },
              ]} />
              {tab === "models" && <div className="fade-up">
                <Card>
                  <CardTitle title="Every model's opinion" subtitle="Rule-based, statistical and deep-learning approaches on the same text" />
                  <div className="divide-y divide-line-2">
                    {preds.map((p) => (
                      <div key={p.model} className="flex flex-wrap items-center gap-4 py-3">
                        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: MODEL_COLORS[p.model] }} />
                        <div className="min-w-[150px] flex-1">
                          <div className="text-[14px] font-medium text-ink">{p.name}</div>
                          <div className="text-[12px] text-subtle">{p.family}</div>
                        </div>
                        <SentimentBadge label={p.label} />
                        <ConfidenceRow positive={p.positive} />
                        <span className="w-16 text-right text-[12px] tabular-nums text-subtle">{p.ms.toFixed(1)} ms</span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>}
              {tab === "drivers" && <div className="fade-up grid gap-6 lg:grid-cols-3">
                <Card>
                  <CardTitle title="Key drivers" subtitle="TF-IDF weight × coefficient" />
                  <div className="space-y-2.5">
                    {data.contributions.slice(0, 10).map((c: { term: string; weight: number }) => {
                      const max = Math.max(...data.contributions.map((x: { weight: number }) => Math.abs(x.weight)));
                      return (
                        <div key={c.term} className="grid grid-cols-[1fr_90px_44px] items-center gap-3 text-[13px]">
                          <span className="truncate text-ink-2">{c.term}</span>
                          <Meter value={Math.abs(c.weight) / max} color={c.weight > 0 ? POS : NEG} />
                          <span className="text-right tabular-nums text-subtle">{c.weight > 0 ? "+" : ""}{c.weight.toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>
                </Card>
                <Card>
                  <CardTitle title="Topic mix" subtitle="LDA document-topic distribution" />
                  <div className="space-y-3">
                    {data.topics.map((t: { id: number; label: string; weight: number }) => (
                      <div key={t.id}>
                        <div className="mb-1 flex justify-between text-[13px]"><span className="truncate text-ink-2">{t.label}</span><span className="tabular-nums text-subtle">{pct(t.weight, 0)}</span></div>
                        <Meter value={t.weight} color="var(--ink-2)" />
                      </div>
                    ))}
                  </div>
                </Card>
                <Card>
                  <CardTitle title="Cleaning" subtitle="Regex: HTML, URLs, emails, phone numbers" />
                  <div className="grid grid-cols-2 gap-3 text-[13px]">
                    <div className="rounded-lg bg-line-2 px-3 py-2"><div className="text-subtle">HTML tags</div><div className="text-[18px] font-semibold tabular-nums">{data.cleaning.html_tags_removed}</div></div>
                    <div className="rounded-lg bg-line-2 px-3 py-2"><div className="text-subtle">PII masked</div><div className="text-[18px] font-semibold tabular-nums">{data.cleaning.entities.length}</div></div>
                  </div>
                  {data.cleaning.entities.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {data.cleaning.entities.map((e: { kind: string; value: string }, i: number) => (
                        <div key={i} className="flex items-center gap-2 text-[12.5px]">
                          <ShieldCheck className="h-3.5 w-3.5 text-[#22c55e]" />
                          <Badge tone="outline">{e.kind}</Badge>
                          <span className="truncate font-mono text-muted line-through decoration-subtle">{e.value}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>}
              {tab === "pipeline" && <div className="fade-up">
            <Card>
              <CardTitle title="Preprocessing trace" subtitle="Tokenisation → stop-word removal (negations kept) → lemmatisation → POS tags → integer encoding → padding" />
              <div className="space-y-5">
                <Section title={`Tokens · ${data.pipeline.tokens.length}`}>
                  <TokenRow tokens={data.pipeline.tokens} dim={new Set(data.pipeline.stopwords_removed)} neg={new Set(data.pipeline.negations_kept)} />
                </Section>
                <Section title={`Lemmas · ${data.pipeline.lemmas.length}`}>
                  <TokenRow tokens={data.pipeline.lemmas} neg={new Set(data.pipeline.negations_kept)} />
                </Section>
                <Section title="Part-of-speech tags (universal tagset)">
                  <div className="flex flex-wrap gap-1.5">
                    {data.pipeline.pos.slice(0, 60).map(([w, t]: [string, string], i: number) => (
                      <span key={i} className="inline-flex items-center overflow-hidden rounded-md border border-line text-[12.5px]">
                        <span className="px-1.5 py-0.5 text-ink-2">{w}</span>
                        <span className="border-l border-line bg-line-2 px-1.5 py-0.5 font-mono text-[10.5px] text-muted">{t}</span>
                      </span>
                    ))}
                  </div>
                </Section>
                {data.pipeline.encoded.length > 0 && (
                  <Section title="Integer encoding → padded sequence (deep-learning input)">
                    <div className="overflow-x-auto rounded-lg bg-raise p-3 font-mono text-[12px] leading-relaxed text-muted">
                      [{data.pipeline.padded.join(", ")}]
                    </div>
                    <div className="mt-1.5 text-[12px] text-subtle">Index 0 = padding, 1 = out-of-vocabulary, 2+ = frequency rank in the training vocabulary.</div>
                  </Section>
                )}
              </div>
            </Card>
              </div>}
              {tab === "similar" && <div className="fade-up">
            <Card>
              <CardTitle title="Closest reviews in the corpus" subtitle="TF-IDF vectors, cosine similarity" />
              <div className="grid gap-4 md:grid-cols-3">
                {data.similar.map((s: { id: number; score: number; text: string; label: number }) => (
                  <div key={s.id} className="flex flex-col rounded-xl border border-line p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <SentimentBadge label={s.label} />
                      <span className="text-[12px] tabular-nums text-subtle">cos {s.score.toFixed(3)}</span>
                    </div>
                    <p className="line-clamp-5 text-[13px] leading-relaxed text-ink-2">{s.text}</p>
                  </div>
                ))}
              </div>
              <a href="/app/search" className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink hover:underline">Open similar-review search <ArrowRight className="h-3.5 w-3.5" /></a>
            </Card>
              </div>}
              </Disclosure>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function TokenRow({ tokens, dim, neg }: { tokens: string[]; dim?: Set<string>; neg?: Set<string> }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {tokens.slice(0, 90).map((t, i) => {
        const isNeg = neg?.has(t);
        const isDim = dim?.has(t) && !isNeg;
        return (
          <span key={i} className={
            isNeg ? "rounded-md border border-neg/30 bg-neg-soft px-1.5 py-0.5 text-[12.5px] font-medium text-neg-text"
              : isDim ? "rounded-md px-1.5 py-0.5 text-[12.5px] text-subtle line-through decoration-subtle"
                : "rounded-md bg-line-2 px-1.5 py-0.5 text-[12.5px] text-ink-2"
          }>{t}</span>
        );
      })}
      {tokens.length > 90 && <span className="px-1 text-[12.5px] text-subtle">+{tokens.length - 90} more</span>}
    </div>
  );
}

function strength(p: number, agree: number, total: number) {
  const d = Math.abs(p - 0.5);
  const sure = d > 0.35 && agree === total ? "Very clear" : d > 0.2 ? "Clear" : "Leaning";
  return `${sure} verdict`;
}
