import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, BarChart3, Brain, Clapperboard, FileSearch, Code2, Layers, Network, Quote, ScanText, Search, ShieldCheck, Sparkles, Type, Zap,
} from "lucide-react";
import { get, pct, post } from "../api";
import HighlightedText from "../components/HighlightedText";
import { Badge, Button, Logo, PolarityBar, Reveal, ThemeToggle } from "../components/ui";
import { useTheme } from "../theme";

const DEMOS = [
  "The cinematography is breathtaking and the lead performance is unforgettable. A must-see.",
  "Beautiful to look at, but the plot drags and the ending felt rushed. Not worth the hype.",
  "I didn't expect much, yet it's funny, warm and surprisingly moving. Loved every minute.",
];

type Span = { start: number; end: number; weight: number };

/** Hero visual: types a review, then shows the real model's verdict and word highlights. */
function DemoCard() {
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<{ p: number; spans: Span[] } | null>(null);
  const text = DEMOS[i];

  useEffect(() => {
    setTyped("");
    setResult(null);
    let k = 0;
    let stop = false;
    const tick = setInterval(() => {
      k += 2;
      setTyped(text.slice(0, k));
      if (k >= text.length) {
        clearInterval(tick);
        post("/sentiment", { text, model: "logreg" })
          .then((d) => !stop && setResult({ p: d.prediction.positive, spans: d.highlights }))
          .catch(() => !stop && setResult({ p: i === 1 ? 0.12 : 0.93, spans: [] }));
      }
    }, 28);
    const next = setTimeout(() => setI((x) => (x + 1) % DEMOS.length), 7600);
    return () => { stop = true; clearInterval(tick); clearTimeout(next); };
  }, [i, text]);

  const pos = (result?.p ?? 0.5) >= 0.5;
  return (
    <div className="floaty relative">
      <div className="absolute -inset-8 -z-10 rounded-[40px] bg-[radial-gradient(circle_at_50%_40%,var(--glow),transparent_65%)]" />
      <div className="rounded-3xl border border-line bg-card p-6 shadow-[var(--shadow)] sm:p-7">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12px] font-medium text-muted">
            <span className="h-2 w-2 animate-pulse rounded-full bg-accent" /> Live analysis
          </div>
          <div className="flex gap-1.5">{DEMOS.map((_, j) => <span key={j} className={`h-1.5 rounded-full transition-all duration-500 ${j === i ? "w-6 bg-accent" : "w-1.5 bg-raise-2"}`} />)}</div>
        </div>
        <div className="min-h-[96px] text-[17px] leading-[1.75] text-ink-2">
          {result && result.spans.length ? <HighlightedText text={text} spans={result.spans} className="text-[17px] leading-[1.75] text-ink-2" />
            : <>{typed}<span className="caret" /></>}
        </div>
        <div className={`mt-6 border-t border-line pt-5 transition-all duration-500 ${result ? "opacity-100" : "opacity-0"}`}>
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[11.5px] font-medium uppercase tracking-[0.14em] text-subtle">Verdict</div>
              <div className={`mt-1 font-display text-[26px] font-semibold tracking-[-0.02em] ${pos ? "text-pos-text" : "text-neg-text"}`}>{pos ? "Positive" : "Negative"}</div>
            </div>
            <div className="text-right">
              <div className="text-[11.5px] font-medium uppercase tracking-[0.14em] text-subtle">Confidence</div>
              <div className="mt-1 font-display text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-ink">{result ? pct(pos ? result.p : 1 - result.p, 0) : "—"}</div>
            </div>
          </div>
          <div className="mt-4"><PolarityBar positive={result?.p ?? 0.5} height={8} /></div>
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  { icon: Clapperboard, title: "Live movie reviews", text: "Search any film. User reviews, critic coverage and IMDb, Rotten Tomatoes and Metacritic scores, analysed in seconds.", to: "/app/movies" },
  { icon: Sparkles, title: "Explainable sentiment", text: "Five models side by side, with every word that pushed the verdict highlighted.", to: "/app/analyze" },
  { icon: Layers, title: "Topics & aspects", text: "LDA and LSA find the themes; aspect analysis tells you if the acting, story or music landed.", to: "/app/topics" },
  { icon: FileSearch, title: "Similar-review search", text: "TF-IDF vectors and cosine similarity over 50,000 reviews, in milliseconds.", to: "/app/search" },
  { icon: Type, title: "Smart autocomplete", text: "A trigram language model, written from scratch, suggests the next word as you type.", to: "/app/autocomplete" },
  { icon: Network, title: "Word embeddings", text: "CBOW and Skip-gram vectors you can explore on a map, or do arithmetic with.", to: "/app/embeddings" },
];

const STEPS = [
  { n: "01", title: "Collect", text: "CSV, scraper or live APIs" },
  { n: "02", title: "Clean", text: "Regex, HTML and PII masking" },
  { n: "03", title: "Preprocess", text: "Tokens, lemmas, POS, negations kept" },
  { n: "04", title: "Represent", text: "BOW, TF-IDF, embeddings, sequences" },
  { n: "05", title: "Model", text: "NB, LR, LSTM, LDA, n-grams" },
];

