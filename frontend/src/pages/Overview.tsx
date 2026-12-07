import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Database, Layers, Sparkles, Trophy, Type } from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { get, MODEL_COLORS, NEG, num, POS, pct } from "../api";
import { useApi } from "../useApi";
import { Badge, Button, Card, CardTitle, ChartTooltip, ErrorNote, Legend, LoadingBlock, PageHeader, Stat, Textarea } from "../components/ui";

const EXAMPLE = "I expected a lot more. The cinematography is beautiful, but the plot drags and the ending felt rushed. Not worth the hype.";

export default function Overview() {
  const { data, error, loading } = useApi("overview", () => get("/overview"));
  const [text, setText] = useState("");
  const nav = useNavigate();
  const go = () => nav("/analyze", { state: { text: text || EXAMPLE } });

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Understand what reviewers are really saying"
        description="ReviewLens cleans a pile of customer reviews and turns it into sentiment, themes, similar-review search and smart autocomplete, built on classical NLP, statistical models and deep learning."
      />
      {error && <ErrorNote message={`${error}. Start the backend and train the models (see README).`} />}
      {loading && !data && <LoadingBlock rows={3} />}
      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Reviews in corpus" value={num(data.n_reviews)} hint={`${num(data.n_tokens)} tokens after preprocessing`} icon={<Database className="h-4 w-4" />} />
            <Stat label="Vocabulary" value={num(data.vocab_size)} hint={`${Math.round(data.avg_length ?? 0)} words per review on average`} icon={<Type className="h-4 w-4" />} />
            <Stat label="Best test accuracy" value={pct(data.best_model?.accuracy)} hint={data.best_model?.name} icon={<Trophy className="h-4 w-4" />} />
            <Stat label="Topics discovered" value={data.topics.length} hint="LDA on bag-of-words counts" icon={<Layers className="h-4 w-4" />} />
          </div>

          <Card className="relative overflow-hidden">
            <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,#e8f1fc_0%,transparent_70%)]" />
            <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
              <div>
                <div className="mb-1 flex items-center gap-2 text-[13px] font-medium text-ink"><Sparkles className="h-4 w-4" />Try it</div>
                <p className="mb-4 text-[13.5px] text-muted">Paste any review. You will see every model's verdict, the words that drove it, its topics and the closest reviews in the corpus.</p>
                <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go(); }} />
              </div>
              <Button onClick={go} className="lg:mb-0.5">Analyze review <ArrowRight className="h-4 w-4" /></Button>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardTitle title="Model leaderboard" subtitle="Test-set accuracy on held-out reviews, rule-based vs statistical vs deep learning"
                right={<Button variant="ghost" size="sm" onClick={() => nav("/models")}>Details <ArrowRight className="h-3.5 w-3.5" /></Button>} />
              <div className="h-[230px]">
                <ResponsiveContainer>
                  <BarChart data={data.models} layout="vertical" margin={{ left: 8, right: 48 }} barCategoryGap={10}>
                    <XAxis type="number" domain={[0.5, 1]} tickFormatter={(v) => pct(v, 0)} tick={{ fontSize: 12, fill: "#8a8f9b" }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 13, fill: "#2b2f38" }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "#f4f5f7" }} content={<ChartTooltip format={(v) => pct(v, 2)} />} />
                    <Bar dataKey="accuracy" name="Accuracy" radius={[0, 4, 4, 0]} label={{ position: "right", formatter: (v: unknown) => pct(Number(v), 1), fontSize: 12, fill: "#5d6270" }}>
                      {data.models.map((m: { model: string }) => <Cell key={m.model} fill={MODEL_COLORS[m.model]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.models.map((m: { model: string; family: string; name: string }) => (
                  <Badge key={m.model} tone="outline"><span className="h-2 w-2 rounded-[2px]" style={{ background: MODEL_COLORS[m.model] }} />{m.name} · {m.family}</Badge>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <CardTitle title="Themes and how they feel" subtitle="Share of reviews per LDA topic, split by sentiment"
                right={<Button variant="ghost" size="sm" onClick={() => nav("/topics")}>Topics <ArrowRight className="h-3.5 w-3.5" /></Button>} />
              <div className="space-y-3.5">
                {[...data.topics].sort((a: { share: number }, b: { share: number }) => b.share - a.share).slice(0, 7).map((t: { label: string; share: number; positive_share: number }) => (
                  <div key={t.label}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="truncate font-medium text-ink">{t.label}</span>
                      <span className="shrink-0 tabular-nums text-subtle">{pct(t.share, 0)} of reviews</span>
                    </div>
                    <div className="flex h-2 gap-[2px] overflow-hidden rounded-full">
                      <div style={{ width: `${t.positive_share * 100}%`, background: POS }} />
                      <div style={{ width: `${(1 - t.positive_share) * 100}%`, background: NEG }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5"><Legend items={[{ label: "Positive", color: POS }, { label: "Negative", color: NEG }]} /></div>
            </Card>
          </div>

          {data.distinctive && (
            <Card>
              <CardTitle title="What separates praise from criticism" subtitle="Words most over-represented in positive vs negative reviews (smoothed log-odds ratio)" />
              <div className="grid gap-8 md:grid-cols-2">
                {(["positive", "negative"] as const).map((side) => (
                  <div key={side}>
                    <div className="mb-3 flex items-center gap-2 text-[12.5px] font-medium text-muted">
                      <span className="h-2 w-2 rounded-full" style={{ background: side === "positive" ? POS : NEG }} />
                      {side === "positive" ? "Signals praise" : "Signals criticism"}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {data.distinctive[side].slice(0, 22).map((w: { term: string; score: number }) => (
                        <span key={w.term} className="rounded-lg border border-line px-2.5 py-1 text-[13px] text-ink-2"
                          style={{ background: `rgba(${side === "positive" ? "37,125,224" : "232,101,42"},${0.05 + 0.13 * (w.score / data.distinctive[side][0].score)})` }}>
                          {w.term}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
