import { useNavigate } from "react-router-dom";
import {
  Aperture, BookOpen, Drama, Flag, Laugh, Megaphone, Music, Sparkles, Timer, Users, type LucideIcon,
} from "lucide-react";
import { get } from "../api";
import { useApi } from "../useApi";
import { Card, CardTitle, cx } from "./ui";
import { PosterCard, Row, RowSkeleton, SectionHead } from "./PosterRow";

export type Aspect = {
  aspect: string; mentions: number; reviews: number; positive: number; negative: number; neutral: number; score: number;
  critic_score: number | null; audience_score: number | null; praise: string | null; criticism: string | null;
};

const ICONS: Record<string, LucideIcon> = {
  Acting: Drama, Story: BookOpen, Characters: Users, Direction: Megaphone, Visuals: Aperture,
  "Music & sound": Music, Pacing: Timer, Humour: Laugh, Ending: Flag,
};
const CORE = ["Acting", "Story", "Music & sound", "Visuals"];

export const scoreWord = (s: number) => (s >= 75 ? "Loved" : s >= 60 ? "Liked" : s >= 45 ? "Mixed" : s >= 30 ? "Disliked" : "Panned");
const tone = (s: number) => (s >= 60 ? "var(--pos)" : s < 45 ? "var(--neg)" : "var(--accent)");
const toneText = (s: number) => (s >= 60 ? "text-pos-text" : s < 45 ? "text-neg-text" : "text-accent-text");

export const joinWords = (xs: string[]) => {
  const w = xs.map((x) => x.toLowerCase());
  return w.length <= 1 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`;
};

function Ring({ value, size = 64 }: { value: number; size?: number }) {
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth="6" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone(value)} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} className="transition-[stroke-dashoffset] duration-1000" />
    </svg>
  );
}

/** One score per part of the film, from every sentence that talks about it. */
export function AspectScores({ aspects, onMore }: { aspects: Aspect[]; onMore?: () => void }) {
  const shown = [...aspects]
    .sort((a, b) => Number(CORE.includes(b.aspect)) - Number(CORE.includes(a.aspect)) || b.mentions - a.mentions)
    .slice(0, 8);
  if (!shown.length) return null;
  return (
    <Card>
      <CardTitle title="Opinion by aspect" subtitle="How positively reviewers talk about each part of the film, out of 100. Every sentence is scored on its own."
        right={onMore && <button onClick={onMore} className="whitespace-nowrap text-[12.5px] font-medium text-muted hover:text-ink">See quotes →</button>} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {shown.map((x) => {
          const s = Math.round(100 * x.score); const Icon = ICONS[x.aspect] ?? Sparkles;
          return (
            <div key={x.aspect} className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-raise/50 p-4 sm:flex-row sm:items-center sm:gap-4">
              <div className="relative grid place-items-center">
                <Ring value={s} />
                <Icon className="absolute h-5 w-5 text-ink-2" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-semibold text-ink">{x.aspect}</div>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-display text-[24px] font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums">{s}</span>
                  <span className={cx("text-[12px] font-semibold", toneText(s))}>{scoreWord(s)}</span>
                </div>
                <div className="mt-1 text-[11.5px] text-subtle">{x.mentions} mention{x.mentions === 1 ? "" : "s"}</div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* --------------------------------------------------------- critics vs audience */
type Signal = { label: string; value: number; display: string; from_text?: boolean };
export type CvA = {
  critics: Signal[]; audience: Signal[]; critics_avg: number; audience_avg: number; gap: number; headline: string;
  aspects: { aspect: string; critics: number; audience: number }[];
};

const CRITIC = "var(--accent)";
const AUDIENCE = "var(--ink-2)";

function Dot({ color, className }: { color: string; className?: string }) {
  return <span className={cx("inline-block h-2.5 w-2.5 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

function SignalRow({ s, color }: { s: Signal; color: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,130px)_1fr_auto] items-center gap-3 py-2">
      <span className="truncate text-[13px] text-muted" title={s.label}>{s.label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-raise-2"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${s.value}%`, background: color }} /></div>
      <span className="w-[86px] text-right text-[12.5px] tabular-nums text-ink-2"><span className="font-semibold text-ink">{s.value}</span><span className="text-subtle"> · {s.display}</span></span>
    </div>
  );
}

