import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Brain, Compass, Flame, Ghost, HeartHandshake, History, Landmark, Mountain, Search as SearchIcon, Smile, Sparkles, Star, Swords, X, Zap,
} from "lucide-react";
import { get, num } from "../api";
import { useApi } from "../useApi";
import { Button, Reveal, Spinner, cx } from "../components/ui";
import { PosterCard, Row, RowSkeleton, SectionHead } from "../components/PosterRow";
import { SimilarFilms } from "../components/Insights";
import { recordMood } from "../profile";
import { clearRecent, readRecent, type Recent } from "../recent";
import { MATCHUPS, SAMPLE_MATCHUP, matchupUrl } from "../matchups";

const SUGGESTIONS = ["Interstellar", "Oppenheimer", "Parasite", "The Dark Knight", "Barbie", "La La Land"];

/** Shown when there is no TMDB key, so the trending row is never empty. */
const CLASSICS = [
  { title: "The Shawshank Redemption", year: "1994" }, { title: "The Godfather", year: "1972" }, { title: "Pulp Fiction", year: "1994" },
  { title: "Spirited Away", year: "2001" }, { title: "Inception", year: "2010" }, { title: "Whiplash", year: "2014" },
  { title: "Get Out", year: "2017" }, { title: "Everything Everywhere All at Once", year: "2022" },
];

const MOODS = [
  { id: "feel-good", label: "Feel-good", text: "Comedies and warm family films", icon: Smile },
  { id: "mind-bending", label: "Mind-bending", text: "Sci-fi and mysteries", icon: Brain },
  { id: "edge-of-your-seat", label: "Edge of your seat", text: "Thrillers, action and crime", icon: Zap },
  { id: "heartfelt", label: "Heartfelt", text: "Romance and drama", icon: HeartHandshake },
  { id: "spooky", label: "Spooky", text: "Horror for brave nights", icon: Ghost },
  { id: "epic", label: "Epic adventures", text: "Adventure and fantasy", icon: Mountain },
  { id: "animated", label: "Animated", text: "For every age", icon: Sparkles },
  { id: "true-stories", label: "True stories", text: "History and documentaries", icon: Landmark },
];

type Trend = { id: string; title: string; year: string; poster: string | null; rating: number | null; votes: number | null };

