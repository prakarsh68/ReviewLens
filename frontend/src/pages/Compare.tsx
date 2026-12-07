import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Clapperboard, Crown, RefreshCw, Swords, X } from "lucide-react";
import { get } from "../api";
import { useApi } from "../useApi";
import MoviePicker from "../components/MoviePicker";
import { Badge, Button, Card, CardTitle, ErrorNote, PageHeader, Skeleton, Spinner, cx } from "../components/ui";
import { MATCHUPS, SAMPLE_MATCHUP, matchupUrl } from "../matchups";
import { recordComparison } from "../profile";

type Side = "a" | "b";
type Report = { id: string; movie: { title: string; year: string; poster: string | null; genres?: string[] }; analysis: { n: number; score: number; verdict?: string; summary?: string; split: Record<string, number> } };
type AspectRow = { aspect: string; a: number | null; b: number | null; winner: Side | null; a_mentions: number; b_mentions: number };
type CriticRow = { source: string; a: string | null; b: string | null; winner: Side | null };

const CRITIC_NAMES: Record<string, string> = { "Internet Movie Database": "IMDb", "Rotten Tomatoes": "Rotten Tomatoes", Metacritic: "Metacritic" };

function Poster({ src, className }: { src: string | null; className?: string }) {
  return src ? <img src={src} alt="" className={cx("rounded-xl object-cover", className)} />
    : <div className={cx("grid place-items-center rounded-xl bg-raise-2 text-subtle", className)}><Clapperboard className="h-6 w-6" /></div>;
}

/** One side of the match-up: a picker when empty, the film's card when chosen. */
function Slot({ id, other, report, side, onPick, onClear, winner, loading }: {
  id: string | null; other: string | null; report?: Report; side: Side; onPick: (id: string) => void; onClear: () => void; winner: boolean; loading: boolean;
}) {
  const single = useApi(id && !report ? `live:${id}:0` : null, () => get(`/live/movie?id=${encodeURIComponent(id!)}`));
  const r: Report | undefined = report ?? single.data;
  if (!id) {
    return (
      <div className="flex h-full min-h-[300px] flex-col justify-center rounded-3xl border border-dashed border-line bg-card/50 p-7">
        <div className="mb-4 text-[13px] font-medium text-muted">{side === "a" ? "First movie" : "Second movie"}</div>
        <MoviePicker onPick={(m) => onPick(m.id)} autoFocus={!other} exclude={other} placeholder="Search a movie…" />
      </div>
    );
  }
  return (
    <div className={cx("relative h-full rounded-3xl border bg-card p-6 transition", winner ? "border-accent shadow-[0_0_0_5px_var(--accent-soft)]" : "border-line")}>
      <button onClick={onClear} title="Change movie" className="absolute right-4 top-4 rounded-lg p-1.5 text-subtle transition hover:bg-raise hover:text-ink"><X className="h-4 w-4" /></button>
      {!r ? (
        <div className="flex gap-5"><Skeleton className="h-[165px] w-[110px]" /><div className="flex-1 space-y-3 pt-2"><Skeleton className="h-6 w-3/4" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-10 w-1/2" /></div></div>
      ) : (
        <div className="flex gap-5">
          <Poster src={r.movie.poster} className="h-[165px] w-[110px] shrink-0 border border-line" />
          <div className="min-w-0 flex-1 pr-6">
            {winner && <Badge tone="accent" className="mb-2"><Crown className="h-3.5 w-3.5" />Better reviewed</Badge>}
            <div className="font-display text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink">{r.movie.title}</div>
            <div className="mt-1 text-[13px] text-subtle">{r.movie.year}{r.movie.genres?.length ? ` · ${r.movie.genres.slice(0, 2).join(", ")}` : ""}</div>
            {r.analysis.n > 0 ? (
              <div className="mt-4">
                <div className="text-[12px] font-medium text-muted">Audience sentiment</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className={cx("font-display text-[30px] font-semibold tracking-[-0.03em]", winner ? "text-accent-text" : "text-ink")}>{r.analysis.verdict ?? r.analysis.score}</span>
                  <span className="text-[14px] tabular-nums text-subtle">{r.analysis.score}/100</span>
                </div>
              </div>
            ) : <div className="mt-4 text-[13px] text-muted">No reviews found yet.</div>}
            <Link to={`/app/movies?id=${encodeURIComponent(r.id)}`} className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-muted hover:text-ink">Full report <ArrowRight className="h-3 w-3" /></Link>
          </div>
        </div>
      )}
      {loading && r && <div className="absolute bottom-4 right-4"><Spinner className="text-subtle" /></div>}
    </div>
  );
}

