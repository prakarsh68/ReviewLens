import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, Clapperboard, Code2, Star, Quote, ScanText, Search, ShieldCheck, Sparkles, Zap,
} from "lucide-react";
import { pct, post } from "../api";
import HighlightedText from "../components/HighlightedText";
import { Badge, Button, Logo, PolarityBar, Reveal, ThemeToggle } from "../components/ui";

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

const QUOTES: { text: string; stars: number; pos: boolean }[] = [
  { text: "The score stayed with me for days.", stars: 9, pos: true },
  { text: "Two hours I will never get back.", stars: 3, pos: false },
  { text: "The lead gives the performance of a lifetime.", stars: 10, pos: true },
  { text: "Gorgeous to look at, empty underneath.", stars: 5, pos: false },
  { text: "I laughed, I cried, I went back for a second viewing.", stars: 9, pos: true },
  { text: "The plot twist was obvious from the first scene.", stars: 4, pos: false },
  { text: "Every frame could hang in a gallery.", stars: 8, pos: true },
  { text: "The middle act drags terribly.", stars: 5, pos: false },
  { text: "A rare sequel that beats the original.", stars: 9, pos: true },
  { text: "Clumsy dialogue and flat characters.", stars: 3, pos: false },
  { text: "The ending genuinely surprised me.", stars: 8, pos: true },
  { text: "Too long by at least forty minutes.", stars: 4, pos: false },
  { text: "Funny, sharp and surprisingly moving.", stars: 9, pos: true },
  { text: "The soundtrack does all the heavy lifting.", stars: 6, pos: false },
  { text: "Best ensemble cast of the year.", stars: 10, pos: true },
  { text: "Loud, messy and instantly forgettable.", stars: 2, pos: false },
];

function QuoteRow({ quotes, speed, reverse }: { quotes: typeof QUOTES; speed: number; reverse?: boolean }) {
  const card = (q: (typeof QUOTES)[number], i: number) => (
    <figure key={i} className="mr-4 flex w-[330px] shrink-0 flex-col justify-between rounded-2xl border border-line bg-card px-5 py-4">
      <Quote className="mb-2 h-4 w-4 text-accent-text opacity-70" />
      <blockquote className="font-display text-[16px] leading-snug tracking-[-0.01em] text-ink">{q.text}</blockquote>
      <figcaption className="mt-3 flex items-center justify-between text-[12px] text-subtle">
        <span className="inline-flex items-center gap-1.5"><span className={q.pos ? "h-2 w-2 rounded-full bg-pos" : "h-2 w-2 rounded-full bg-neg"} />{q.pos ? "Positive" : "Negative"}</span>
        <span className="inline-flex items-center gap-1"><Star className="h-3 w-3 fill-[var(--accent)] text-accent" />{q.stars}/10</span>
      </figcaption>
    </figure>
  );
  return (
    <div className="marquee-row overflow-hidden">
      <div className={reverse ? "marquee reverse" : "marquee"} style={{ ["--marquee-speed" as string]: `${speed}s` }}>
        {quotes.map(card)}{quotes.map((q, i) => card(q, i + quotes.length))}
      </div>
    </div>
  );
}

/** Static, illustrative mini version of a movie report. */
function ReportPreview() {
  const aspects = [["Acting", 92, true], ["Music & sound", 84, true], ["Pacing", 38, false]] as const;
  return (
    <div className="relative border-t border-line bg-raise p-7 sm:p-10 lg:border-l lg:border-t-0">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" />
      <div className="relative rounded-2xl border border-line bg-card p-6 shadow-[var(--shadow)] transition-transform duration-500 group-hover:-translate-y-1 group-hover:rotate-[-0.6deg]">
        <div className="flex items-start gap-4">
          <div className="grid h-[84px] w-[58px] shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#2a2a30] to-[#121214] text-[#fcd535]"><Clapperboard className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-subtle">Example report</div>
            <div className="mt-1 font-display text-[19px] font-semibold tracking-[-0.02em] text-ink">Your next movie</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {["TMDB", "IMDb", "Rotten Tomatoes", "Metacritic", "Wikipedia"].map((s) => (
                <span key={s} className="rounded-md border border-line px-1.5 py-0.5 text-[10.5px] text-muted">{s}</span>
              ))}
            </div>
          </div>
          <div className="text-right">
            <div className="font-display text-[26px] font-semibold leading-none text-accent-text">Liked</div>
            <div className="mt-1 text-[11.5px] text-subtle">68/100</div>
          </div>
        </div>
        <div className="mt-6 flex h-2.5 gap-[2px] overflow-hidden rounded-full">
          <div className="w-[62%] bg-pos" /><div className="w-[12%] bg-subtle" /><div className="flex-1 bg-neg" />
        </div>
        <div className="mt-6 space-y-3">
          {aspects.map(([name, v, good]) => (
            <div key={name} className="grid grid-cols-[110px_1fr_30px] items-center gap-3 text-[12.5px]">
              <span className="text-ink-2">{name}</span>
              <div className="h-1.5 overflow-hidden rounded-full bg-raise-2"><div className={good ? "h-full rounded-full bg-pos" : "h-full rounded-full bg-neg"} style={{ width: `${v}%` }} /></div>
              <span className="text-right tabular-nums text-subtle">{v}</span>
            </div>
          ))}
        </div>
        <p className="mt-5 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">“Reviewers mostly like this film. The acting gets the most praise; the main complaint is the pacing.”</p>
      </div>
    </div>
  );
}