export default function Dashboard() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<Recent[]>(readRecent);
  const [busy, setBusy] = useState<string | null>(null);
  const trending = useApi("trending", () => get("/live/trending"));
  const status = useApi("live-status", () => get("/live/status"));
  const [pick, setPick] = useState<{ mood?: string; genre?: number }>({ mood: MOODS[0].id });
  const genres = useApi("moods", () => get("/live/moods"));
  const browseKey = pick.mood ? `mood=${pick.mood}` : `genre=${pick.genre}`;
  const browse = useApi(status.data?.tmdb ? `discover:${browseKey}` : null, () => get(`/live/discover?${browseKey}`));
  const chooseMood = (id: string) => { setPick({ mood: id }); recordMood(id); };
  const lastTmdb = recent.find((r) => r.id.startsWith("tmdb:"));
  const search = (t: string) => t.trim() && nav(`/app/movies?q=${encodeURIComponent(t.trim())}`);
  const open = (id: string) => nav(`/app/movies?id=${encodeURIComponent(id)}`);
  const openMatchup = async (m: [string, string]) => { setBusy(m.join()); try { nav(await matchupUrl(m)); } finally { setBusy(null); } };

  const trend: Trend[] = trending.data?.results ?? [];
  const matchups = status.data?.demo ? [SAMPLE_MATCHUP, ...MATCHUPS.slice(0, 1)] : MATCHUPS;

  return (
    <>
      {/* hero search */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-card px-6 py-12 sm:px-10">
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,var(--glow)_0%,transparent_70%)]" />
        <div className="relative max-w-3xl">
          <h1 className="font-display text-[32px] font-semibold leading-tight tracking-[-0.035em] text-ink sm:text-[42px]">
            Which movie are you <span className="text-accent-text">curious about?</span>
          </h1>
          <p className="mt-3 text-[15.5px] leading-relaxed text-muted">Search a title to see what audiences and critics really think of it.</p>
          <form onSubmit={(e) => { e.preventDefault(); search(q); }}
            className="mt-7 flex items-center gap-2 rounded-2xl border border-line bg-canvas p-2 transition focus-within:border-accent focus-within:shadow-[0_0_0_5px_var(--accent-soft)]">
            <SearchIcon className="ml-3 h-5 w-5 shrink-0 text-subtle" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a movie title…"
              className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-subtle" />
            <Button type="submit" size="lg" disabled={!q.trim()}>Search</Button>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[12.5px] text-subtle">Popular</span>
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => search(s)} className="rounded-full border border-line bg-card px-3 py-1 text-[12.5px] text-muted transition hover:border-accent hover:text-ink">{s}</button>
            ))}
          </div>
        </div>
      </section>

      {/* trending */}
      <Reveal className="mt-14">
        <SectionHead icon={Flame} title={trend.length ? "Trending this week" : "All-time favourites"}
          right={trend.length ? <span className="text-[12px] text-subtle">From TMDB</span> : null} />
        {trending.loading && !trending.data ? (
          <RowSkeleton />
        ) : trend.length ? (
          <Row>
            {trend.map((m, i) => (
              <PosterCard key={m.id} title={m.title} poster={m.poster} onClick={() => open(m.id)}
                sub={`${m.year || "—"}${m.votes ? ` · ${num(m.votes)} votes` : ""}`}
                badge={<>
                  <span className="absolute left-2 top-2 grid h-6 min-w-6 place-items-center rounded-md bg-black/75 px-1.5 font-display text-[12px] font-semibold text-[#fcd535] backdrop-blur">{i + 1}</span>
                  {m.rating != null && m.votes ? <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[11.5px] font-semibold text-white backdrop-blur"><Star className="h-3 w-3 fill-[#fcd535] text-[#fcd535]" />{m.rating.toFixed(1)}</span> : null}
                </>} />
            ))}
          </Row>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CLASSICS.map((m) => (
              <button key={m.title} onClick={() => search(m.title)} className="rounded-2xl border border-line bg-card px-4 py-4 text-left transition hover:-translate-y-0.5 hover:border-accent/60">
                <div className="text-[14px] font-medium leading-snug text-ink">{m.title}</div>
                <div className="mt-1 text-[12px] text-subtle">{m.year}</div>
              </button>
            ))}
          </div>
        )}
      </Reveal>

      {/* because you watched */}
      {lastTmdb && <SimilarFilms key={lastTmdb.id} id={lastTmdb.id} title={lastTmdb.title} />}

      {/* browse by mood */}
      {status.data?.tmdb && (
        <Reveal className="mt-14">
          <SectionHead icon={Compass} title="What are you in the mood for?" sub="Popular, well-reviewed films for every kind of night." />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {MOODS.map((m) => {
              const on = pick.mood === m.id;
              return (
                <button key={m.id} onClick={() => chooseMood(m.id)} aria-pressed={on}
                  className={cx("group flex items-center gap-3 rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5",
                    on ? "border-accent bg-accent text-accent-ink shadow-[0_8px_24px_-12px_var(--accent)]" : "border-line bg-card hover:border-accent/60")}>
                  <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-xl transition", on ? "bg-black/10" : "bg-accent-soft text-accent-text")}><m.icon className="h-5 w-5" /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold">{m.label}</span>
                    <span className={cx("block truncate text-[12px]", on ? "text-black/65" : "text-subtle")}>{m.text}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {genres.data?.genres && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[12.5px] text-subtle">Or a genre</span>
              {(genres.data.genres as { id: number; label: string }[]).map((g) => (
                <button key={g.id} onClick={() => setPick({ genre: g.id })}
                  className={cx("rounded-full border px-3 py-1 text-[12.5px] transition", pick.genre === g.id ? "border-accent bg-accent-soft font-semibold text-accent-text" : "border-line bg-card text-muted hover:border-accent hover:text-ink")}>
                  {g.label}
                </button>
              ))}
            </div>
          )}
          <div className="mt-6">
            {browse.loading && !browse.data ? <RowSkeleton /> : browse.data?.results?.length ? (
              <Row>
                {(browse.data.results as Trend[]).map((m) => (
                  <PosterCard key={m.id} title={m.title} poster={m.poster} onClick={() => open(m.id)}
                    sub={`${m.year || "—"}${m.votes ? ` · ${num(m.votes)} votes` : ""}`}
                    badge={m.rating != null ? <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[11.5px] font-semibold text-white backdrop-blur"><Star className="h-3 w-3 fill-[#fcd535] text-[#fcd535]" />{m.rating.toFixed(1)}</span> : null} />
                ))}
              </Row>
            ) : browse.error ? <p className="text-[13.5px] text-muted">Could not load these films right now.</p>
              : <p className="text-[13.5px] text-muted">Nothing to show for this one yet.</p>}
          </div>
        </Reveal>
      )}

      {/* match-ups */}
      <Reveal className="mt-14">
        <SectionHead icon={Swords} title="Popular match-ups"
          right={<button onClick={() => nav("/app/compare")} className="text-[13px] font-medium text-muted hover:text-ink">Pick your own →</button>} />
        <div className="grid gap-4 sm:grid-cols-2">
          {matchups.map((m) => (
            <button key={m.join()} onClick={() => openMatchup(m)} disabled={!!busy}
              className="group relative overflow-hidden rounded-2xl border border-line bg-card p-6 text-left transition hover:-translate-y-0.5 hover:border-accent/60">
              <div className="flex items-center gap-4">
                <span className="flex-1 truncate font-display text-[18px] font-semibold tracking-[-0.02em] text-ink">{m[0]}</span>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-bold text-accent-ink">{busy === m.join() ? <Spinner /> : "VS"}</span>
                <span className="flex-1 truncate text-right font-display text-[18px] font-semibold tracking-[-0.02em] text-ink">{m[1]}</span>
              </div>
              <div className="mt-3 text-center text-[12.5px] text-subtle">Verdict, critic scores and a head-to-head on acting, story and more</div>
            </button>
          ))}
        </div>
      </Reveal>

      {/* recent */}
      {recent.length > 0 && (
        <Reveal className="mt-14">
          <SectionHead icon={History} title="Recently viewed"
            right={<button onClick={() => { clearRecent(); setRecent([]); }} className="inline-flex items-center gap-1 text-[12.5px] text-subtle hover:text-ink"><X className="h-3.5 w-3.5" />Clear</button>} />
          <Row>
            {recent.map((m) => (
              <PosterCard key={m.id} title={m.title} poster={m.poster} onClick={() => open(m.id)} sub={`${m.year}${m.verdict ? ` · ${m.verdict}` : ""}`} />
            ))}
          </Row>
        </Reveal>
      )}
    </>
  );
}
