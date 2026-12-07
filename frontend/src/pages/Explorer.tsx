import { useState } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { get, NEG, num, POS, pct } from "../api";
import { useApi } from "../useApi";
import WordCloud from "../components/WordCloud";
import { Card, CardTitle, ChartTooltip, ErrorNote, LoadingBlock, Meter, PageHeader, Segmented, Stat, Tabs } from "../components/ui";

const POS_NAMES: Record<string, string> = {
  NOUN: "Noun", VERB: "Verb", ADJ: "Adjective", ADV: "Adverb", PRON: "Pronoun", DET: "Determiner",
  ADP: "Adposition", CONJ: "Conjunction", PRT: "Particle", NUM: "Numeral", X: "Other", ".": "Punctuation",
};

export default function Explorer() {
  const { data, error, loading } = useApi("explore", () => get("/explore"));
  const [tab, setTab] = useState<"vocab" | "grammar" | "morph">("vocab");
  const [cloud, setCloud] = useState<"all" | "positive" | "negative">("all");

  return (
    <>
      <PageHeader eyebrow="Explore" title="Text explorer"
        description="What the corpus looks like after cleaning and preprocessing: frequent and distinctive words, parts of speech, review lengths, and stemming vs lemmatisation." />
      {error && <ErrorNote message={error} />}
      {loading && !data && <LoadingBlock rows={4} />}
      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Stat label="Reviews" value={num(data.n_reviews)} hint={`${num(data.label_counts?.["1"])} positive · ${num(data.label_counts?.["0"])} negative`} />
            <Stat label="Tokens (after preprocessing)" value={`${(data.n_tokens / 1e6).toFixed(2)}M`} hint={`${data.tokens_per_review.toFixed(0)} per review`} />
            <Stat label="Distinct lemmas" value={num(data.vocab_size)} hint="negations kept as tokens" />
            <Stat label="Median review length" value={`${data.length.median.toFixed(0)}`} hint={`words · mean ${data.length.mean.toFixed(0)}`} />
          </div>

          <Tabs value={tab} onChange={setTab} className="mb-0" tabs={[{ value: "vocab", label: "Vocabulary" }, { value: "grammar", label: "Grammar & length" }, { value: "morph", label: "Stems, lemmas & bigrams" }]} />
          {tab === "vocab" && <div className="fade-up space-y-6">
          <Card>
            <CardTitle title="Word cloud" subtitle="Lemmas after stop-word removal; size is frequency"
              right={<Segmented size="sm" value={cloud} onChange={setCloud} options={[{ value: "all", label: "All" }, { value: "positive", label: "Positive" }, { value: "negative", label: "Negative" }]} />} />
            <WordCloud words={data.cloud[cloud]} color={cloud === "positive" ? "var(--pos-text)" : cloud === "negative" ? "var(--neg-text)" : "var(--ink)"} max={80} />
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardTitle title="Top keywords" subtitle="Most frequent lemmas in the whole corpus" />
              <div className="h-[420px]">
                <ResponsiveContainer>
                  <BarChart data={data.top_keywords.slice(0, 16)} layout="vertical" margin={{ left: 4, right: 16 }} barCategoryGap={4}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="term" width={90} tick={{ fontSize: 12.5, fill: "var(--ink-2)" }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} />
                    <Bar dataKey="count" name="Occurrences" fill="var(--ink-2)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardTitle title="Distinctive words" subtitle="Log-odds of appearing in positive vs negative reviews" />
              <div className="grid grid-cols-2 gap-6">
                {(["positive", "negative"] as const).map((side) => {
                  const items = data.distinctive[side].slice(0, 14);
                  const max = items[0]?.score ?? 1;
                  return (
                    <div key={side}>
                      <div className="mb-3 text-[12px] font-medium" style={{ color: side === "positive" ? "var(--pos-text)" : "var(--neg-text)" }}>{side === "positive" ? "Positive" : "Negative"}</div>
                      <div className="space-y-2.5">
                        {items.map((w: { term: string; score: number }) => (
                          <div key={w.term} className="text-[13px]">
                            <div className="mb-1 flex justify-between"><span className="text-ink-2">{w.term}</span><span className="tabular-nums text-subtle">{w.score.toFixed(2)}</span></div>
                            <Meter value={w.score / max} color={side === "positive" ? POS : NEG} height={4} />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
          </div>}

          {tab === "grammar" && <div className="fade-up">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardTitle title="Parts of speech" subtitle="NLTK perceptron tagger, universal tagset, 1,500-review sample (tagged corpus)" />
              <div className="h-[300px]">
                <ResponsiveContainer>
                  <BarChart data={data.pos.filter((p: { tag: string }) => p.tag !== ".").map((p: { tag: string; share: number }) => ({ ...p, name: POS_NAMES[p.tag] ?? p.tag }))} margin={{ left: -12 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} interval={0} angle={-30} textAnchor="end" height={56} />
                    <YAxis tickFormatter={(v) => pct(v, 0)} tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip format={(v) => pct(v, 1)} />} />
                    <Bar dataKey="share" name="Share of tokens" fill="var(--m-logreg)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 text-[12px] font-medium text-muted">Most frequent adjectives</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {data.top_adjectives.map((a: { term: string; count: number }) => (
                  <span key={a.term} className="rounded-md bg-line-2 px-2 py-0.5 text-[12.5px] text-ink-2">{a.term} <span className="text-subtle">{num(a.count)}</span></span>
                ))}
              </div>
            </Card>
            <Card>
              <CardTitle title="Review length" subtitle="Words per cleaned review; the LSTM input is truncated to 250 tokens" />
              <div className="h-[300px]">
                <ResponsiveContainer>
                  <BarChart data={data.length.bins} margin={{ left: -6 }} barCategoryGap={3}>
                    <XAxis dataKey="bin" tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} />
                    <Bar dataKey="count" name="Reviews" radius={[4, 4, 0, 0]}>
                      {data.length.bins.map((b: { bin: string }) => <Cell key={b.bin} fill="var(--ink-2)" />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
          </div>}

          {tab === "morph" && <div className="fade-up">
          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardTitle title="Stemming vs lemmatisation" subtitle="Porter stemmer chops suffixes; WordNet lemmatiser maps to dictionary forms" />
              <div className="mb-5 grid grid-cols-3 gap-3">
                {[["Raw word types", data.stem_vs_lemma.vocab_raw], ["After stemming", data.stem_vs_lemma.vocab_stem], ["After lemmatising", data.stem_vs_lemma.vocab_lemma]].map(([l, v]) => (
                  <div key={l as string} className="rounded-xl bg-line-2 px-4 py-3">
                    <div className="text-[12px] text-muted">{l}</div>
                    <div className="mt-1 text-[22px] font-semibold tabular-nums tracking-[-0.02em]">{num(v as number)}</div>
                  </div>
                ))}
              </div>
              <div className="overflow-hidden rounded-xl border border-line">
                <table className="w-full text-[13px]">
                  <thead className="bg-raise text-left text-[11.5px] uppercase tracking-wider text-subtle">
                    <tr><th className="px-4 py-2 font-medium">Word</th><th className="px-4 py-2 font-medium">Porter stem</th><th className="px-4 py-2 font-medium">WordNet lemma</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line-2">
                    {data.stem_vs_lemma.examples.slice(0, 12).map((e: { word: string; stem: string; lemma: string }) => (
                      <tr key={e.word}><td className="px-4 py-2 text-ink">{e.word}</td><td className="px-4 py-2 font-mono text-[12.5px] text-neg-text">{e.stem}</td><td className="px-4 py-2 font-mono text-[12.5px] text-pos-text">{e.lemma}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            <Card className="lg:col-span-2">
              <CardTitle title="Top bigrams" subtitle="Adjacent lemma pairs (collocations)" />
              <div className="space-y-2">
                {data.top_bigrams.slice(0, 16).map((b: { term: string; count: number }) => (
                  <div key={b.term} className="grid grid-cols-[1fr_80px_52px] items-center gap-3 text-[13px]">
                    <span className="truncate text-ink-2">{b.term}</span>
                    <Meter value={b.count / data.top_bigrams[0].count} color="var(--m-lstm)" height={4} />
                    <span className="text-right tabular-nums text-subtle">{num(b.count)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
          </div>}
        </div>
      )}
    </>
  );
}
