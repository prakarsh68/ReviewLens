import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { get, MODEL_COLORS, NEG, num, POS, pct } from "../api";
import { useApi } from "../useApi";
import { Badge, Card, CardTitle, ChartTooltip, ErrorNote, Legend, LoadingBlock, Meter, PageHeader, Segmented, SentimentBadge, Tabs } from "../components/ui";

type Row = { model: string; name: string; family: string; features: string; accuracy: number; precision: number; recall: number; f1: number; confusion: number[][]; train_seconds: number; epochs_run?: number; params?: number };
const ERR_LABEL: Record<string, string> = { negation: "Heavy negation", mixed: "Mixed / contrastive", sarcasm: "Sarcasm cues", other: "Other" };

function Confusion({ m, color }: { m: number[][]; color: string }) {
  const total = m.flat().reduce((a, b) => a + b, 0);
  const cells = [["TN", m[0][0]], ["FP", m[0][1]], ["FN", m[1][0]], ["TP", m[1][1]]] as const;
  const max = Math.max(...m.flat());
  return (
    <div>
      <div className="grid grid-cols-[52px_1fr_1fr] gap-1 text-[11.5px]">
        <span />
        <span className="text-center text-subtle">pred −</span>
        <span className="text-center text-subtle">pred +</span>
        {[0, 1].map((r) => [
          <span key={`l${r}`} className="flex items-center text-subtle">{r === 0 ? "true −" : "true +"}</span>,
          ...[0, 1].map((c) => {
            const [lab, v] = cells[r * 2 + c];
            const diag = r === c;
            return (
              <div key={`${r}${c}`} className="rounded-lg px-2 py-2.5 text-center"
                style={{ background: diag ? `color-mix(in srgb, ${color} ${Math.round(14 + (v / max) * 40)}%, transparent)` : "var(--surface-2)" }}>
                <div className="text-[15px] font-semibold tabular-nums text-ink">{num(v)}</div>
                <div className="text-[10.5px] text-muted">{lab} · {pct(v / total, 0)}</div>
              </div>
            );
          }),
        ])}
      </div>
    </div>
  );
}

