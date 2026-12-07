import { lazy, Suspense, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import {
  BarChart3, BookOpen, ChevronDown, Clapperboard, FileSearch, FlaskConical, Home, LayoutGrid, Layers, Menu, Network, ScanText, Sparkles, Type, UploadCloud, X,
} from "lucide-react";
import { get } from "./api";
import { cx, LoadingBlock, Logo, ThemeToggle } from "./components/ui";

const Landing = lazy(() => import("./pages/Landing"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Movies = lazy(() => import("./pages/Movies"));
const Analyze = lazy(() => import("./pages/Analyze"));
const DataStudio = lazy(() => import("./pages/DataStudio"));
const Explorer = lazy(() => import("./pages/Explorer"));
const Search = lazy(() => import("./pages/Search"));
const Topics = lazy(() => import("./pages/Topics"));
const Autocomplete = lazy(() => import("./pages/Autocomplete"));
const Embeddings = lazy(() => import("./pages/Embeddings"));
const Models = lazy(() => import("./pages/Models"));
const Methodology = lazy(() => import("./pages/Methodology"));

const MAIN = [
  { to: "/app", label: "Home", icon: LayoutGrid },
  { to: "/app/movies", label: "Movie reviews", icon: Clapperboard, badge: "Live" },
  { to: "/app/analyze", label: "Check a review", icon: Sparkles },
  { to: "/app/studio", label: "Bulk analysis", icon: UploadCloud },
];
const LAB = [
  { to: "/app/explorer", label: "Text explorer", icon: ScanText },
  { to: "/app/search", label: "Similar reviews", icon: FileSearch },
  { to: "/app/topics", label: "Topics", icon: Layers },
  { to: "/app/autocomplete", label: "Autocomplete", icon: Type },
  { to: "/app/embeddings", label: "Word embeddings", icon: Network },
  { to: "/app/models", label: "Models", icon: BarChart3 },
  { to: "/app/methodology", label: "Methodology", icon: BookOpen },
];

type Item = { to: string; label: string; icon: typeof Home; badge?: string };

function NavItem({ to, label, icon: Icon, badge, onNavigate, small }: Item & { onNavigate?: () => void; small?: boolean }) {
  return (
    <NavLink to={to} end={to === "/app"} onClick={onNavigate} className={({ isActive }) => cx(
      "group relative flex items-center gap-3 rounded-xl px-3 font-medium transition-all duration-200",
      small ? "py-2 text-[13px]" : "py-2.5 text-[14px]",
      isActive ? "bg-raise text-ink" : "text-muted hover:bg-raise/60 hover:text-ink",
    )}>
      {({ isActive }) => (<>
        <span className={cx("absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent transition-opacity", isActive ? "opacity-100" : "opacity-0")} />
        <Icon className={cx(small ? "h-4 w-4" : "h-[18px] w-[18px]", isActive ? "text-accent-text" : "text-subtle group-hover:text-ink")} strokeWidth={1.8} />
        <span className="flex-1">{label}</span>
        {badge && <span className="rounded-md bg-accent px-1.5 py-[1px] text-[10px] font-bold uppercase tracking-wider text-accent-ink">{badge}</span>}
      </>)}
    </NavLink>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const loc = useLocation();
  const inLab = LAB.some((i) => loc.pathname.startsWith(i.to));
  const [labOpen, setLabOpen] = useState(inLab);
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    const load = () => get("/health").then(() => setOnline(true)).catch(() => setOnline(false));
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex h-full flex-col">
      <Link to="/" onClick={onNavigate} className="flex h-[72px] items-center gap-3 px-6">
        <Logo size={30} />
        <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">ReviewLens</span>
      </Link>
      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-4 pt-2">
        <div className="space-y-1">{MAIN.map((i) => <NavItem key={i.to} {...i} onNavigate={onNavigate} />)}</div>
        <div className="mt-8">
          <button onClick={() => setLabOpen(!labOpen)} className="flex w-full items-center gap-2 px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-subtle transition hover:text-ink">
            <FlaskConical className="h-3.5 w-3.5" />Lab<span className="ml-1 normal-case tracking-normal text-subtle/80">· how it works</span>
            <ChevronDown className={cx("ml-auto h-3.5 w-3.5 transition-transform duration-300", labOpen && "rotate-180")} />
          </button>
          <div className={cx("grid transition-all duration-300", labOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
            <div className="space-y-0.5 overflow-hidden">{LAB.map((i) => <NavItem key={i.to} {...i} small onNavigate={onNavigate} />)}</div>
          </div>
        </div>
      </nav>
      <div className="flex items-center gap-2 border-t border-line px-4 py-4">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-[12px] font-medium text-muted">
          <span className={cx("h-2 w-2 rounded-full", online ? "bg-[#22c55e] shadow-[0_0_0_3px_rgba(34,197,94,0.18)]" : online === false ? "bg-neg" : "bg-subtle")} />
          {online ? "Ready" : online === false ? "Server offline" : "Connecting…"}
        </div>
        <Link to="/" onClick={onNavigate} title="Home" className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-card text-muted transition hover:text-ink"><Home className="h-4 w-4" /></Link>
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
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[256px] border-r border-line bg-card lg:block"><Sidebar /></aside>
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-canvas/85 px-4 backdrop-blur-xl lg:hidden">
        <Link to="/" className="flex items-center gap-2"><Logo size={26} /><span className="font-display font-semibold">ReviewLens</span></Link>
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink hover:bg-raise" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
      </div>
      <div className={cx("fixed inset-0 z-40 transition lg:hidden", open ? "pointer-events-auto" : "pointer-events-none")}>
        <div className={cx("absolute inset-0 bg-black/50 transition-opacity duration-300", open ? "opacity-100" : "opacity-0")} onClick={() => setOpen(false)} />
        <div className={cx("absolute inset-y-0 left-0 w-[272px] border-r border-line bg-card transition-transform duration-300", open ? "translate-x-0" : "-translate-x-full")}>
          <button onClick={() => setOpen(false)} className="absolute right-3 top-5 rounded-lg p-1.5 text-muted hover:bg-raise" aria-label="Close menu"><X className="h-4 w-4" /></button>
          <Sidebar onNavigate={() => setOpen(false)} />
        </div>
      </div>
      <main className="lg:pl-[256px]">
        <div key={loc.pathname} className="fade-up mx-auto max-w-[1180px] px-5 py-10 sm:px-8 lg:px-12 lg:py-14">
          <Suspense fallback={<LoadingBlock rows={3} />}>
            <Routes>
              <Route index element={<Dashboard />} />
              <Route path="movies" element={<Movies />} />
              <Route path="analyze" element={<Analyze />} />
              <Route path="studio" element={<DataStudio />} />
              <Route path="explorer" element={<Explorer />} />
              <Route path="search" element={<Search />} />
              <Route path="topics" element={<Topics />} />
              <Route path="autocomplete" element={<Autocomplete />} />
              <Route path="embeddings" element={<Embeddings />} />
              <Route path="models" element={<Models />} />
              <Route path="methodology" element={<Methodology />} />
              <Route path="*" element={<Navigate to="/app" replace />} />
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
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app/*" element={<AppShell />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