const STEPS = [
  { n: "01", title: "Search a movie", text: "Type a title and press Enter." },
  { n: "02", title: "We read the reviews", text: "User reviews, critics and scores from several websites." },
  { n: "03", title: "You get the answer", text: "An overall verdict, what people praise and what they criticise." },
];

export default function Landing() {
  const nav = useNavigate();
  const [q, setQ] = useState("");

  const go = (e?: React.FormEvent) => { e?.preventDefault(); nav(q.trim() ? `/app/movies?q=${encodeURIComponent(q.trim())}` : "/app/movies"); };

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* nav */}
      <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5"><Logo size={30} /><span className="font-display text-[17px] font-semibold tracking-[-0.02em]">ReviewLens</span></Link>
          <nav className="hidden items-center gap-8 text-[13.5px] font-medium text-muted md:flex">
            <a href="#features" className="transition hover:text-ink">Features</a>
            <a href="#how" className="transition hover:text-ink">How it works</a>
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

      {/* feature: one large tile */}
      <section id="features" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 pt-28 sm:px-8">
        <Reveal className="mx-auto mb-14 max-w-2xl text-center">
          <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.18em] text-accent-text">What you get</div>
          <h2 className="font-display text-[38px] font-semibold leading-tight tracking-[-0.035em]">Every review, one page</h2>
          <p className="mt-4 text-[16px] leading-relaxed text-muted">Skip the hundreds of reviews. Get the answer.</p>
        </Reveal>
        <Reveal>
          <Link to="/app/movies" className="group grid overflow-hidden rounded-[28px] border border-line bg-card transition-all duration-300 hover:border-accent/60 hover:shadow-[0_0_0_6px_var(--accent-soft)] lg:grid-cols-[1fr_1.15fr]">
            <div className="flex flex-col justify-center p-9 sm:p-12">
              <div className="mb-6 grid h-11 w-11 place-items-center rounded-xl bg-accent text-accent-ink"><Clapperboard className="h-5 w-5" /></div>
              <h3 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink">Search any film. Read the verdict, not the reviews.</h3>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted">User reviews, critics and IMDb, Rotten Tomatoes and Metacritic scores, gathered in seconds. See what people praise, what they criticise, and how it compares.</p>
              <span className="mt-8 inline-flex items-center gap-2 text-[14px] font-semibold text-accent-text transition-all group-hover:gap-3">Search a movie <ArrowRight className="h-4 w-4" /></span>
            </div>
            <ReportPreview />
          </Link>
        </Reveal>
      </section>

      {/* quote wall */}
      <section className="py-24" aria-label="What reviewers say">
        <Reveal className="mx-auto mb-10 max-w-[1200px] px-5 sm:px-8">
          <h2 className="font-display text-[26px] font-semibold tracking-[-0.03em] text-ink">Thousands of opinions. One clear answer.</h2>
          <p className="mt-2 text-[14px] text-muted">The kind of lines ReviewLens reads for you. <span className="text-subtle">(Sample quotes.)</span></p>
        </Reveal>
        <div className="space-y-4">
          <QuoteRow quotes={QUOTES.slice(0, 8)} speed={70} />
          <QuoteRow quotes={QUOTES.slice(8)} speed={80} reverse />
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="scroll-mt-20 border-y border-line bg-card/50">
        <div className="mx-auto max-w-[1200px] px-5 py-28 sm:px-8">
          <Reveal className="mb-16 max-w-2xl">
            <div className="mb-3 text-[12px] font-semibold uppercase tracking-[0.18em] text-accent-text">How it works</div>
            <h2 className="font-display text-[38px] font-semibold leading-tight tracking-[-0.035em]">Three steps, no reading required</h2>
          </Reveal>
          <div className="relative grid gap-8 md:grid-cols-3">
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
              <ScanText className="h-4 w-4" /> Open the app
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
