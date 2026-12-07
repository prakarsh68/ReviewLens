import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { get, NEG, POS, pct, post } from "../api";
import { useAction, useApi } from "../useApi";
import {
  Button, Card, CardTitle, ChartTooltip, ErrorNote, Legend, LoadingBlock, Meter, PageHeader, Segmented, SentimentBadge, Spinner, Textarea,
} from "../components/ui";

type Topic = { id: number; name: string; label: string; terms: { term: string; weight: number }[]; share: number; positive_share: number | null; n_docs: number; examples: { id: number; text: string; label: number }[] };

export default function Topics() {
  const { data, error, loading } = useApi("topics", () => get("/topics"));
  const [method, setMethod] = useState<"lda" | "lsa">("lda");
  const [open, setOpen] = useState<number | null>(null);
  const [text, setText] = useState("");
  const infer = useAction((t: string) => post("/topics/infer", { text: t }));

  const topics: Topic[] = data ? data.methods[method].topics : [];
  return (
    <>
      <PageHeader eyebrow="Explore" title="Topic discovery"
        description="Two unsupervised views of the same corpus. LSA factorises the TF-IDF matrix with truncated SVD; LDA is a probabilistic model of topics as word distributions, fitted on bag-of-words counts."
        actions={<Segmented value={method} onChange={(m) => { setMethod(m); setOpen(null); }} options={[{ value: "lda", label: "LDA" }, { value: "lsa", label: "LSA" }]} />} />
      {error && <ErrorNote message={error} />}
      {loading && !data && <LoadingBlock rows={4} />}
      {data && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardTitle title="Choosing the number of topics" subtitle={`c_v coherence for k = ${data.sweep.map((s: { k: number }) => s.k).join(", ")} (higher is more interpretable). k = ${data.k} was kept.`}
                right={<Legend items={[{ label: "LDA", color: "var(--m-logreg)" }, { label: "LSA", color: "var(--m-vader)" }]} />} />
              <div className="h-[220px]">
                <ResponsiveContainer>
                  <LineChart data={data.sweep} margin={{ left: -8, right: 12, top: 8 }}>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="k" tick={{ fontSize: 12, fill: "var(--subtle)" }} axisLine={false} tickLine={false} label={{ value: "topics (k)", position: "insideBottomRight", offset: -2, fontSize: 11, fill: "var(--subtle)" }} />
                    <YAxis domain={["auto", "auto"]} tick={{ fontSize: 12, fill: "var(--subtle)" }} axisLine={false} tickLine={false} tickFormatter={(v) => v.toFixed(2)} />
                    <Tooltip content={<ChartTooltip format={(v) => v.toFixed(3)} />} labelFormatter={(l) => `k = ${l}`} />
                    <Line type="monotone" dataKey="lda_coherence" name="LDA" stroke="var(--m-logreg)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--surface)" }} activeDot={{ r: 5 }} />
                    <Line type="monotone" dataKey="lsa_coherence" name="LSA" stroke="var(--m-vader)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "var(--surface)" }} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardTitle title="Topics for your text" subtitle="Infer the topic mix of any review" />
              <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="A terrifying haunted house story with great special effects…" />
              <Button className="mt-3 w-full" variant="secondary" disabled={!text.trim() || infer.loading} onClick={() => infer.run(text)}>{infer.loading && <Spinner />}Infer topics</Button>
              {infer.data && (
                <div className="mt-4 space-y-2.5">
                  {infer.data[method].slice(0, 4).map((t: { id: number; label: string; weight: number }) => (
                    <div key={t.id} className="text-[13px]">
                      <div className="mb-1 flex justify-between"><span className="truncate text-ink-2">{t.label}</span><span className="tabular-nums text-subtle">{pct(t.weight, 0)}</span></div>
                      <Meter value={t.weight} color="var(--ink-2)" height={4} />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {topics.map((t) => {
              const maxW = t.terms[0]?.weight || 1;
              return (
                <Card key={`${method}${t.id}`} className="flex flex-col">
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">Topic {t.id + 1}</div>
                      <div className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-ink">{t.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[18px] font-semibold tabular-nums tracking-[-0.02em]">{pct(t.share, 0)}</div>
                      <div className="text-[11.5px] text-subtle">of reviews</div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {t.terms.slice(0, 8).map((w) => (
                      <div key={w.term} className="grid grid-cols-[96px_1fr] items-center gap-3 text-[12.5px]">
                        <span className="truncate text-ink-2">{w.term}</span>
                        <Meter value={w.weight / maxW} color={method === "lda" ? "var(--m-logreg)" : "var(--m-vader)"} height={4} />
                      </div>
                    ))}
                  </div>
                  {t.positive_share != null && (
                    <div className="mt-5">
                      <div className="mb-1.5 flex justify-between text-[12px] text-muted"><span>Sentiment of these reviews</span><span className="tabular-nums">{pct(t.positive_share, 0)} positive</span></div>
                      <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-full">
                        <div style={{ width: `${t.positive_share * 100}%`, background: POS }} />
                        <div style={{ width: `${(1 - t.positive_share) * 100}%`, background: NEG }} />
                      </div>
                    </div>
                  )}
                  <button onClick={() => setOpen(open === t.id ? null : t.id)} className="mt-4 self-start text-[12.5px] font-medium text-muted hover:text-ink">
                    {open === t.id ? "Hide examples" : "Show example reviews"}
                  </button>
                  {open === t.id && (
                    <div className="mt-3 space-y-3 border-t border-line-2 pt-3">
                      {t.examples.map((e) => (
                        <div key={e.id} className="text-[12.5px] leading-relaxed text-ink-2">
                          <SentimentBadge label={e.label} className="mb-1" />
                          <p className="line-clamp-4">{e.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
          {method === "lsa" && (
            <p className="text-[12.5px] text-muted">LSA components are orthogonal directions of variance, not probability distributions. Later components often mix opposing word groups, which is why LDA usually gives cleaner themes. Explained variance of the first components: {data.methods.lsa.explained_variance.slice(0, 5).map((v: number) => pct(v, 2)).join(", ")}.</p>
          )}
        </div>
      )}
    </>
  );
}
