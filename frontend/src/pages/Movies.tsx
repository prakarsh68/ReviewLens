import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, Bookmark, BookmarkCheck, CheckCircle2, Clapperboard, Eye, ExternalLink, Heart, RefreshCw, Search as SearchIcon, ShieldCheck,
  ShieldOff, Star, Swords, ThumbsDown, ThumbsUp, XCircle,
} from "lucide-react";
import { get, num, pct } from "../api";
import { useApi } from "../useApi";
import { pushRecent } from "../recent";
import { recordView, toggleFavourite, toggleWatchlist, useProfile, type Film } from "../profile";
import { AspectScores, CriticsVsAudience, SimilarFilms, type Aspect } from "../components/Insights";
import {
  Badge, Button, Card, CardTitle, Empty, ErrorNote, Legend, Meter, PageHeader, Segmented, SentimentBadge, Skeleton, Spinner, Tabs, cx,
} from "../components/ui";
import WordCloud from "../components/WordCloud";

type Movie = { id: string; title: string; year: string; overview: string; poster: string | null; rating: number | null; votes: number | null };
type Rev = { uid: string; source: string; kind: string; author: string; rating: number | null; url: string; created: string; text: string; positive: number; type: "positive" | "mixed" | "negative"; words: number; rating_agrees: boolean | null; spoiler?: boolean };

function Poster({ src, title, className }: { src: string | null; title: string; className?: string }) {
  return src ? <img src={src} alt={`${title} poster`} loading="lazy" className={cx("rounded-xl object-cover", className)} />
    : <div className={cx("grid place-items-center rounded-xl bg-raise-2 text-subtle", className)}><Clapperboard className="h-7 w-7" /></div>;
}

