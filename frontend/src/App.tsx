import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect, useState } from "react";
import {
  BarChart3, BookOpen, Boxes, FileSearch, Gauge, Layers, Menu, Network, ScanText, Sparkles, Type, UploadCloud, X,
} from "lucide-react";
import { get } from "./api";
import { cx, LoadingBlock } from "./components/ui";
const Overview = lazy(() => import("./pages/Overview"));
const Analyze = lazy(() => import("./pages/Analyze"));
const DataStudio = lazy(() => import("./pages/DataStudio"));
const Explorer = lazy(() => import("./pages/Explorer"));
const Search = lazy(() => import("./pages/Search"));
const Topics = lazy(() => import("./pages/Topics"));
const Autocomplete = lazy(() => import("./pages/Autocomplete"));
const Embeddings = lazy(() => import("./pages/Embeddings"));
const Models = lazy(() => import("./pages/Models"));
const Methodology = lazy(() => import("./pages/Methodology"));

const NAV = [
  { group: "Workspace", items: [
    { to: "/", label: "Overview", icon: Gauge },
    { to: "/analyze", label: "Analyze a review", icon: Sparkles },
    { to: "/studio", label: "Data studio", icon: UploadCloud },
  ]},
  { group: "Explore", items: [
    { to: "/explorer", label: "Text explorer", icon: ScanText },
    { to: "/search", label: "Similar reviews", icon: FileSearch },
    { to: "/topics", label: "Topics", icon: Layers },
  ]},
  { group: "Language", items: [
    { to: "/autocomplete", label: "Autocomplete", icon: Type },
    { to: "/embeddings", label: "Word embeddings", icon: Network },
  ]},
  { group: "Evaluate", items: [
    { to: "/models", label: "Models", icon: BarChart3 },
    { to: "/methodology", label: "Methodology", icon: BookOpen },
  ]},
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const [health, setHealth] = useState<{ status: string; models: string[] } | null>(null);
  useEffect(() => {
    const load = () => get("/health").then(setHealth).catch(() => setHealth(null));
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <div className="grid h-8 w-8 place-items-center rounded-[9px] bg-ink">
          <svg viewBox="0 0 32 32" className="h-5 w-5"><circle cx="14.5" cy="14.5" r="6.5" fill="none" stroke="#fff" strokeWidth="2.6" /><path d="M19.5 19.5l5 5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /><circle cx="14.5" cy="14.5" r="2.2" fill="#5b8def" /></svg>
        </div>
        <div>
          <div className="text-[15px] font-semibold tracking-[-0.02em]">ReviewLens</div>
          <div className="-mt-0.5 text-[11px] text-subtle">Review intelligence</div>
        </div>
      </div>
      <nav className="scrollbar-thin flex-1 space-y-6 overflow-y-auto px-3 pt-4">
        {NAV.map((g) => (
          <div key={g.group}>
            <div className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle">{g.group}</div>
            <div className="space-y-0.5">
              {g.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  onClick={onNavigate}
                  className={({ isActive }) => cx(
                    "group flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors",
                    isActive ? "bg-white text-ink shadow-[0_1px_2px_rgba(16,18,24,0.06),0_0_0_1px_#e7e8ec]" : "text-muted hover:bg-white/70 hover:text-ink",
                  )}
                >
                  {({ isActive }) => (<>
                    <Icon className={cx("h-[17px] w-[17px]", isActive ? "text-ink" : "text-subtle group-hover:text-ink")} strokeWidth={1.8} />
                    {label}
                  </>)}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="m-3 rounded-xl border border-line bg-white px-3.5 py-3">
        <div className="flex items-center gap-2 text-[12px] font-medium text-ink">
          <span className={cx("h-2 w-2 rounded-full", health ? "bg-[#12a37a]" : "bg-[#c4c7cf]")} />
          {health ? "API connected" : "Connecting…"}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-subtle">
          <Boxes className="h-3.5 w-3.5" />
          {health ? `${health.models.length} sentiment models loaded` : "Waiting for backend"}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line bg-[#f2f2f4] lg:block">
        <Sidebar />
      </aside>
      {/* mobile */}
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur lg:hidden">
        <span className="font-semibold tracking-[-0.02em]">ReviewLens</span>
        <button onClick={() => setOpen(true)} className="rounded-md p-2 hover:bg-line-2"><Menu className="h-5 w-5" /></button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/20" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[264px] bg-[#f2f2f4] shadow-xl">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-md p-1.5 hover:bg-white"><X className="h-4 w-4" /></button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
      <main className="lg:pl-[248px]">
        <div key={loc.pathname} className="fade-up mx-auto max-w-[1240px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          <Suspense fallback={<LoadingBlock rows={3} />}>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/analyze" element={<Analyze />} />
            <Route path="/studio" element={<DataStudio />} />
            <Route path="/explorer" element={<Explorer />} />
            <Route path="/search" element={<Search />} />
            <Route path="/topics" element={<Topics />} />
            <Route path="/autocomplete" element={<Autocomplete />} />
            <Route path="/embeddings" element={<Embeddings />} />
            <Route path="/models" element={<Models />} />
            <Route path="/methodology" element={<Methodology />} />
            <Route path="*" element={<Overview />} />
          </Routes>
          </Suspense>
          <footer className="mt-16 border-t border-line pt-6 text-[12px] text-subtle">
            ReviewLens · NLP &amp; Text Mining (Chapter 7) · IMDB 50k movie reviews
          </footer>
        </div>
      </main>
    </div>
  );
}
