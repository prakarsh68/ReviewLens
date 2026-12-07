import { lazy, Suspense, useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import {
  Clapperboard, Film, Home, Menu, MessageSquareQuote, Projector, Tickets, X,
} from "lucide-react";
import { get } from "./api";
import { Brand, cx, LoadingBlock, ThemeToggle } from "./components/ui";
import { CinemaArt } from "./components/CinemaArt";
import { Avatar, ProfileName } from "./components/Profile";
import { RouteTransition, ScrollTop } from "./components/Transitions";

const Landing = lazy(() => import("./pages/Landing"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Movies = lazy(() => import("./pages/Movies"));
const Compare = lazy(() => import("./pages/Compare"));
const Analyze = lazy(() => import("./pages/Analyze"));
const DataStudio = lazy(() => import("./pages/DataStudio"));
const Profile = lazy(() => import("./pages/Profile"));
const NotFound = lazy(() => import("./pages/NotFound"));

const MAIN = [
  { to: "/app", label: "Home", icon: Projector },
  { to: "/app/movies", label: "Movie reviews", icon: Clapperboard, badge: "Live" },
  { to: "/app/compare", label: "Compare movies", icon: Tickets },
  { to: "/app/analyze", label: "Check a review", icon: MessageSquareQuote },
  { to: "/app/studio", label: "Bulk analysis", icon: Film },
];

type Item = { to: string; label: string; icon: typeof Home; badge?: string };

/** The active page is drawn as a yellow cinema ticket with notched sides. */
function NavItem({ to, label, icon: Icon, badge, onNavigate }: Item & { onNavigate?: () => void }) {
  return (
    <NavLink to={to} end={to === "/app"} onClick={onNavigate} className={({ isActive }) => cx(
      "group relative flex items-center gap-3 rounded-lg px-4 py-3 text-[14px] font-medium transition-all duration-300",
      isActive ? "ticket bg-accent text-accent-ink shadow-[0_6px_20px_-8px_var(--accent)]" : "text-muted hover:bg-raise hover:text-ink",
    )}>
      {({ isActive }) => (<>
        <Icon className={cx("h-[18px] w-[18px] shrink-0 transition-transform duration-300 group-hover:scale-110", isActive ? "" : "text-subtle group-hover:text-accent-text")} strokeWidth={isActive ? 2.1 : 1.8} />
        <span className="flex-1 whitespace-nowrap">{label}</span>
        {isActive && !badge && <span className="h-5 border-l-2 border-dashed border-black/25" />}
        {badge && <span className={cx("rounded-md px-1.5 py-[1px] text-[10px] font-bold uppercase tracking-wider", isActive ? "bg-black text-[#fcd535]" : "bg-accent text-accent-ink")}>{badge}</span>}
      </>)}
    </NavLink>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    const load = () => get("/health").then(() => setOnline(true)).catch(() => setOnline(false));
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <div className="cinema-pattern pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute -left-20 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(circle,var(--glow)_0%,transparent_70%)]" />
      <Link to="/" onClick={onNavigate} className="relative flex h-[76px] items-center gap-3 px-6">
        <Brand size={34} />
      </Link>
      <nav className="relative px-4 pt-3">
        <div className="mb-3 flex items-center gap-2 px-2 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-subtle">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neg" />Now showing
        </div>
        <div className="space-y-1.5">{MAIN.map((i) => <NavItem key={i.to} {...i} onNavigate={onNavigate} />)}</div>
      </nav>
      <div className="relative mt-auto px-6 pb-2">
        <CinemaArt className="w-full text-accent-text opacity-80 [[data-theme=light]_&]:opacity-60" />
      </div>
      <div className="relative flex items-center gap-2 border-t border-line px-4 py-4">
        <NavLink to="/app/profile" onClick={onNavigate} className={({ isActive }) => cx("flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1.5 transition hover:bg-raise", isActive && "bg-raise")}>
          <Avatar size={34} />
          <span className="min-w-0">
            <ProfileName className="block truncate text-[13px] font-semibold text-ink" />
            <span className="flex items-center gap-1.5 text-[11.5px] text-subtle">
              <span className={cx("h-1.5 w-1.5 rounded-full", online ? "bg-[#22c55e]" : online === false ? "bg-neg" : "bg-subtle")} />
              {online ? "Online" : online === false ? "Server offline" : "Connecting…"}
            </span>
          </span>
        </NavLink>
        <ThemeToggle />
      </div>
    </div>
  );
}

function AppShell() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [loc.pathname]);
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] bg-card pr-[14px] lg:block"><Sidebar /><div className="filmstrip absolute inset-y-0 right-0 w-[14px]" /></aside>
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-canvas/85 px-4 backdrop-blur-xl lg:hidden">
        <Link to="/" className="flex items-center"><Brand size={28} /></Link>
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink hover:bg-raise" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
      </div>
      <div className={cx("fixed inset-0 z-40 transition lg:hidden", open ? "pointer-events-auto" : "pointer-events-none")}>
        <div className={cx("absolute inset-0 bg-black/50 transition-opacity duration-300", open ? "opacity-100" : "opacity-0")} onClick={() => setOpen(false)} />
        <div className={cx("absolute inset-y-0 left-0 w-[272px] border-r border-line bg-card transition-transform duration-300", open ? "translate-x-0" : "-translate-x-full")}>
          <button onClick={() => setOpen(false)} className="absolute right-3 top-5 rounded-lg p-1.5 text-muted hover:bg-raise" aria-label="Close menu"><X className="h-4 w-4" /></button>
          <Sidebar onNavigate={() => setOpen(false)} />
        </div>
      </div>
      <main className="lg:pl-[264px]">
        <div key={loc.pathname} className="fade-up mx-auto max-w-[1180px] px-5 py-10 sm:px-8 lg:px-12 lg:py-14">
          <Suspense fallback={<LoadingBlock rows={3} />}>
            <Routes>
              <Route index element={<Dashboard />} />
              <Route path="movies" element={<Movies />} />
              <Route path="compare" element={<Compare />} />
              <Route path="analyze" element={<Analyze />} />
              <Route path="profile" element={<Profile />} />
              <Route path="studio" element={<DataStudio />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <RouteTransition />
      <ScrollTop />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app/*" element={<AppShell />} />
        <Route path="*" element={<NotFound standalone />} />
      </Routes>
    </Suspense>
  );
}
