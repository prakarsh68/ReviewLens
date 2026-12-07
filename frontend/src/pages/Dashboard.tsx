import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Clapperboard, Database, FileText, Layers, Search as SearchIcon, Sparkles, Trophy, Type, UploadCloud } from "lucide-react";
import { get, num, pct } from "../api";
import { useApi } from "../useApi";
import { useTheme } from "../theme";
import { Button, Card, CardTitle, ErrorNote, Legend, LoadingBlock, PageHeader, Reveal, Stat } from "../components/ui";

const ACTIONS = [
  { to: "/app/movies", icon: Clapperboard, title: "Movie reviews", text: "Search any film and analyse its reviews from every source, live." },
  { to: "/app/analyze", icon: Sparkles, title: "Analyse a review", text: "Every model's verdict, the words behind it, topics and look-alikes." },
  { to: "/app/studio", icon: UploadCloud, title: "Data studio", text: "Upload a CSV, paste text or scrape a page and score it in bulk." },
  { to: "/app/search", icon: FileText, title: "Find similar reviews", text: "TF-IDF and LSA retrieval over the whole corpus." },
];

type Model = { model: keyof ReturnType<typeof useTheme>["c"]["models"]; name: string; family: string; accuracy: number };

export default function Dashboard() {
  const { data, error, loading } = useApi("overview", () => get("/overview"));
  const { c } = useTheme();
  const nav = useNavigate();
  const [q, setQ] = useState("");

  return (
    <>
      <PageHeader eyebrow="Dashboard" title="Good to see you"
        description="Start with a movie, or drill into the models trained on 50,000 IMDB reviews." />

      <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/app/movies?q=${encodeURIComponent(q.trim())}`); }}
        className="mb-8 flex items-center gap-2 rounded-2xl border border-line bg-card p-2 transition focus-within:border-accent focus-within:shadow-[0_0_0_5px_var(--accent-soft)]">
        <SearchIcon className="ml-3 h-5 w-5 shrink-0 text-subtle" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a movie to analyse its reviews…"
          className="h-12 min-w-0 flex-1 bg-transparent text-[15.5px] text-ink outline-none placeholder:text-subtle" />
        <Button type="submit" size="lg" disabled={!q.trim()}>Analyse</Button>
      </form>

      <div className="mb-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ACTIONS.map((a, i) => (
          <Reveal key={a.to} delay={i * 60}>
            <button onClick={() => nav(a.to)} className="group h-full w-full rounded-2xl border border-line bg-card p-5 text-left transition hover:-translate-y-0.5 hover:border-accent/60">
              <div className="mb-4 grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent-text"><a.icon className="h-[18px] w-[18px]" /></div>
              <div className="flex items-center gap-1.5 text-[14.5px] font-semibold text-ink">{a.title}<ArrowRight className="h-3.5 w-3.5 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" /></div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{a.text}</p>
            </button>
          </Reveal>
        ))}
      </div>

      {error && <ErrorNote message={`${error}. Start the backend and train the models (see README).`} />}
      {loading && !data && <LoadingBlock rows={3} />}
      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Reviews in corpus" value={num(data.n_reviews)} hint={`${num(data.n_tokens)} tokens`} icon={<Database className="h-4 w-4" />} />
            <Stat label="Vocabulary" value={num(data.vocab_size)} hint={`${Math.round(data.avg_length ?? 0)} words per review`} icon={<Type className="h-4 w-4" />} />
            <Stat accent label="Best accuracy" value={pct(data.best_model?.accuracy)} hint={data.best_model?.name} icon={<Trophy className="h-4 w-4" />} />
            <Stat label="Topics" value={data.topics.length} hint="LDA on word counts" icon={<Layers className="h-4 w-4" />} />
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardTitle title="Model leaderboard" subtitle="Accuracy on 10,000 held-out reviews"
                right={<Button variant="ghost" size="sm" onClick={() => nav("/app/models")}>Details <ArrowRight className="h-3.5 w-3.5" /></Button>} />
              <div className="space-y-4">
                {(data.models as Model[]).map((m) => (
                  <div key={m.model}>
                    <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                      <span className="font-medium text-ink">{m.name} <span className="ml-1 text-[12px] font-normal text-subtle">{m.family}</span></span>
                      <span className="font-mono tabular-nums text-ink-2">{pct(m.accuracy, 1)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-raise-2">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${((m.accuracy - 0.5) / 0.5) * 100}%`, background: c.models[m.model] }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-[12px] text-subtle">Bars start at 50%, the accuracy of a coin flip.</p>
            </Card>

            <Card className="lg:col-span-2">
              <CardTitle title="Themes" subtitle="Share of reviews per topic, split by sentiment"
                right={<Button variant="ghost" size="sm" onClick={() => nav("/app/topics")}>All <ArrowRight className="h-3.5 w-3.5" /></Button>} />
              <div className="space-y-3.5">
                {[...data.topics].sort((a: { share: number }, b: { share: number }) => b.share - a.share).slice(0, 6).map((t: { label: string; share: number; positive_share: number }) => (
                  <div key={t.label}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="truncate font-medium text-ink">{t.label}</span>
                      <span className="shrink-0 tabular-nums text-subtle">{pct(t.share, 0)}</span>
                    </div>
                    <div className="flex h-2 gap-[2px] overflow-hidden rounded-full">
                      <div className="bg-pos" style={{ width: `${t.positive_share * 100}%` }} />
                      <div className="bg-neg" style={{ width: `${(1 - t.positive_share) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5"><Legend items={[{ label: "Positive", color: c.pos }, { label: "Negative", color: c.neg }]} /></div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