export default function Models() {
  const { data, error, loading } = useApi("models", () => get("/models"));
  const [curve, setCurve] = useState<"accuracy" | "loss">("accuracy");
  const [tab, setTab] = useState<"leaderboard" | "confusion" | "training" | "insights">("leaderboard");
  const [errCat, setErrCat] = useState<string>("negation");

  if (error) return <ErrorNote message={error} />;
  if (loading || !data) return <><PageHeader eyebrow="Evaluate" title="Models" /><LoadingBlock rows={4} /></>;
  const rows: Row[] = data.table;
  const metrics = ["accuracy", "precision", "recall", "f1"].map((m) => ({
    metric: m === "f1" ? "F1" : m[0].toUpperCase() + m.slice(1),
    ...Object.fromEntries(rows.map((r) => [r.model, (r as unknown as Record<string, number>)[m]])),
  }));
  const deepNames = Object.keys(data.history ?? {});
  const cats = Object.keys(data.errors?.examples ?? {});

  return (
    <>
      <PageHeader eyebrow="Evaluate" title="Model comparison"
        description={<>Every sentiment model, scored on the same stratified test split of {num(data.split_sizes?.test)} reviews (train {num(data.split_sizes?.train)} · validation {num(data.split_sizes?.val)}).</>} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: "leaderboard", label: "Leaderboard" },
        { value: "confusion", label: "Confusion matrices" },
        ...(deepNames.length ? [{ value: "training" as const, label: "Training curves" }] : []),
        { value: "insights", label: "Insights & errors" },
      ]} />
      <div className="space-y-6">
        {tab === "leaderboard" && <div className="fade-up space-y-6">
        <Card pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13.5px]">
              <thead className="border-b border-line text-[11.5px] uppercase tracking-wider text-subtle">
                <tr>
                  <th className="px-6 py-3 font-medium">Model</th><th className="px-3 py-3 font-medium">Approach</th>
                  <th className="px-3 py-3 text-right font-medium">Accuracy</th><th className="px-3 py-3 text-right font-medium">Precision</th>
                  <th className="px-3 py-3 text-right font-medium">Recall</th><th className="px-3 py-3 text-right font-medium">F1</th>
                  <th className="px-6 py-3 text-right font-medium">Train time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {rows.map((r, i) => (
                  <tr key={r.model} className="hover:bg-raise">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: MODEL_COLORS[r.model] }} />
                        <span className="font-medium text-ink">{r.name}</span>
                        {i === 0 && <Badge tone="accent">Best</Badge>}
                      </div>
                      <div className="ml-5 text-[12px] text-subtle">{r.features}</div>
                    </td>
                    <td className="px-3 py-3.5"><Badge tone="outline">{r.family}</Badge></td>
                    {(["accuracy", "precision", "recall", "f1"] as const).map((m) => (
                      <td key={m} className="px-3 py-3.5 text-right tabular-nums">{pct(r[m], 1)}</td>
                    ))}
                    <td className="px-6 py-3.5 text-right tabular-nums text-muted">{r.train_seconds ? `${r.train_seconds.toFixed(r.train_seconds < 10 ? 1 : 0)} s` : "none"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardTitle title="Metrics side by side" subtitle="Accuracy, precision, recall and F1 on the positive class"
            right={<Legend items={rows.map((r) => ({ label: r.name, color: MODEL_COLORS[r.model] }))} />} />
          <div className="h-[280px]">
            <ResponsiveContainer>
              <BarChart data={metrics} barGap={2} barCategoryGap="22%" margin={{ left: -4 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="metric" tick={{ fontSize: 12.5, fill: "var(--ink-2)" }} axisLine={false} tickLine={false} />
                <YAxis domain={[0.5, 1]} allowDataOverflow tickFormatter={(v) => pct(v, 0)} tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip format={(v) => pct(v, 2)} />} />
                {rows.map((r) => <Bar key={r.model} dataKey={r.model} name={r.name} fill={MODEL_COLORS[r.model]} radius={[4, 4, 0, 0]} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        </div>}

        {tab === "confusion" && <div className="fade-up">
        <div>
          
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {rows.map((r) => (
              <Card key={r.model} className="!p-4">
                <div className="mb-3 flex items-center gap-2 text-[13px] font-medium"><span className="h-2 w-2 rounded-[2px]" style={{ background: MODEL_COLORS[r.model] }} />{r.name}</div>
                <Confusion m={r.confusion} color={MODEL_COLORS[r.model]} />
              </Card>
            ))}
          </div>
        </div>
        </div>}

        {tab === "training" && <div className="fade-up">
        {deepNames.length > 0 && (
          <Card>
            <CardTitle title="Training curves" subtitle={`Keras, Adam, batch 128, early stopping on validation loss (patience 2, best weights restored). Vocabulary ${num(data.deep_config?.vocab_size)}, sequences padded to ${data.deep_config?.max_len}.`}
              right={<Segmented size="sm" value={curve} onChange={setCurve} options={[{ value: "accuracy", label: "Accuracy" }, { value: "loss", label: "Loss" }]} />} />
            <div className="grid gap-6 md:grid-cols-2">
              {deepNames.map((n) => {
                const h = data.history[n];
                const pts = h[curve].map((v: number, i: number) => ({ epoch: i + 1, train: v, val: h[`val_${curve}`][i] }));
                const row = rows.find((r) => r.model === n);
                return (
                  <div key={n}>
                    <div className="mb-2 flex items-center justify-between text-[13px]">
                      <span className="font-medium">{row?.name}</span>
                      <span className="text-subtle">{num(row?.params)} params · {row?.epochs_run} epochs · {row?.train_seconds.toFixed(0)} s</span>
                    </div>
                    <div className="h-[200px]">
                      <ResponsiveContainer>
                        <LineChart data={pts} margin={{ left: -10, right: 8, top: 6 }}>
                          <CartesianGrid stroke="var(--line)" vertical={false} />
                          <XAxis dataKey="epoch" tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} />
                          <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} tickFormatter={(v) => v.toFixed(2)} />
                          <Tooltip content={<ChartTooltip format={(v) => v.toFixed(4)} />} labelFormatter={(l) => `Epoch ${l}`} />
                          <Line dataKey="train" name="Train" stroke={MODEL_COLORS[n]} strokeWidth={2} dot={{ r: 3.5, fill: "var(--surface)", strokeWidth: 2 }} />
                          <Line dataKey="val" name="Validation" stroke="var(--subtle)" strokeDasharray="5 4" strokeWidth={2} dot={{ r: 3.5, fill: "var(--surface)", strokeWidth: 2 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3"><Legend items={[{ label: "Train (model colour)", color: "var(--ink-2)" }, { label: "Validation (dashed)", color: "var(--subtle)" }]} /></div>
          </Card>
        )}
        </div>}

        {tab === "insights" && <div className="fade-up">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardTitle title="What logistic regression learned" subtitle="Largest coefficients on TF-IDF features, unigrams and bigrams" />
            <div className="grid grid-cols-2 gap-6">
              {(["positive", "negative"] as const).map((side) => {
                const items = data.top_features[side].slice(0, 14);
                const max = Math.abs(items[0].weight);
                return (
                  <div key={side}>
                    <div className="mb-2.5"><SentimentBadge label={side} /></div>
                    <div className="space-y-2">
                      {items.map((f: { term: string; weight: number }) => (
                        <div key={f.term} className="text-[12.5px]">
                          <div className="mb-0.5 flex justify-between"><span className="truncate text-ink-2">{f.term}</span><span className="tabular-nums text-subtle">{f.weight.toFixed(1)}</span></div>
                          <Meter value={Math.abs(f.weight) / max} color={side === "positive" ? POS : NEG} height={4} />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          <Card>
            <CardTitle title="Error analysis" subtitle={`${num(data.errors.n_errors)} of ${num(data.errors.n_total)} test reviews misclassified by logistic regression, tagged by heuristic`} />
            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(data.errors.counts as Record<string, number>).map(([k, v]) => (
                <button key={k} onClick={() => setErrCat(k)} className={`rounded-xl border px-3 py-2.5 text-left transition ${errCat === k ? "border-ink bg-card" : "border-line bg-raise hover:border-subtle"}`}>
                  <div className="text-[11.5px] text-muted">{ERR_LABEL[k] ?? k}</div>
                  <div className="text-[18px] font-semibold tabular-nums">{num(v)}</div>
                </button>
              ))}
            </div>
            <div className="space-y-3">
              {(data.errors.examples[cats.includes(errCat) ? errCat : cats[0]] ?? []).map((e: { text: string; true: number; pred: number; confidence: number }, i: number) => (
                <div key={i} className="rounded-xl border border-line p-3.5">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                    <span>Truth</span><SentimentBadge label={e.true} />
                    <span className="ml-2">Predicted</span><SentimentBadge label={e.pred} />
                    <span className="ml-auto tabular-nums">{pct(e.confidence, 0)} confident</span>
                  </div>
                  <p className="line-clamp-4 text-[12.5px] leading-relaxed text-ink-2">{e.text}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
        </div>}
      </div>
    </>
  );
}
