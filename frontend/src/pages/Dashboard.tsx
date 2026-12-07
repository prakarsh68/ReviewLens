import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Clapperboard, Search as SearchIcon, Sparkles, UploadCloud, X } from "lucide-react";
import { Button, Reveal } from "../components/ui";
import { clearRecent, readRecent, type Recent } from "../recent";

const ACTIONS = [
  { to: "/app/movies", icon: Clapperboard, title: "Movie reviews", text: "Everything reviewers say about a film, from every source, in one page." },
  { to: "/app/analyze", icon: Sparkles, title: "Check a review", text: "Paste any review and see whether it is positive or negative, and why." },
  { to: "/app/studio", icon: UploadCloud, title: "Bulk analysis", text: "Upload a CSV or paste many reviews and get one summary report." },
];

const SUGGESTIONS = ["Interstellar", "Oppenheimer", "Parasite", "The Dark Knight", "Barbie", "La La Land"];

export default function Dashboard() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<Recent[]>(readRecent);
  const search = (t: string) => t.trim() && nav(`/app/movies?q=${encodeURIComponent(t.trim())}`);

  return (
    <>
      <div className="mb-10 pt-4">
        <h1 className="font-display text-[34px] font-semibold leading-tight tracking-[-0.035em] text-ink sm:text-[42px]">
          Which movie are you <span className="text-accent-text">curious about?</span>
        </h1>
        <p className="mt-3 max-w-xl text-[15.5px] leading-relaxed text-muted">Search a title to see what audiences and critics really think of it.</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); search(q); }}
        className="flex items-center gap-2 rounded-2xl border border-line bg-card p-2 shadow-[var(--shadow)] transition focus-within:border-accent focus-within:shadow-[0_0_0_5px_var(--accent-soft)]">
        <SearchIcon className="ml-3 h-5 w-5 shrink-0 text-subtle" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a movie title…"
          className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-subtle" />
        <Button type="submit" size="lg" disabled={!q.trim()}>Search</Button>
      </form>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[12.5px] text-subtle">Popular</span>
        {SUGGESTIONS.map((s) => (
          <button key={s} onClick={() => search(s)} className="rounded-full border border-line px-3 py-1 text-[12.5px] text-muted transition hover:border-accent hover:text-ink">{s}</button>
        ))}
      </div>

      {recent.length > 0 && (
        <section className="mt-14">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-ink">Recently viewed</h2>
            <button onClick={() => { clearRecent(); setRecent([]); }} className="inline-flex items-center gap-1 text-[12.5px] text-subtle hover:text-ink"><X className="h-3.5 w-3.5" />Clear</button>
          </div>
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {recent.map((m) => (
              <button key={m.id} onClick={() => nav(`/app/movies?id=${encodeURIComponent(m.id)}`)} className="group text-left">
                <div className="overflow-hidden rounded-xl border border-line transition duration-300 group-hover:-translate-y-1 group-hover:border-accent">
                  {m.poster ? <img src={m.poster} alt="" className="aspect-[2/3] w-full object-cover" />
                    : <div className="grid aspect-[2/3] w-full place-items-center bg-raise-2 text-subtle"><Clapperboard className="h-6 w-6" /></div>}
                </div>
                <div className="mt-2 truncate text-[13px] font-medium text-ink">{m.title}</div>
                <div className="text-[12px] text-subtle">{m.year}{m.verdict ? ` · ${m.verdict}` : ""}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="mt-14">
        <h2 className="mb-4 text-[15px] font-semibold text-ink">What you can do</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {ACTIONS.map((a, i) => (
            <Reveal key={a.to} delay={i * 60}>
              <button onClick={() => nav(a.to)} className="group h-full w-full rounded-2xl border border-line bg-card p-6 text-left transition hover:-translate-y-0.5 hover:border-accent/60">
                <div className="mb-5 grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent-text"><a.icon className="h-5 w-5" /></div>
                <div className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">{a.title}<ArrowRight className="h-4 w-4 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" /></div>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{a.text}</p>
              </button>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
