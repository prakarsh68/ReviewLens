import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bookmark, Camera, Check, Clapperboard, Eye, Heart, Pencil, Star, Trash2, X } from "lucide-react";
import { CinemaArt } from "../components/CinemaArt";
import { Avatar } from "../components/Profile";
import { Badge, Button, Card, Empty, ErrorNote, Input, Tabs, Textarea, cx } from "../components/ui";
import { readRecent } from "../recent";
import {
  AVATAR_COLORS, BADGES, earned, editProfile, resizePhoto, toggleFavourite, toggleWatchlist, topGenres, useProfile, type Film,
} from "../profile";

type Shelf = "watchlist" | "favourites" | "recent";

function FilmGrid({ films, onRemove, empty }: { films: Film[]; onRemove?: (f: Film) => void; empty: React.ReactNode }) {
  const nav = useNavigate();
  if (!films.length) return <>{empty}</>;
  return (
    <div className="grid grid-cols-3 gap-4 sm:grid-cols-4">
      {films.map((m) => (
        <div key={m.id} className="group relative">
          <button onClick={() => nav(`/app/movies?id=${encodeURIComponent(m.id)}`)} className="block w-full text-left">
            <div className="overflow-hidden rounded-lg border border-line transition group-hover:-translate-y-1 group-hover:border-accent">
              {m.poster ? <img src={m.poster} alt="" loading="lazy" className="aspect-[2/3] w-full object-cover" />
                : <div className="grid aspect-[2/3] w-full place-items-center bg-raise-2 text-subtle"><Clapperboard className="h-5 w-5" /></div>}
            </div>
            <div className="mt-2 truncate text-[12.5px] font-medium text-ink">{m.title}</div>
            <div className="text-[11.5px] text-subtle">{m.verdict ?? m.year}</div>
          </button>
          {onRemove && (
            <button onClick={() => onRemove(m)} title="Remove" aria-label={`Remove ${m.title}`}
              className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/75 text-white opacity-0 backdrop-blur transition hover:bg-neg group-hover:opacity-100 focus-visible:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function EditPanel({ onDone }: { onDone: () => void }) {
  const p = useProfile();
  const [name, setName] = useState(p.name);
  const [handle, setHandle] = useState(p.handle);
  const [bio, setBio] = useState(p.bio);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const pick = async (f?: File) => {
    if (!f) return;
    setError(null);
    try { editProfile({ photo: await resizePhoto(f) }); } catch (e) { setError((e as Error).message); }
  };
  const save = () => {
    editProfile({ name: name.trim() || "Movie Buff", handle: handle.replace(/[^a-zA-Z0-9_.]/g, "").slice(0, 24) || "moviebuff", bio: bio.trim().slice(0, 160) });
    onDone();
  };

  return (
    <div className="fade-up grid gap-6 border-t border-line px-7 py-7 sm:px-9 md:grid-cols-[220px_1fr]">
      <div>
        <div className="mb-3 text-[12.5px] font-medium text-muted">Picture</div>
        <div className="flex items-center gap-4">
          <Avatar size={64} />
          <div className="flex flex-col gap-2">
            <Button size="sm" variant="secondary" onClick={() => file.current?.click()}><Camera className="h-3.5 w-3.5" />Upload</Button>
            {p.photo && <button onClick={() => editProfile({ photo: null })} className="text-left text-[12px] text-subtle hover:text-ink">Remove photo</button>}
          </div>
          <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </div>
        {!p.photo && (
          <>
            <div className="mb-2.5 mt-5 text-[12.5px] font-medium text-muted">Colour</div>
            <div className="flex flex-wrap gap-2">
              {AVATAR_COLORS.map((c) => (
                <button key={c} onClick={() => editProfile({ color: c })} aria-label={`Colour ${c}`}
                  className={cx("grid h-8 w-8 place-items-center rounded-full ring-offset-2 ring-offset-[var(--surface)] transition", p.color === c && "ring-2 ring-[var(--ink)]")}
                  style={{ background: `linear-gradient(135deg, ${c}, ${c}b3)` }}>
                  {p.color === c && <Check className="h-4 w-4 text-[#0a0a0a]" />}
                </button>
              ))}
            </div>
          </>
        )}
        {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="mb-1.5 block text-[12.5px] font-medium text-muted">Display name</span>
            <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block"><span className="mb-1.5 block text-[12.5px] font-medium text-muted">Username</span>
            <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-subtle">@</span>
              <Input value={handle} maxLength={24} onChange={(e) => setHandle(e.target.value)} className="pl-7" /></div></label>
        </div>
        <label className="block"><span className="mb-1.5 block text-[12.5px] font-medium text-muted">About you <span className="text-subtle">· {160 - bio.length} left</span></span>
          <Textarea value={bio} maxLength={160} rows={2} placeholder="e.g. Sci-fi nerd. Will watch anything with a twist ending." onChange={(e) => setBio(e.target.value)} /></label>
        <div className="flex gap-2">
          <Button type="submit"><Check className="h-4 w-4" />Save</Button>
          <Button variant="ghost" onClick={onDone}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}

export default function Profile() {
  const nav = useNavigate();
  const p = useProfile();
  const [editing, setEditing] = useState(false);
  const recent = readRecent();
  const [shelf, setShelf] = useState<Shelf>(p.watchlist.length ? "watchlist" : p.favourites.length ? "favourites" : "recent");
  const genres = topGenres(p, 6);
  const maxGenre = genres.length ? p.genres[genres[0]] : 1;
  const won = BADGES.filter((b) => earned(b, p)).length;
  const joined = new Date(p.joined).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  const stats = [
    { label: "Films opened", value: p.viewed.length, icon: Eye },
    { label: "Watchlist", value: p.watchlist.length, icon: Bookmark },
    { label: "Favourites", value: p.favourites.length, icon: Heart },
    { label: "Favourite genre", value: genres[0] ?? "—", icon: Star },
  ];
  const findCta = <Button className="mt-4" onClick={() => nav("/app/movies")}>Find a movie</Button>;

  return (
    <div className="relative">
      {/* cinema backdrop: same language as the sidebar */}
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden lg:left-[264px]" aria-hidden="true">
        <div className="cinema-pattern absolute inset-0 !opacity-[0.06]" />
        <div className="absolute -left-24 top-10 h-96 w-96 rounded-full bg-[radial-gradient(circle,var(--glow)_0%,transparent_70%)]" />
        <div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-[radial-gradient(circle,var(--glow)_0%,transparent_70%)]" />
        <CinemaArt className="absolute bottom-6 right-8 hidden w-[340px] text-accent-text opacity-25 xl:block" />
      </div>

      <div className="relative z-10 space-y-8">
        {/* header */}
        <div className="overflow-hidden rounded-3xl border border-line bg-card/90 backdrop-blur">
          <div className="filmstrip-h h-24 bg-gradient-to-r from-[#1a1508] via-[#2b230a] to-[#1a1508]" />
          <div className="flex flex-col items-start gap-x-6 gap-y-4 px-6 pb-7 sm:flex-row sm:flex-wrap sm:items-end sm:px-9">
            <button onClick={() => setEditing(true)} title="Change picture" className="group relative z-10 -mt-12 rounded-full">
              <Avatar size={104} className="ring-4" />
              <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition group-hover:opacity-100"><Camera className="h-6 w-6" /></span>
            </button>
            <div className="w-full min-w-0 flex-1 pb-1 sm:w-auto">
              <h1 className="truncate font-display text-[30px] font-semibold tracking-[-0.03em] text-ink">{p.name}</h1>
              <div className="mt-1 text-[14px] text-muted">@{p.handle} · Member since {joined}</div>
              {p.bio && <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-ink-2">{p.bio}</p>}
            </div>
            {!editing && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" />Edit profile</Button>}
          </div>
          {editing && <EditPanel onDone={() => setEditing(false)} />}
        </div>

        {/* stats */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <Card key={s.label} className="bg-card/90 backdrop-blur">
              <div className="flex items-center gap-3 text-[12.5px] font-medium text-muted">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-soft text-accent-text"><s.icon className="h-4 w-4" /></span>{s.label}
              </div>
              <div className="mt-4 truncate font-display text-[26px] font-semibold tracking-[-0.03em] text-ink">{s.value}</div>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
          {/* shelves */}
          <Card className="bg-card/90 backdrop-blur">
            <Tabs value={shelf} onChange={setShelf} className="mb-6" tabs={[
              { value: "watchlist", label: "Watchlist", count: p.watchlist.length },
              { value: "favourites", label: "Favourites", count: p.favourites.length },
              { value: "recent", label: "Recently viewed", count: recent.length },
            ]} />
            {shelf === "watchlist" && <FilmGrid films={p.watchlist} onRemove={toggleWatchlist} empty={
              <Empty icon={<Bookmark className="h-5 w-5" />} title="Your watchlist is empty" text="Tap “Watchlist” on any movie report to save it for later.">{findCta}</Empty>} />}
            {shelf === "favourites" && <FilmGrid films={p.favourites} onRemove={toggleFavourite} empty={
              <Empty icon={<Heart className="h-5 w-5" />} title="No favourites yet" text="Tap the heart on a movie report to add it here.">{findCta}</Empty>} />}
            {shelf === "recent" && <FilmGrid films={recent} empty={
              <Empty icon={<Clapperboard className="h-5 w-5" />} title="Nothing here yet" text="Movies you open will show up on your profile.">{findCta}</Empty>} />}
          </Card>

          <div className="space-y-6">
            <Card className="bg-card/90 backdrop-blur">
              <h2 className="mb-1 text-[15px] font-semibold text-ink">Favourite genres</h2>
              <p className="mb-4 text-[12.5px] text-subtle">From the films you open</p>
              {genres.length === 0 ? <p className="text-[13px] text-muted">Open a few movies and your taste shows up here.</p> : (
                <div className="space-y-3">
                  {genres.map((g) => (
                    <div key={g}>
                      <div className="mb-1 flex justify-between text-[13px]"><span className="text-ink-2">{g}</span><span className="tabular-nums text-subtle">{p.genres[g]}</span></div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-raise-2"><div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${(p.genres[g] / maxGenre) * 100}%` }} /></div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card className="bg-card/90 backdrop-blur">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-ink">Badges</h2>
                <Badge tone="accent">{won} of {BADGES.length}</Badge>
              </div>
              <div className="space-y-3.5">
                {BADGES.map((b) => {
                  const [v, n] = b.progress(p); const ok = v >= n;
                  return (
                    <div key={b.id} className="flex items-center gap-3">
                      <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full transition", ok ? "bg-accent text-accent-ink shadow-[0_0_16px_-2px_var(--accent)]" : "bg-raise-2 text-subtle")}><b.icon className="h-5 w-5" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cx("text-[13.5px] font-semibold", ok ? "text-ink" : "text-muted")}>{b.title}</span>
                          <span className="text-[11.5px] tabular-nums text-subtle">{ok ? "Earned" : `${Math.min(v, n)}/${n}`}</span>
                        </div>
                        <div className="text-[12px] text-subtle">{b.text}</div>
                        {!ok && n > 1 && <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raise-2"><div className="h-full rounded-full bg-accent/70" style={{ width: `${(v / n) * 100}%` }} /></div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>

        <p className="flex items-center justify-center gap-2 pb-2 text-center text-[12px] text-subtle">
          Your profile lives in this browser only.
          <button onClick={() => { if (confirm("Clear your profile, watchlist, favourites and badges?")) { localStorage.removeItem("rl-profile"); localStorage.removeItem("rl-recent"); location.reload(); } }}
            className="inline-flex items-center gap-1 underline-offset-2 hover:text-neg-text hover:underline"><Trash2 className="h-3 w-3" />Reset</button>
        </p>
      </div>
    </div>
  );
}
