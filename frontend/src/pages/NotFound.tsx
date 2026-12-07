import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Clapperboard, Projector } from "lucide-react";
import { CinemaArt } from "../components/CinemaArt";
import { Brand, Button } from "../components/ui";

/** "Scene missing": shown for any address that does not exist, inside the app or outside it. */
export default function NotFound({ standalone }: { standalone?: boolean }) {
  const nav = useNavigate();
  const body = (
    <div className="relative mx-auto flex max-w-xl flex-col items-center py-10 text-center">
      <div className="pointer-events-none absolute -top-10 h-72 w-72 rounded-full bg-[radial-gradient(circle,var(--glow)_0%,transparent_70%)]" />
      <div className="relative w-full overflow-hidden rounded-3xl border border-line bg-card">
        <div className="filmstrip-h h-6 bg-[#141008]" />
        <div className="px-8 py-10">
          <div className="font-brand text-[120px] leading-[0.85] tracking-[0.04em] text-accent-text sm:text-[150px]">404</div>
          <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.3em] text-subtle">Scene missing · Take 404</div>
        </div>
        <div className="filmstrip-h h-6 bg-[#141008]" />
      </div>
      <h1 className="mt-9 font-display text-[28px] font-semibold tracking-[-0.03em] text-ink">This scene didn't make the final cut.</h1>
      <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">The page you're looking for was moved, deleted or never filmed. Let's get you back to the show.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Button onClick={() => nav("/app")}><Projector className="h-4 w-4" />Back to home</Button>
        <Button variant="secondary" onClick={() => nav("/app/movies")}><Clapperboard className="h-4 w-4" />Search a movie</Button>
        <Button variant="ghost" onClick={() => nav(-1)}><ArrowLeft className="h-4 w-4" />Go back</Button>
      </div>
      <CinemaArt className="mt-12 w-[260px] text-accent-text opacity-40" />
    </div>
  );
  if (!standalone) return body;
  return (
    <div className="min-h-screen bg-canvas px-5">
      <div className="cinema-pattern pointer-events-none fixed inset-0 opacity-[0.05]" />
      <header className="relative mx-auto flex h-20 max-w-6xl items-center"><Link to="/"><Brand size={32} /></Link></header>
      <main className="relative">{body}</main>
    </div>
  );
}
