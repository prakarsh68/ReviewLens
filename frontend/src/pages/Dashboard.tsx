import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Clapperboard, Flame, History, Search as SearchIcon, Star, Swords, X } from "lucide-react";
import { get, num } from "../api";
import { useApi } from "../useApi";
import { Button, Reveal, Skeleton, Spinner } from "../components/ui";
import { clearRecent, readRecent, type Recent } from "../recent";
import { MATCHUPS, SAMPLE_MATCHUP, matchupUrl } from "../matchups";

const SUGGESTIONS = ["Interstellar", "Oppenheimer", "Parasite", "The Dark Knight", "Barbie", "La La Land"];

/** Shown when there is no TMDB key, so the trending row is never empty. */
const CLASSICS = [
  { title: "The Shawshank Redemption", year: "1994" }, { title: "The Godfather", year: "1972" }, { title: "Pulp Fiction", year: "1994" },
  { title: "Spirited Away", year: "2001" }, { title: "Inception", year: "2010" }, { title: "Whiplash", year: "2014" },
  { title: "Get Out", year: "2017" }, { title: "Everything Everywhere All at Once", year: "2022" },
];

type Trend = { id: string; title: string; year: string; poster: string | null; rating: number | null; votes: number | null };

function SectionHead({ icon: Icon, title, right }: { icon: typeof Flame; title: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-4">
      <h2 className="flex items-center gap-2.5 font-display text-[20px] font-semibold tracking-[-0.02em] text-ink">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-soft text-accent-text"><Icon className="h-4 w-4" /></span>{title}
      </h2>
      {right}
    </div>
  );
}

function PosterCard({ title, sub, poster, onClick, badge }: { title: string; sub: string; poster: string | null; onClick: () => void; badge?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="group w-[150px] shrink-0 snap-start text-left sm:w-[168px]">
      <div className="relative overflow-hidden rounded-xl border border-line transition duration-300 group-hover:-translate-y-1 group-hover:border-accent group-hover:shadow-[0_0_0_4px_var(--accent-soft)]">
        {poster ? <img src={poster} alt="" loading="lazy" className="aspect-[2/3] w-full object-cover" />
          : <div className="grid aspect-[2/3] w-full place-items-center bg-raise-2 px-3 text-center text-subtle"><Clapperboard className="h-6 w-6" /></div>}
        {badge}
      </div>
      <div className="mt-2.5 line-clamp-2 text-[13.5px] font-medium leading-snug text-ink">{title}</div>
      <div className="mt-0.5 text-[12px] text-subtle">{sub}</div>
    </button>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * 540, behavior: "smooth" });
  return (
    <div className="group/row relative">
      <div ref={ref} className="scrollbar-thin -mx-1 flex snap-x items-start gap-4 overflow-x-auto px-1 pb-3">{children}</div>
      {[-1, 1].map((d) => (
        <button key={d} onClick={() => scroll(d)} aria-label={d < 0 ? "Scroll left" : "Scroll right"}
          className={`absolute top-[38%] hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-line bg-card/95 text-ink opacity-0 shadow-[var(--shadow)] backdrop-blur transition group-hover/row:opacity-100 md:grid ${d < 0 ? "-left-4" : "-right-4"}`}>
          {d < 0 ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<Recent[]>(readRecent);
  const [busy, setBusy] = useState<string | null>(null);
  const trending = useApi("trending", () => get("/live/trending"));
  const status = useApi("live-status", () => get("/live/status"));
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
          <div className="flex gap-4 overflow-hidden">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[2/3] w-[168px] shrink-0" />)}</div>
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