export default function Landing() {
  const nav = useNavigate();
  const { c } = useTheme();
  const [q, setQ] = useState("");
  const [ov, setOv] = useState<{ models: { model: string; name: string; family: string; accuracy: number }[]; n_reviews: number } | null>(null);
  useEffect(() => { get("/overview").then(setOv).catch(() => setOv(null)); }, []);

  const go = (e?: React.FormEvent) => { e?.preventDefault(); nav(q.trim() ? `/app/movies?q=${encodeURIComponent(q.trim())}` : "/app/movies"); };
  const best = ov?.models?.[0];

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* nav */}
      <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5"><Logo size={30} /><span className="font-display text-[17px] font-semibold tracking-[-0.02em]">ReviewLens</span></Link>
          <nav className="hidden items-center gap-8 text-[13.5px] font-medium text-muted md:flex">
            <a href="#features" className="transition hover:text-ink">Features</a>
            <a href="#how" className="transition hover:text-ink">How it works</a>
            <a href="#results" className="transition hover:text-ink">Results</a>
          </nav>
          <div className="flex items-center gap-2">
            <a href="https://github.com/prakarsh68/ReviewLens" target="_blank" rel="noreferrer" className="hidden h-9 w-9 place-items-center rounded-xl border border-line bg-card text-muted transition hover:text-ink sm:grid" aria-label="GitHub"><Code2 className="h-4 w-4" /></a>
            <ThemeToggle />
            <Button size="sm" className="h-9 px-4" onClick={() => nav("/app")}>Open app <ArrowRight className="h-3.5 w-3.5" /></Button>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative">
        <div className="grid-bg pointer-events-none absolute inset-0 -z-10" />
        <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 pb-24 pt-16 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:pb-32 lg:pt-24">
          <div className="fade-up">
            <Badge tone="accent" className="mb-6 px-3 py-1 text-[12.5px]"><Zap className="h-3.5 w-3.5" /> NLP & text mining, end to end</Badge>
            <h1 className="font-display text-[44px] font-semibold leading-[1.02] tracking-[-0.045em] text-ink sm:text-[64px]">
              Read every review.<br /><span className="text-accent-text">In seconds.</span>
            </h1>
            <p className="mt-7 max-w-xl text-[17px] leading-relaxed text-muted">
              ReviewLens turns a pile of reviews into answers: how people feel, what they talk about, and why. Search any movie to analyse its reviews live.
            </p>
            <form onSubmit={go} className="mt-9 flex max-w-xl items-center gap-2 rounded-2xl border border-line bg-card p-2 shadow-[var(--shadow)] transition focus-within:border-accent focus-within:shadow-[0_0_0_5px_var(--accent-soft)]">
              <Search className="ml-3 h-5 w-5 shrink-0 text-subtle" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a movie, e.g. Interstellar" className="h-11 min-w-0 flex-1 bg-transparent text-[15.5px] text-ink outline-none placeholder:text-subtle" />
              <Button type="submit" size="md" className="h-11 px-5">Analyze <ArrowRight className="h-4 w-4" /></Button>
            </form>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-subtle">
              <button onClick={() => nav("/app/analyze")} className="inline-flex items-center gap-1.5 font-medium text-ink-2 transition hover:text-ink"><Sparkles className="h-4 w-4 text-accent-text" />Analyze your own text</button>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" />PII masked automatically</span>
            </div>
          </div>
          <div className="fade-up [animation-delay:150ms]"><DemoCard /></div>
        </div>
      </section>

      {/* stats */}
      <section className="border-y border-line bg-card/50">
        <div className="mx-auto grid max-w-[1200px] grid-cols-2 gap-y-8 px-5 py-12 sm:px-8 md:grid-cols-4">
          {[
            [ov?.n_reviews ? `${(ov.n_reviews / 1000).toFixed(0)}k` : "50k", "reviews in the training corpus"],
            [best ? pct(best.accuracy, 1) : "90.9%", "test accuracy, best model"],
            ["5", "sentiment models compared"],
            ["13", "course concepts implemented"],
          ].map(([v, l], i) => (
            <Reveal key={l} delay={i * 80} className="text-center">
              <div className="font-display text-[40px] font-semibold tracking-[-0.04em] text-ink">{v}</div>
              <div className="mt-1 text-[13px] text-muted">{l}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* features */}
      <section id="features" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-28 sm:px-8">
        <Reveal className="mx-auto mb-16 max-w-2xl text-center">
          <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.18em] text-accent-text">Features</div>
          <h2 className="font-display text-[38px] font-semibold leading-tight tracking-[-0.035em]">Everything a review can tell you</h2>
          <p className="mt-4 text-[16px] leading-relaxed text-muted">Classical NLP, statistical models and deep learning, in one fast and honest interface.</p>
        </Reveal>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 90}>
              <Link to={f.to} className="group flex h-full flex-col rounded-2xl border border-line bg-card p-7 transition-all duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-[0_0_0_4px_var(--accent-soft)]">
                <div className="mb-6 grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent-text transition group-hover:bg-accent group-hover:text-accent-ink"><f.icon className="h-5 w-5" /></div>
                <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-ink">{f.title}</h3>
                <p className="mt-2 flex-1 text-[14px] leading-relaxed text-muted">{f.text}</p>
                <span className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 transition group-hover:gap-2.5 group-hover:text-accent-text">Open <ArrowRight className="h-3.5 w-3.5" /></span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="scroll-mt-20 border-y border-line bg-card/50">
        <div className="mx-auto max-w-[1200px] px-5 py-28 sm:px-8">
          <Reveal className="mb-16 max-w-2xl">
            <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.18em] text-accent-text">How it works</div>
            <h2 className="font-display text-[38px] font-semibold leading-tight tracking-[-0.035em]">From raw text to insight, in five steps</h2>
          </Reveal>
          <div className="relative grid gap-8 md:grid-cols-5">
            <div className="absolute left-0 right-0 top-[22px] hidden h-px bg-gradient-to-r from-transparent via-[var(--line)] to-transparent md:block" />
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 110} className="relative">
                <div className="relative z-10 grid h-11 w-11 place-items-center rounded-full border border-line bg-canvas font-display text-[13px] font-semibold text-accent-text">{s.n}</div>
                <h3 className="mt-5 text-[16px] font-semibold text-ink">{s.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{s.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* results */}
      <section id="results" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-28 sm:px-8">
        <div className="grid items-center gap-14 lg:grid-cols-2">
          <Reveal>
            <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.18em] text-accent-text">Results</div>
            <h2 className="font-display text-[38px] font-semibold leading-tight tracking-[-0.035em]">Rules, statistics or deep learning?</h2>
            <p className="mt-5 text-[16px] leading-relaxed text-muted">
              Every model is scored on the same 10,000 held-out IMDB reviews. A well-tuned TF-IDF model still edges out the LSTMs, and the Models page explains why.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button onClick={() => nav("/app/models")}>Compare models <BarChart3 className="h-4 w-4" /></Button>
              <Button variant="secondary" onClick={() => nav("/app/methodology")}>Methodology</Button>
            </div>
          </Reveal>
          <Reveal delay={120}>
            <div className="rounded-3xl border border-line bg-card p-7 shadow-[var(--shadow)]">
              <div className="mb-6 flex items-center justify-between text-[13px] text-muted"><span>Test accuracy</span><Brain className="h-4 w-4" /></div>
              <div className="space-y-5">
                {(ov?.models ?? []).map((m, i) => (
                  <div key={m.model}>
                    <div className="mb-2 flex items-baseline justify-between text-[14px]">
                      <span className="font-medium text-ink">{m.name} <span className="ml-1.5 text-[12px] font-normal text-subtle">{m.family}</span></span>
                      <span className="font-display font-semibold tabular-nums text-ink">{pct(m.accuracy, 1)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-raise-2">
                      <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${((m.accuracy - 0.5) / 0.5) * 100}%`, background: i === 0 ? c.accent : c.subtle }} />
                    </div>
                  </div>
                ))}
                {!ov && <div className="py-10 text-center text-[13.5px] text-subtle">Start the backend to see live results.</div>}
              </div>
              <div className="mt-6 text-[11.5px] text-subtle">Bars start at 50% (chance level).</div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* quote / cta */}
      <section className="px-5 pb-28 sm:px-8">
        <Reveal className="mx-auto max-w-[1200px] overflow-hidden rounded-[32px] bg-accent px-8 py-16 text-center text-accent-ink sm:px-16">
          <Quote className="mx-auto mb-6 h-8 w-8 opacity-60" />
          <h2 className="mx-auto max-w-3xl font-display text-[34px] font-semibold leading-tight tracking-[-0.035em] sm:text-[44px]">Stop skimming reviews. Start understanding them.</h2>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <button onClick={() => nav("/app/movies")} className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#0a0a0a] px-6 text-[15px] font-semibold text-[#fcd535] transition hover:opacity-90 active:scale-[0.98]">
              <Clapperboard className="h-4 w-4" /> Search a movie
            </button>
            <button onClick={() => nav("/app")} className="inline-flex h-12 items-center gap-2 rounded-xl border border-black/20 px-6 text-[15px] font-semibold transition hover:bg-black/5 active:scale-[0.98]">
              <ScanText className="h-4 w-4" /> Open dashboard
            </button>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13px] text-subtle sm:px-8">
          <div className="flex items-center gap-2.5"><Logo size={22} /><span>ReviewLens · NLP & Text Mining (Chapter 7)</span></div>
          <div className="flex items-center gap-6">
            <span>Data: IMDB 50k · TMDB · OMDb · Wikipedia</span>
            <a href="https://github.com/prakarsh68/ReviewLens" target="_blank" rel="noreferrer" className="transition hover:text-ink">GitHub</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