/* --------------------------------------------------------------------- search */
function SearchView() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const initial = params.get("q") ?? "";
  const [q, setQ] = useState(initial);
  const [results, setResults] = useState<Movie[] | null>(null);
  const [source, setSource] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const run = (query: string) => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    setParams({ q: query.trim() }, { replace: true });
    get(`/live/search?q=${encodeURIComponent(query.trim())}`)
      .then((d) => { setResults(d.results); setSource(d.source); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => { if (initial) run(initial); else inputRef.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHeader eyebrow="Live data" title="What do people think of it?"
        description="Search any film. ReviewLens gathers user reviews, critic coverage and scores, and tells you what people really think." />

      <form onSubmit={(e) => { e.preventDefault(); run(q); }}
        className="flex items-center gap-2 rounded-2xl border border-line bg-card p-2 shadow-[var(--shadow)] transition focus-within:border-accent focus-within:shadow-[0_0_0_5px_var(--accent-soft)]">
        <SearchIcon className="ml-3 h-5 w-5 shrink-0 text-subtle" />
        <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a movie title…"
          className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-subtle" />
        <Button type="submit" size="lg" disabled={loading || !q.trim()}>{loading ? <Spinner /> : null}Search</Button>
      </form>

      <div className="mt-10">
        {error && <ErrorNote message={error} />}
        {loading && <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <div key={i}><Skeleton className="aspect-[2/3] w-full" /><Skeleton className="mt-3 h-4 w-4/5" /><Skeleton className="mt-1.5 h-3 w-1/2" /></div>)}</div>}
        {!loading && results && results.length === 0 && <Empty icon={<SearchIcon className="h-5 w-5" />} title="No movies found" text="Check the spelling, or try the original title." />}
        {!loading && results && results.length > 0 && (
          <>
            <div className="mb-5 text-[13px] text-muted">{results.length} results from {source}</div>
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
              {results.map((m, i) => (
                <button key={m.id} onClick={() => nav(`/app/movies?id=${encodeURIComponent(m.id)}`)} style={{ animationDelay: `${i * 50}ms` }}
                  className="fade-up group text-left">
                  <div className="relative overflow-hidden rounded-xl border border-line transition-all duration-300 group-hover:-translate-y-1 group-hover:border-accent group-hover:shadow-[0_0_0_4px_var(--accent-soft)]">
                    <Poster src={m.poster} title={m.title} className="aspect-[2/3] w-full rounded-none" />
                    {m.rating != null && m.votes ? (
                      <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-1 text-[11.5px] font-semibold text-[#fcd535] backdrop-blur">
                        <Star className="h-3 w-3 fill-current" />{m.rating.toFixed(1)}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-3 line-clamp-2 text-[14px] font-semibold leading-snug text-ink">{m.title}</div>
                  <div className="mt-0.5 text-[12.5px] text-subtle">{m.year || "—"}{m.votes ? ` · ${num(m.votes)} votes` : ""}</div>
                </button>
              ))}
            </div>
          </>
        )}
        {!loading && !results && !error && (
          <Empty icon={<Clapperboard className="h-5 w-5" />} title="Search for any movie" text="Press Enter to see every source's reviews, the overall verdict and what people praise or criticise." />
        )}
      </div>
    </>
  );
}

/* --------------------------------------------------------------------- report */
const SCORE_NAMES: Record<string, string> = { "Internet Movie Database": "IMDb", "Rotten Tomatoes": "Rotten Tomatoes", Metacritic: "Metacritic" };

function ScoreCard({ label, value, sub, url, accent }: { label: string; value: string; sub?: string; url?: string; accent?: boolean }) {
  const body = (
    <div className={cx("h-full rounded-2xl border p-5 transition", accent ? "border-accent/40 bg-accent-soft" : "border-line bg-card", url && "hover:border-subtle")}>
      <div className="flex items-center justify-between text-[12px] font-medium text-muted">{label}{url && <ExternalLink className="h-3.5 w-3.5 text-subtle" />}</div>
      <div className={cx("mt-3 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums", accent ? "text-accent-text" : "text-ink")}>{value}</div>
      {sub && <div className="mt-2 text-[12px] text-subtle">{sub}</div>}
    </div>
  );
  return url ? <a href={url} target="_blank" rel="noreferrer" className="block h-full">{body}</a> : body;
}

function SplitBar({ split, n }: { split: Record<string, number>; n: number }) {
  const parts = [["positive", "bg-pos"], ["mixed", "bg-subtle"], ["negative", "bg-neg"]] as const;
  return (
    <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
      {parts.map(([k, cls]) => split[k] ? <div key={k} className={cx(cls, "transition-all duration-700")} style={{ width: `${(split[k] / n) * 100}%` }} title={`${k}: ${split[k]}`} /> : null)}
    </div>
  );
}

function ReviewCard({ r, shield }: { r: Rev; shield: boolean }) {
  const [open, setOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const long = r.text.length > 420;
  const hidden = shield && r.spoiler && !reveal;
  return (
    <Card className="fade-up">
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <div className="grid h-8 w-8 place-items-center rounded-full bg-raise-2 text-[12px] font-semibold uppercase text-ink-2">{r.author.slice(0, 1)}</div>
        <div className="min-w-0">
          <div className="truncate text-[13.5px] font-semibold text-ink">{r.author}</div>
          <div className="text-[11.5px] text-subtle">{r.source}{r.kind === "critic" ? " · critics" : ""}{r.created ? ` · ${r.created}` : ""}</div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {r.spoiler && <Badge tone="outline" className="text-neg-text">Spoilers</Badge>}
          {r.rating != null && <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-ink-2"><Star className="h-3.5 w-3.5 fill-[var(--accent)] text-accent" />{r.rating}/10</span>}
          <SentimentBadge label={r.type} />
        </div>
      </div>
      <div className="relative">
        <p className={cx("whitespace-pre-line text-[14px] leading-relaxed text-ink-2 transition", !open && long && "line-clamp-4", hidden && "pointer-events-none select-none blur-[6px]")} aria-hidden={hidden}>{r.text}</p>
        {hidden && (
          <button onClick={() => setReveal(true)} className="absolute inset-0 grid place-items-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-[12.5px] font-semibold text-ink shadow-[var(--shadow)] transition hover:border-accent">
              <Eye className="h-3.5 w-3.5" />This review gives away the plot · Show anyway
            </span>
          </button>
        )}
      </div>
      <div className="mt-3 flex items-center gap-4 text-[12.5px]">
        {long && <button onClick={() => setOpen(!open)} className="font-medium text-accent-text hover:underline">{open ? "Show less" : "Read more"}</button>}
        {r.url && <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-subtle hover:text-ink">Original <ExternalLink className="h-3 w-3" /></a>}
        {r.rating_agrees === false && <span className="text-subtle">Star rating and text disagree</span>}
      </div>
    </Card>
  );
}

function Report({ id }: { id: string }) {
  const nav = useNavigate();
  const [refreshKey, setRefreshKey] = useState(0);
  const { data, error, loading } = useApi(`live:${id}:${refreshKey}`, () => get(`/live/movie?id=${encodeURIComponent(id)}${refreshKey ? "&refresh=true" : ""}`));
  const [tab, setTab] = useState<"overview" | "aspects" | "reviews" | "sources">("overview");
  const [src, setSrc] = useState("all");
  const [kind, setKind] = useState<"all" | "positive" | "mixed" | "negative">("all");
  const [shield, setShieldState] = useState(() => localStorage.getItem("rl-spoilers") !== "off");
  const setShield = (v: boolean) => { setShieldState(v); localStorage.setItem("rl-spoilers", v ? "on" : "off"); };
  const profile = useProfile();

  const a = data?.analysis;
  const m = data?.movie;
  const film: Film | null = m ? { id, title: m.title, year: m.year, poster: m.poster, verdict: a?.n ? a.verdict : undefined, genres: m.genres } : null;
  useEffect(() => {
    if (film) { pushRecent(film); recordView(film); }
  }, [m, a, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const reviews: Rev[] = useMemo(() => (a?.reviews ?? []).filter((r: Rev) => (src === "all" || r.source === src) && (kind === "all" || r.type === kind)), [a, src, kind]);

  if (error) return <><div className="mb-6"><BackLink onClick={() => nav(-1)} /></div><ErrorNote message={error} /></>;
  if (loading || !data) return <ReportSkeleton onBack={() => nav(-1)} />;

  const tmdbUsers = m.tmdb_rating != null ? { label: "TMDB users", value: `${m.tmdb_rating.toFixed(1)}/10`, sub: `${num(m.tmdb_votes)} votes`, url: m.tmdb_url } : null;
  const scores = (m.omdb?.scores ?? []).map((s: { source: string; value: string }) => ({
    label: SCORE_NAMES[s.source] ?? s.source, value: s.value,
    sub: s.source === "Internet Movie Database" && m.omdb.imdb_votes ? `${m.omdb.imdb_votes} votes` : undefined,
    url: s.source === "Internet Movie Database" ? m.omdb.imdb_url : undefined,
  }));
  const sources = Array.from(new Set((a.reviews as Rev[]).map((r) => r.source)));
  const quotable = (a.reviews as Rev[]).filter((r) => !(shield && r.spoiler));
  const sortedPos = [...(quotable.length ? quotable : (a.reviews as Rev[]))].sort((x, y) => y.positive - x.positive);
  const isFav = profile.favourites.some((f) => f.id === id), isWatch = profile.watchlist.some((f) => f.id === id);

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-3">
        <BackLink onClick={() => nav(`/app/movies`)} />
        <Button variant="secondary" size="sm" onClick={() => nav(`/app/compare?a=${encodeURIComponent(id)}`)}><Swords className="h-3.5 w-3.5" />Compare with…</Button>
      </div>
      {/* hero */}
      <div className="relative mb-10 overflow-hidden rounded-3xl border border-line bg-card">
        {m.backdrop && <img src={m.backdrop} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />}
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--surface)] via-[var(--surface)]/90 to-transparent" />
        <div className="relative flex flex-col gap-7 p-7 sm:flex-row sm:p-9">
          <Poster src={m.poster} title={m.title} className="h-[255px] w-[170px] shrink-0 border border-line shadow-2xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {(m.genres ?? []).map((g: string) => <Badge key={g} tone="outline">{g}</Badge>)}
              {data.cached && <Badge tone="neutral">Cached {data.fetched_at}</Badge>}
            </div>
            <h1 className="mt-4 font-display text-[38px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink">{m.title} <span className="font-normal text-subtle">{m.year}</span></h1>
            {m.tagline && <p className="mt-2 text-[15px] italic text-muted">“{m.tagline}”</p>}
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
              {m.runtime ? <span>{m.runtime} min</span> : null}
              {m.directors?.length ? <span>Directed by <span className="text-ink-2">{m.directors.join(", ")}</span></span> : null}
              {m.cast?.length ? <span className="truncate">With <span className="text-ink-2">{m.cast.slice(0, 3).join(", ")}</span></span> : null}
            </div>
            {m.overview && <p className="mt-4 line-clamp-3 max-w-3xl text-[14.5px] leading-relaxed text-ink-2">{m.overview}</p>}
            {film && (
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button variant={isFav ? "primary" : "secondary"} onClick={() => toggleFavourite(film)}>
                  <Heart className={cx("h-4 w-4", isFav && "fill-current")} />{isFav ? "Favourited" : "Favourite"}
                </Button>
                <Button variant={isWatch ? "primary" : "secondary"} onClick={() => toggleWatchlist(film)}>
                  {isWatch ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}{isWatch ? "On your watchlist" : "Watchlist"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {a.n === 0 ? (
        <Empty icon={<Clapperboard className="h-5 w-5" />} title="No reviews found for this movie" text="None of the sources returned review text. Very new or obscure films often have none yet." />
      ) : (
        <>
          {/* scores */}
          <div className="mb-10 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            <ScoreCard accent label="Audience sentiment" value={a.verdict ?? `${a.score}`} sub={`${a.score}/100 · ${a.split.positive} of ${a.n} reviews positive`} />
            {scores.map((s: { label: string; value: string; sub?: string; url?: string }) => <ScoreCard key={s.label} {...s} />)}
            {tmdbUsers && <ScoreCard {...tmdbUsers} />}
          </div>

          <div className="mb-4 flex justify-end">
            <button onClick={() => setShield(!shield)} title="Hide reviews and quotes that give away the plot"
              className={cx("inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition",
                shield ? "border-accent/50 bg-accent-soft text-accent-text" : "border-line bg-card text-muted hover:text-ink")}>
              {shield ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldOff className="h-3.5 w-3.5" />}
              Spoiler shield {shield ? "on" : "off"}{a.spoilers ? ` · ${a.spoilers} hidden` : ""}
            </button>
          </div>
          <Tabs value={tab} onChange={setTab} tabs={[
            { value: "overview", label: "Overview" },
            { value: "aspects", label: "What people talk about", count: a.aspects.length },
            { value: "reviews", label: "Reviews", count: a.n },
            { value: "sources", label: "Sources", count: Object.keys(data.source_status).length },
          ]} />

          {tab === "overview" && (
            <div className="fade-up space-y-6">
              <Card>
                <div className="mb-2 text-[12.5px] font-medium uppercase tracking-[0.12em] text-subtle">In short</div>
                {a.summary && <p className="mb-7 max-w-3xl font-display text-[21px] leading-snug tracking-[-0.015em] text-ink">{a.summary}</p>}
                <SplitBar split={a.split} n={a.n} />
                <div className="mt-4"><Legend items={[{ label: `Positive · ${a.split.positive}`, color: "var(--pos)" }, { label: `Mixed · ${a.split.mixed}`, color: "var(--subtle)" }, { label: `Negative · ${a.split.negative}`, color: "var(--neg)" }]} /></div>
                {shield && a.spoilers > 0 && (
                  <p className="mt-5 flex items-center gap-2 text-[12.5px] text-subtle"><ShieldCheck className="h-3.5 w-3.5 text-accent-text" />
                    Spoiler-free: {a.spoilers} review{a.spoilers === 1 ? "" : "s"} that give{a.spoilers === 1 ? "s" : ""} away the plot {a.spoilers === 1 ? "is" : "are"} kept out of this summary and blurred below.</p>
                )}
              </Card>

              <AspectScores aspects={a.aspects} onMore={() => setTab("aspects")} />
              {data.critics_vs_audience && <CriticsVsAudience data={data.critics_vs_audience} />}

              <div className="grid gap-6 md:grid-cols-2">
                {[["Most positive", sortedPos[0], ThumbsUp, "pos"], ["Most critical", sortedPos[sortedPos.length - 1], ThumbsDown, "neg"]].map(([t, r, Icon, tone]) => {
                  const rv = r as Rev; const I = Icon as typeof ThumbsUp;
                  return (
                    <Card key={t as string}>
                      <div className={cx("mb-4 inline-flex items-center gap-2 text-[12.5px] font-semibold", tone === "pos" ? "text-pos-text" : "text-neg-text")}><I className="h-4 w-4" />{t as string}</div>
                      <p className="line-clamp-5 font-display text-[17px] leading-relaxed tracking-[-0.01em] text-ink">“{rv.text}”</p>
                      <div className="mt-4 text-[12.5px] text-subtle">{rv.author} · {rv.source}</div>
                    </Card>
                  );
                })}
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <Card><CardTitle title="Praised" subtitle="Frequent terms in positive reviews" /><WordCloud words={a.keywords.positive} color="var(--pos-text)" max={14} /></Card>
                <Card><CardTitle title="Criticised" subtitle="Frequent terms in negative reviews" /><WordCloud words={a.keywords.negative} color="var(--neg-text)" max={14} /></Card>
              </div>
            </div>
          )}

          {tab === "aspects" && (
            <Card className="fade-up">
              <CardTitle title="Aspect sentiment" subtitle="Every sentence that mentions an aspect is scored on its own, so one review can praise the acting and criticise the pacing."
                right={<Legend items={[{ label: "Negative", color: "var(--neg)" }, { label: "Neutral", color: "var(--subtle)" }, { label: "Positive", color: "var(--pos)" }]} />} />
              {a.aspects.length === 0 ? <div className="text-[13.5px] text-muted">No aspects mentioned.</div> : (
                <div className="divide-y divide-line">
                  {a.aspects.map((x: Aspect) => (
                    <div key={x.aspect} className="grid gap-4 py-5 first:pt-0 last:pb-0 md:grid-cols-[180px_1fr]">
                      <div>
                        <div className="text-[15px] font-semibold text-ink">{x.aspect}</div>
                        <div className="mt-1 text-[12.5px] text-subtle">{x.mentions} mentions · {x.reviews} reviews</div>
                      </div>
                      <div>
                        <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full">
                          {x.negative > 0 && <div className="bg-neg" style={{ width: `${(x.negative / x.mentions) * 100}%` }} />}
                          {x.neutral > 0 && <div className="bg-subtle/60" style={{ width: `${(x.neutral / x.mentions) * 100}%` }} />}
                          {x.positive > 0 && <div className="bg-pos" style={{ width: `${(x.positive / x.mentions) * 100}%` }} />}
                        </div>
                        <div className="mt-3 grid gap-3 text-[13px] leading-relaxed lg:grid-cols-2">
                          {x.praise && <p className="text-ink-2"><ThumbsUp className="mr-1.5 inline h-3.5 w-3.5 text-pos-text" />{x.praise}</p>}
                          {x.criticism && <p className="text-ink-2"><ThumbsDown className="mr-1.5 inline h-3.5 w-3.5 text-neg-text" />{x.criticism}</p>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {tab === "reviews" && (
            <div className="fade-up">
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <Segmented size="sm" value={src} onChange={setSrc} options={[{ value: "all", label: "All sources" }, ...sources.map((s) => ({ value: s, label: s }))]} />
                <Segmented size="sm" value={kind} onChange={setKind} options={[{ value: "all", label: "All" }, { value: "positive", label: "Positive" }, { value: "mixed", label: "Mixed" }, { value: "negative", label: "Negative" }]} />
                <span className="ml-auto text-[12.5px] text-subtle">{reviews.length} reviews</span>
              </div>
              <div className="space-y-4">
                {reviews.map((r) => <ReviewCard key={r.uid} r={r} shield={shield} />)}
                {reviews.length === 0 && <Empty title="No reviews match these filters" />}
              </div>
            </div>
          )}

          {tab === "sources" && (
            <div className="fade-up space-y-6">
              <div className="grid gap-4 md:grid-cols-3">
                {Object.entries(data.source_status as Record<string, { ok: boolean; count?: number; url?: string; error?: string }>).map(([name, st]) => {
                  const agg = a.sources.find((s: { source: string }) => s.source === name);
                  return (
                    <Card key={name}>
                      <div className="mb-4 flex items-center justify-between">
                        <div className="text-[15px] font-semibold text-ink">{name}</div>
                        {st.ok ? <Badge tone="outline"><CheckCircle2 className="h-3.5 w-3.5 text-[#22c55e]" />OK</Badge> : <Badge tone="neg"><XCircle className="h-3.5 w-3.5" />Failed</Badge>}
                      </div>
                      {st.ok ? (
                        <div className="space-y-3 text-[13px]">
                          <div className="flex justify-between"><span className="text-muted">{name === "OMDb" ? "Scores" : "Reviews"}</span><span className="font-medium tabular-nums">{st.count}</span></div>
                          {agg && <>
                            <div className="flex justify-between"><span className="text-muted">Positive</span><span className="font-medium tabular-nums">{pct(agg.positive_share, 0)}</span></div>
                            <Meter value={agg.positive_share} color="var(--pos)" />
                            {agg.avg_rating != null && <div className="flex justify-between"><span className="text-muted">Avg. star rating</span><span className="font-medium tabular-nums">{agg.avg_rating.toFixed(1)}/10</span></div>}
                          </>}
                          {st.url && <a href={st.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 pt-1 text-accent-text hover:underline">Open source <ExternalLink className="h-3 w-3" /></a>}
                        </div>
                      ) : <p className="text-[13px] leading-relaxed text-muted">{st.error}</p>}
                    </Card>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-subtle">
                <span>Fetched {data.fetched_at}{data.cached ? " (served from cache)" : ""}. Reviews are stored in the local SQLite corpus.</span>
                <Button variant="secondary" size="sm" onClick={() => setRefreshKey((k) => k + 1)}><RefreshCw className="h-3.5 w-3.5" />Fetch again</Button>
              </div>
            </div>
          )}
        </>
      )}
      <SimilarFilms id={id} title={m.title} />
    </>
  );
}

function ReportSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <>
      <div className="mb-6"><BackLink onClick={onBack} /></div>
      <div className="mb-10 flex flex-col gap-7 rounded-3xl border border-line bg-card p-7 sm:flex-row sm:p-9">
        <Skeleton className="h-[255px] w-[170px] shrink-0" />
        <div className="flex-1 space-y-4 pt-1">
          <div className="flex gap-2"><Skeleton className="h-6 w-16 rounded-full" /><Skeleton className="h-6 w-20 rounded-full" /></div>
          <Skeleton className="h-10 w-2/3" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-20 w-full max-w-3xl" />
          <div className="flex gap-2.5 pt-2"><Skeleton className="h-10 w-32" /><Skeleton className="h-10 w-32" /></div>
        </div>
      </div>
      <div className="mb-10 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[118px]" />)}</div>
      <div className="mb-6 flex gap-6 border-b border-line pb-3">{[90, 160, 80, 70].map((w) => <Skeleton key={w} className="h-4" style={{ width: w }} />)}</div>
      <Skeleton className="h-44 w-full" />
      <p className="mt-6 text-center text-[13px] text-subtle">Gathering reviews from every source…</p>
    </>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-ink"><ArrowLeft className="h-4 w-4" />Back to search</button>;
}

export default function Movies() {
  const [params] = useSearchParams();
  const id = params.get("id");
  return id ? <Report key={id} id={id} /> : <SearchView />;
}
