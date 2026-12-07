import { useRef, useState } from "react";
import { FileUp, Globe, ClipboardList, UploadCloud } from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { NEG, POS, num, pct, post, upload } from "../api";
import { useAction } from "../useApi";
import WordCloud from "../components/WordCloud";
import {
  Badge, Button, Card, CardTitle, ChartTooltip, ConfidenceRow, Empty, ErrorNote, Input, Legend, LoadingBlock,
  PageHeader, Segmented, SentimentBadge, Spinner, Stat, Textarea,
} from "../components/ui";

type Mode = "upload" | "scrape" | "paste";
const PASTE_EXAMPLE = `Battery life is fantastic, easily two days.
Delivery took three weeks and the box was crushed.
Great value for the price, would buy again.
The screen cracked after a week. Customer service never replied.
Not bad at all, the sound quality surprised me.`;

export default function DataStudio() {
  const [mode, setMode] = useState<Mode>("upload");
  const [url, setUrl] = useState("");
  const [selector, setSelector] = useState("");
  const [paste, setPaste] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [filter, setFilter] = useState<"all" | "pos" | "neg">("all");
  const fileRef = useRef<HTMLInputElement>(null);
  const action = useAction(async (m: Mode) => {
    if (m === "upload") return upload("/batch/upload", file!);
    if (m === "scrape") return post("/batch/scrape", { url, selector: selector || null });
    return post("/batch/text", { text: paste || PASTE_EXAMPLE });
  });
  const r = action.data;
  const canRun = mode === "upload" ? !!file : mode === "scrape" ? /^https?:\/\//.test(url) : true;

  const rows = (r?.rows ?? []).filter((x: { positive: number }) => filter === "all" || (filter === "pos" ? x.positive >= 0.5 : x.positive < 0.5));
  const hist = (r?.histogram ?? []).map((c: number, i: number) => ({ bin: `${i * 10}–${i * 10 + 10}%`, count: c, fill: i >= 5 ? POS : NEG }));

  return (
    <>
      <PageHeader eyebrow="Bulk analysis" title="Analyse many reviews at once"
        description="Bring your own reviews. Upload a CSV, scrape a page (robots.txt is respected) or paste lines of text, and get one summary report." />

      <Card>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Segmented<Mode> value={mode} onChange={setMode} options={[
            { value: "upload", label: <span className="inline-flex items-center gap-1.5"><FileUp className="h-3.5 w-3.5" />Upload CSV</span> },
            { value: "scrape", label: <span className="inline-flex items-center gap-1.5"><Globe className="h-3.5 w-3.5" />Scrape URL</span> },
            { value: "paste", label: <span className="inline-flex items-center gap-1.5"><ClipboardList className="h-3.5 w-3.5" />Paste text</span> },
          ]} />
          <span className="text-[12.5px] text-subtle">Up to 5,000 reviews per batch</span>
        </div>

        {mode === "upload" && (
          <button onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
            className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-line bg-raise px-6 py-10 text-center transition hover:border-subtle hover:bg-card">
            <UploadCloud className="mb-3 h-7 w-7 text-subtle" strokeWidth={1.5} />
            <div className="text-[14px] font-medium text-ink">{file ? file.name : "Drop a CSV here or click to browse"}</div>
            <div className="mt-1 text-[12.5px] text-muted">
              {file ? `${(file.size / 1024).toFixed(0)} KB` : "Any CSV with a text column (review, text, content…). Optional rating or sentiment column."}
            </div>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </button>
        )}
        {mode === "scrape" && (
          <div className="grid gap-3 md:grid-cols-[1fr_260px]">
            <Input placeholder="https://example.com/product/reviews" value={url} onChange={(e) => setUrl(e.target.value)} />
            <Input placeholder="CSS selector (optional), e.g. .review p" value={selector} onChange={(e) => setSelector(e.target.value)} />
            <p className="text-[12.5px] text-muted md:col-span-2">requests + BeautifulSoup. Review-like blocks are detected automatically; give a selector for precise extraction. Pages that disallow bots in robots.txt are refused.</p>
          </div>
        )}
        {mode === "paste" && (
          <Textarea rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={PASTE_EXAMPLE} />
        )}

        <div className="mt-5 flex justify-end">
          <Button disabled={!canRun || action.loading} onClick={() => action.run(mode)}>
            {action.loading && <Spinner />} Run analysis
          </Button>
        </div>
      </Card>

      <div className="mt-6 space-y-6">
        {action.error && <ErrorNote message={action.error} />}
        {action.loading && !r && <LoadingBlock rows={2} />}
        {!r && !action.loading && !action.error && (
          <Empty icon={<UploadCloud className="h-6 w-6" />} title="No batch analyzed yet" text="Pick a source above. With no input, Paste text runs on five sample product reviews." />
        )}
        {r && (
          <>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <Stat label="Reviews analyzed" value={num(r.n)} hint={<span className="truncate">{r.source}</span>} />
              <Stat label="Positive" value={pct(r.positive_share, 0)} hint={`${num(Math.round(r.n * r.positive_share))} reviews`} />
              <Stat label="Negative" value={pct(1 - r.positive_share, 0)} hint={`${num(r.n - Math.round(r.n * r.positive_share))} reviews`} />
              <Stat label="Overall mood" value={r.positive_share >= 0.65 ? "Positive" : r.positive_share <= 0.35 ? "Negative" : "Mixed"} hint={r.topics?.[0] ? `Most discussed: ${r.topics[0].label}` : undefined} />
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardTitle title="How positive the reviews read" subtitle="Number of reviews, from clearly negative (left) to clearly positive (right)" />
                <div className="h-[220px]">
                  <ResponsiveContainer>
                    <BarChart data={hist} barCategoryGap={2}>
                      <XAxis dataKey="bin" tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} interval={1} />
                      <YAxis tick={{ fontSize: 11, fill: "var(--subtle)" }} axisLine={false} tickLine={false} width={36} />
                      <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip />} />
                      <Bar dataKey="count" name="Reviews" radius={[4, 4, 0, 0]}>
                        {hist.map((h: { bin: string; fill: string }) => <Cell key={h.bin} fill={h.fill} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2"><Legend items={[{ label: "Predicted negative", color: NEG }, { label: "Predicted positive", color: POS }]} /></div>
              </Card>
              <Card>
                <CardTitle title="Themes in this batch" subtitle="Dominant LDA topic per review, with its positive share" />
                {r.topics.length === 0 ? <div className="text-[13px] text-muted">No topics</div> : (
                  <div className="space-y-3">
                    {r.topics.slice(0, 7).map((t: { label: string; count: number; positive_share: number }) => (
                      <div key={t.label} className="grid grid-cols-[1fr_120px_48px] items-center gap-3 text-[13px]">
                        <span className="truncate text-ink-2">{t.label}</span>
                        <div className="flex h-2 gap-[2px] overflow-hidden rounded-full">
                          <div style={{ width: `${t.positive_share * 100}%`, background: POS }} />
                          <div style={{ width: `${(1 - t.positive_share) * 100}%`, background: NEG }} />
                        </div>
                        <span className="text-right tabular-nums text-subtle">{t.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card><CardTitle title="Praised" subtitle="Top terms in positive reviews" /><WordCloud words={r.positive_keywords} color="var(--pos-text)" max={30} /></Card>
              <Card><CardTitle title="Criticised" subtitle="Top terms in negative reviews" /><WordCloud words={r.negative_keywords} color="var(--neg-text)" max={30} /></Card>
            </div>
            <Card pad={false}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
                <div>
                  <h2 className="text-[15px] font-semibold">Reviews</h2>
                  <p className="text-[12.5px] text-muted">Showing {rows.length} of the first {r.rows.length}</p>
                </div>
                <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "pos", label: "Positive" }, { value: "neg", label: "Negative" }]} />
              </div>
              <div className="scrollbar-thin max-h-[520px] overflow-y-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="sticky top-0 bg-raise text-[11.5px] uppercase tracking-wider text-subtle">
                    <tr><th className="px-6 py-2.5 font-medium">Review</th><th className="px-3 py-2.5 font-medium">Topic</th><th className="px-3 py-2.5 font-medium">Sentiment</th><th className="px-6 py-2.5 font-medium">Confidence</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line-2">
                    {rows.map((x: { i: number; text: string; topic: string; positive: number }) => (
                      <tr key={x.i} className="align-top hover:bg-raise">
                        <td className="max-w-[560px] px-6 py-3 text-ink-2"><span className="line-clamp-2">{x.text}</span></td>
                        <td className="px-3 py-3"><Badge tone="outline">{x.topic ?? "—"}</Badge></td>
                        <td className="px-3 py-3"><SentimentBadge label={x.positive >= 0.5 ? "positive" : "negative"} /></td>
                        <td className="px-6 py-3"><ConfidenceRow positive={x.positive} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
