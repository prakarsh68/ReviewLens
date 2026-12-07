import { useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Clapperboard } from "lucide-react";
import { Skeleton, cx } from "./ui";

export function PosterCard({ title, sub, poster, onClick, badge, className }: {
  title: string; sub: ReactNode; poster: string | null; onClick: () => void; badge?: ReactNode; className?: string;
}) {
  return (
    <button onClick={onClick} className={cx("group w-[150px] shrink-0 snap-start text-left sm:w-[168px]", className)}>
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

/** Horizontal, snap-scrolling row of posters with arrow buttons on hover. */
export function Row({ children }: { children: ReactNode }) {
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

/** Loading placeholder shaped like a poster row. */
export function RowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="flex gap-4 overflow-hidden">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="w-[150px] shrink-0 sm:w-[168px]">
          <Skeleton className="aspect-[2/3] w-full" />
          <Skeleton className="mt-2.5 h-4 w-4/5" />
          <Skeleton className="mt-1.5 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function SectionHead({ icon: Icon, title, sub, right }: { icon: typeof Clapperboard; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2.5 font-display text-[20px] font-semibold tracking-[-0.02em] text-ink">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-text"><Icon className="h-4 w-4" /></span>
          <span className="min-w-0 truncate">{title}</span>
        </h2>
        {sub && <p className="mt-1.5 pl-[42px] text-[13px] text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