function Mood({ split, n }: { split: Record<string, number>; n: number }) {
  if (!n) return <div className="h-2.5 rounded-full bg-raise-2" />;
  return (
    <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full">
      {split.positive ? <div className="bg-pos" style={{ width: `${(split.positive / n) * 100}%` }} /> : null}
      {split.mixed ? <div className="bg-subtle" style={{ width: `${(split.mixed / n) * 100}%` }} /> : null}
      {split.negative ? <div className="bg-neg" style={{ width: `${(split.negative / n) * 100}%` }} /> : null}
    </div>
  );
}

/** Butterfly row: film A's score grows left, film B's grows right. */
function AspectFaceOff({ row }: { row: AspectRow }) {
  const bar = (v: number | null, side: Side) => (
    <div className={cx("flex items-center gap-3", side === "a" ? "flex-row-reverse" : "")}>
      <div className={cx("relative h-2.5 flex-1 overflow-hidden rounded-full bg-raise-2", side === "a" ? "rotate-180" : "")}>
        {v != null && <div className={cx("absolute inset-y-0 left-0 rounded-full transition-all duration-700", row.winner === side ? "bg-accent" : "bg-subtle/70")} style={{ width: `${v}%` }} />}
      </div>
      <span className={cx("w-9 text-[13px] tabular-nums", side === "a" ? "text-right" : "", row.winner === side ? "font-semibold text-accent-text" : "text-muted")}>{v ?? "—"}</span>
    </div>
  );
  return (
    <div className="grid grid-cols-[1fr_120px_1fr] items-center gap-4 py-3.5">
      {bar(row.a, "a")}
      <div className="text-center text-[13.5px] font-medium text-ink">{row.aspect}</div>
      {bar(row.b, "b")}
    </div>
  );
}