export function CriticsVsAudience({ data }: { data: CvA }) {
  const lo = Math.min(data.critics_avg, data.audience_avg), hi = Math.max(data.critics_avg, data.audience_avg);
  return (
    <Card>
      <CardTitle title="Critics vs audience" subtitle="Every score on the same 0–100 scale, so you can see where professional critics and regular viewers disagree." />
      <p className="mb-6 max-w-3xl font-display text-[18px] leading-snug tracking-[-0.01em] text-ink">{data.headline}</p>

      {/* the two averages on one track */}
      <div className="mb-8 rounded-2xl border border-line bg-raise/50 px-5 pb-5 pt-4">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div><div className="flex items-center gap-2 text-[12.5px] font-medium text-muted"><Dot color={CRITIC} />Critics</div>
            <div className="mt-1 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-accent-text tabular-nums">{data.critics_avg}</div></div>
          <span className={cx("whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold", Math.abs(data.gap) < 8 ? "bg-pos-soft text-pos-text" : "bg-raise-2 text-ink-2")}>
            {Math.abs(data.gap) < 8 ? "In agreement" : `${Math.abs(data.gap)}-point gap`}
          </span>
          <div className="text-right"><div className="flex items-center justify-end gap-2 text-[12.5px] font-medium text-muted">Audience<Dot color={AUDIENCE} /></div>
            <div className="mt-1 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums">{data.audience_avg}</div></div>
        </div>
        <div className="relative h-2 rounded-full bg-raise-2">
          <div className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[var(--accent)]/40 to-[var(--ink-2)]/40" style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
          <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-[var(--surface)]" style={{ left: `${data.critics_avg}%`, background: CRITIC }} />
          <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-[var(--surface)]" style={{ left: `${data.audience_avg}%`, background: AUDIENCE }} />
        </div>
        <div className="mt-2 flex justify-between text-[11px] tabular-nums text-subtle"><span>0</span><span>50</span><span>100</span></div>
      </div>

      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-subtle"><Dot color={CRITIC} />Critics</div>
          {data.critics.map((s) => <SignalRow key={s.label} s={s} color={CRITIC} />)}
        </div>
        <div>
          <div className="mb-1 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-subtle"><Dot color={AUDIENCE} />Audience</div>
          {data.audience.map((s) => <SignalRow key={s.label} s={s} color={AUDIENCE} />)}
        </div>
      </div>

      {data.aspects.length > 0 && (
        <div className="mt-8 border-t border-line pt-6">
          <div className="mb-3 text-[13.5px] font-semibold text-ink">Where they split</div>
          <div className="space-y-1">
            {data.aspects.slice(0, 6).map((x) => {
              const l = Math.min(x.critics, x.audience), h = Math.max(x.critics, x.audience);
              return (
                <div key={x.aspect} className="grid grid-cols-[110px_1fr_74px] items-center gap-4 py-2">
                  <span className="truncate text-[13px] text-muted">{x.aspect}</span>
                  <div className="relative h-4">
                    <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
                    <div className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-subtle/60" style={{ left: `${l}%`, width: `${h - l}%` }} />
                    <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x.critics}%`, background: CRITIC }} title={`Critics ${x.critics}`} />
                    <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x.audience}%`, background: AUDIENCE }} title={`Audience ${x.audience}`} />
                  </div>
                  <span className="text-right text-[12px] tabular-nums"><span className="text-accent-text">{x.critics}</span><span className="text-subtle"> / </span><span className="text-ink-2">{x.audience}</span></span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p className="mt-6 text-[12px] text-subtle">“Critics' reviews” and “User reviews” are scored by ReviewLens from the text itself; the others are the sites' own ratings.</p>
    </Card>
  );
}

/* ---------------------------------------------------------------- similar */
type SimilarFilm = { id: string; title: string; year: string; poster: string | null; rating: number | null; shared: string[] };

export function SimilarFilms({ id, title }: { id: string; title: string }) {
  const nav = useNavigate();
  const { data, loading } = useApi(`similar:${id}`, () => get(`/live/similar?id=${encodeURIComponent(id)}`));
  const films: SimilarFilm[] = data?.results ?? [];
  if (!loading && !films.length) return null;
  const praised: string[] = data?.praised ?? [];
  return (
    <section className="mt-14">
      <SectionHead icon={Sparkles} title={<>If you liked <span className="text-accent-text">{title}</span></>}
        sub={praised.length ? `Reviewers praised its ${joinWords(praised)}. These films have a similar feel.` : "Films with a similar feel."} />
      {loading && !data ? <RowSkeleton /> : (
        <Row>
          {films.map((m) => (
            <PosterCard key={m.id} title={m.title} poster={m.poster} onClick={() => nav(`/app/movies?id=${encodeURIComponent(m.id)}`)}
              sub={m.shared.length ? <span className="text-accent-text">Also praised: {joinWords(m.shared)}</span> : m.year || "—"} />
          ))}
        </Row>
      )}
    </section>
  );
}
