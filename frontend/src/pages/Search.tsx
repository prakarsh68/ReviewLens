import { useState } from "react";
import { FileSearch, Search as SearchIcon } from "lucide-react";
import { get, post } from "../api";
import { useAction, useApi } from "../useApi";
import { Badge, Button, Card, CardTitle, Empty, ErrorNote, Input, Meter, PageHeader, Segmented, SentimentBadge, Spinner } from "../components/ui";

const QUERIES = ["terrible acting and a boring plot", "beautiful cinematography and soundtrack", "scary horror with great special effects",
  "funny romantic comedy", "waste of money", "heartwarming family movie", "confusing ending", "brilliant performance by the lead actor",
  "low budget zombie film", "historical war drama"];

function highlight(text: string, terms: string[]) {
  if (!terms.length) return text;
  const stems = terms.filter((t) => !t.includes(" ")).map((t) => t.slice(0, Math.max(3, t.length - 1)));
  if (!stems.length) return text;
  const re = new RegExp(`\\b(${stems.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})[a-z]*`, "gi");
  const parts = text.split(re);
  return parts.map((p, i) => (i % 2 === 1 ? <mark key={i} className="rounded bg-accent-soft px-0.5 text-ink">{p}</mark> : p));
}

export default function Search() {
  const [q, setQ] = useState("");
  const [sent, setSent] = useState<"any" | "1" | "0">("any");
  const [k, setK] = useState(5);
  const act = useAction((query: string, s: string, kk: number) => post("/search", { query, k: kk, sentiment: s === "any" ? null : Number(s) }));
  const toy = useApi("tfidf", () => get("/tfidf-example"));
  const go = (query = q) => { if (query.trim()) { setQ(query); act.run(query, sent, k); } };

  return (
    <>
      <PageHeader eyebrow="Explore" title="Similar-review search"
        description="Every review is a TF-IDF vector over unigrams and bigrams. Your query is preprocessed the same way and ranked by cosine similarity." />
      <Card>
        <form onSubmit={(e) => { e.preventDefault(); go(); }} className="flex flex-wrap gap-3">
          <div className="relative min-w-[260px] flex-1">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <Input className="h-11 pl-10 text-[15px]" placeholder="Describe the review you are looking for…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Segmented value={sent} onChange={(v) => { setSent(v); if (q) act.run(q, v, k); }} options={[{ value: "any", label: "Any" }, { value: "1", label: "Positive" }, { value: "0", label: "Negative" }]} />
          <select value={k} onChange={(e) => setK(Number(e.target.value))} className="h-11 rounded-lg border border-line bg-card px-3 text-[13.5px] text-ink outline-none">
            {[5, 10, 20].map((n) => <option key={n} value={n}>Top {n}</option>)}
          </select>
          <Button type="submit" className="h-11" disabled={act.loading}>{act.loading ? <Spinner /> : null}Search</Button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {QUERIES.map((x) => <button key={x} onClick={() => go(x)} className="rounded-full border border-line px-3 py-1 text-[12.5px] text-muted transition hover:border-subtle hover:text-ink">{x}</button>)}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {act.error && <ErrorNote message={act.error} />}
          {!act.data && !act.error && <Empty icon={<FileSearch className="h-6 w-6" />} title="Search the corpus" text="Try one of the ten evaluation queries above." />}
          {act.data && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                <span>{act.data.results.length} results from {act.data.corpus_size.toLocaleString()} reviews in {act.data.ms.toFixed(0)} ms · query terms</span>
                {act.data.tokens.map((t: string) => <Badge key={t} tone="neutral">{t}</Badge>)}
              </div>
              {act.data.results.length === 0 && <Empty title="No matches" text="None of the query terms are in the vocabulary." />}
              {act.data.results.map((r: { id: number; score: number; text: string; label: number; matched: string[] }, i: number) => (
                <Card key={r.id} className="fade-up">
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    <span className="grid h-6 w-6 place-items-center rounded-md bg-line-2 text-[12px] font-semibold tabular-nums">{i + 1}</span>
                    <SentimentBadge label={r.label} />
                    <span className="text-[12px] text-subtle">Review #{r.id}</span>
                    <div className="ml-auto flex items-center gap-2">
                      <div className="w-24"><Meter value={r.score / (act.data.results[0]?.score || 1)} color="var(--ink)" height={4} /></div>
                      <span className="w-16 text-right text-[12.5px] tabular-nums text-muted">cos {r.score.toFixed(3)}</span>
                    </div>
                  </div>
                  <p className="line-clamp-4 text-[14px] leading-relaxed text-ink-2">{highlight(r.text, r.matched)}</p>
                  {r.matched.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{r.matched.map((m) => <Badge key={m} tone="outline">{m}</Badge>)}</div>}
                </Card>
              ))}
            </>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardTitle title="TF-IDF, reproduced from the slides" subtitle="TF = count / length · IDF = log₁₀(N / df)" />
            {toy.data && (
              <>
                <ol className="mb-4 space-y-1 text-[12.5px] text-muted">
                  {toy.data.docs.map((d: string, i: number) => <li key={i}><span className="font-medium text-ink">Doc {i + 1}</span> · {d}</li>)}
                </ol>
                <div className="overflow-hidden rounded-xl border border-line">
                  <table className="w-full text-[12px] tabular-nums">
                    <thead className="bg-raise text-subtle"><tr><th className="px-2.5 py-2 text-left font-medium">term</th><th className="px-2 py-2 font-medium">IDF</th><th className="px-2 py-2 font-medium">D1</th><th className="px-2 py-2 font-medium">D2</th><th className="px-2 py-2 font-medium">D3</th></tr></thead>
                    <tbody className="divide-y divide-line-2">
                      {toy.data.vocab.map((w: string, i: number) => (
                        <tr key={w}>
                          <td className="px-2.5 py-1.5 text-ink-2">{w}</td>
                          <td className="px-2 py-1.5 text-center text-muted">{toy.data.idf[i].toFixed(2)}</td>
                          {[0, 1, 2].map((d) => {
                            const v = toy.data.tfidf[d][i];
                            return <td key={d} className="px-2 py-1.5 text-center" style={{ background: v > 0 ? `color-mix(in srgb, var(--pos) ${100 * Math.min(0.35, v * 3)}%, transparent)` : undefined, color: v > 0 ? "var(--ink)" : "var(--subtle)" }}>{v.toFixed(3)}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 text-[12px] font-medium text-muted">Cosine similarity between documents</div>
                <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[12px] tabular-nums">
                  <span />{["D1", "D2", "D3"].map((d) => <span key={d} className="text-subtle">{d}</span>)}
                  {toy.data.cosine.map((row: number[], i: number) => [
                    <span key={`l${i}`} className="text-subtle">D{i + 1}</span>,
                    ...row.map((v, j) => <span key={`${i}${j}`} className="rounded-md py-1.5" style={{ background: `color-mix(in srgb, var(--ink) ${100 * v * 0.12}%, transparent)` }}>{v.toFixed(2)}</span>),
                  ])}
                </div>
                <p className="mt-3 text-[12px] leading-relaxed text-subtle">Words in every document (learning, machine) get IDF 0 and carry no weight. That is why D2 and D3 match only through classification and performance.</p>
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