export default function Compare() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const a = params.get("a"), b = params.get("b");
  const [refresh, setRefresh] = useState(0);
  const status = useApi("live-status", () => get("/live/status"));
  const cmp = useApi(a && b ? `cmp:${a}:${b}:${refresh}` : null, () => get(`/live/compare?a=${encodeURIComponent(a!)}&b=${encodeURIComponent(b!)}${refresh ? "&refresh=true" : ""}`));
  const [busy, setBusy] = useState<string | null>(null);

  const set = (side: Side, id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set(side, id); else next.delete(side);
    setParams(next);
  };
  const openMatchup = async (m: [string, string]) => {
    setBusy(m.join()); try { nav(await matchupUrl(m)); } finally { setBusy(null); }
  };

  const d = cmp.data;
  useEffect(() => {
    if (!d || !a || !b) return;
    const key = `rl-cmp:${[a, b].sort().join("|")}`;  // count each pair once per session
    if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, "1"); recordComparison(); }
  }, [d, a, b]);
  const ra: Report | undefined = d?.a, rb: Report | undefined = d?.b;
  const matchups = status.data?.demo ? [SAMPLE_MATCHUP] : MATCHUPS;

  return (
    <>
      <PageHeader eyebrow="Compare" title="Which one do people like more?"
        description="Pick two movies and see them side by side: the overall verdict, critic scores and how each does on acting, story, music and more." />

      <div className="relative grid items-stretch gap-5 md:grid-cols-2">
        <Slot id={a} other={b} side="a" report={ra} onPick={(id) => set("a", id)} onClear={() => set("a", null)} winner={d?.overall === "a"} loading={cmp.loading} />
        <Slot id={b} other={a} side="b" report={rb} onPick={(id) => set("b", id)} onClear={() => set("b", null)} winner={d?.overall === "b"} loading={cmp.loading} />
        <div className="pointer-events-none absolute left-1/2 top-1/2 hidden h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line bg-canvas font-display text-[13px] font-semibold text-subtle md:grid">vs</div>
      </div>

      {!(a && b) && (
        <section className="mt-12">
          <h2 className="mb-4 text-[15px] font-semibold text-ink">Popular match-ups</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {matchups.map((m) => (
              <button key={m.join()} onClick={() => openMatchup(m)} disabled={!!busy}
                className="group flex items-center justify-between rounded-2xl border border-line bg-card px-5 py-4 text-left transition hover:border-accent/60">
                <span className="text-[14.5px] font-medium text-ink">{m[0]} <span className="mx-1.5 text-subtle">vs</span> {m[1]}</span>
                {busy === m.join() ? <Spinner className="text-subtle" /> : <Swords className="h-4 w-4 text-subtle transition group-hover:text-accent-text" />}
              </button>
            ))}
          </div>
        </section>
      )}

      {a && b && cmp.error && <div className="mt-8"><ErrorNote message={cmp.error} /></div>}
      {a && b && !d && cmp.loading && (
        <div className="mt-8 space-y-6">
          <Skeleton className="h-28 w-full" />
          <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="h-52" /><Skeleton className="h-52" /></div>
          <Skeleton className="h-64 w-full" />
          <p className="text-center text-[13px] text-subtle">Gathering reviews for both movies…</p>
        </div>
      )}

      {d && ra && rb && (
        <div className="fade-up mt-8 space-y-6">
          <Card>
            <div className="mb-2 text-[12.5px] font-medium uppercase tracking-[0.12em] text-subtle">The verdict</div>
            <p className="max-w-3xl font-display text-[21px] leading-snug tracking-[-0.015em] text-ink">{d.bottom_line}</p>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardTitle title="Critic scores" subtitle="From IMDb, Rotten Tomatoes and Metacritic" />
              {d.critics.length === 0 ? <p className="text-[13.5px] text-muted">No critic scores available for these films yet.</p> : (
                <div className="divide-y divide-line">
                  <div className="grid grid-cols-[1fr_1fr_1fr] gap-4 pb-2 text-[12px] text-subtle"><span /><span className="min-w-0 truncate text-right" title={ra.movie.title}>{ra.movie.title}</span><span className="min-w-0 truncate text-right" title={rb.movie.title}>{rb.movie.title}</span></div>
                  {(d.critics as CriticRow[]).map((c) => (
                    <div key={c.source} className="grid grid-cols-[1fr_1fr_1fr] items-center gap-4 py-3 text-[14px]">
                      <span className="text-muted">{CRITIC_NAMES[c.source] ?? c.source}</span>
                      {(["a", "b"] as Side[]).map((s) => (
                        <span key={s} className={cx("text-right tabular-nums", c.winner === s ? "font-semibold text-accent-text" : "text-ink-2")}>
                          {c.winner === s && <Crown className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" />}{c[s] ?? "—"}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card>
              <CardTitle title="How reviewers feel" subtitle="Share of positive, mixed and negative reviews" />
              <div className="space-y-6">
                {[ra, rb].map((r) => (
                  <div key={r.id}>
                    <div className="mb-2 flex justify-between text-[13px]"><span className="truncate font-medium text-ink">{r.movie.title}</span><span className="text-subtle">{r.analysis.n} reviews</span></div>
                    <Mood split={r.analysis.split} n={r.analysis.n} />
                  </div>
                ))}
                <div className="flex flex-wrap gap-4 pt-1 text-[12px] text-muted">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-pos" />Positive</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-subtle" />Mixed</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-neg" />Negative</span>
                </div>
              </div>
            </Card>
          </div>

          <Card>
            <CardTitle title="Head to head" subtitle="How positively reviewers talk about each part of the film (0–100). The winner of each row is highlighted."
              right={<Button variant="ghost" size="sm" onClick={() => setRefresh((x) => x + 1)}><RefreshCw className="h-3.5 w-3.5" />Fetch again</Button>} />
            {d.aspects.length === 0 ? <p className="text-[13.5px] text-muted">Not enough reviews mention specific aspects yet.</p> : (
              <>
                <div className="grid grid-cols-[1fr_120px_1fr] gap-4 pb-1 text-[12.5px] font-medium">
                  <span className="truncate text-right text-ink-2">{ra.movie.title}</span><span /><span className="truncate text-ink-2">{rb.movie.title}</span>
                </div>
                <div className="divide-y divide-line">{(d.aspects as AspectRow[]).map((r) => <AspectFaceOff key={r.aspect} row={r} />)}</div>
              </>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
