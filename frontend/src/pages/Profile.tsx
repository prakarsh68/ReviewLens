import { useNavigate } from "react-router-dom";
import { Award, Clapperboard, Film, Heart, Popcorn, Star, Ticket } from "lucide-react";
import { CinemaArt } from "../components/CinemaArt";
import { Avatar, PROFILE } from "../components/Profile";
import { Badge, Button, Card, Empty } from "../components/ui";
import { readRecent } from "../recent";

const GENRES = ["Science Fiction", "Drama", "Thriller", "Animation", "Mystery"];
const BADGES = [
  { icon: Popcorn, title: "Popcorn critic", text: "Opened your first movie report" },
  { icon: Ticket, title: "Double feature", text: "Compared two movies" },
  { icon: Award, title: "Festival regular", text: "Viewed ten different films" },
];

export default function Profile() {
  const nav = useNavigate();
  const recent = readRecent();
  const verdicts = recent.reduce<Record<string, number>>((acc, r) => { if (r.verdict) acc[r.verdict] = (acc[r.verdict] ?? 0) + 1; return acc; }, {});
  const stats = [
    { label: "Movies viewed", value: recent.length, icon: Film },
    { label: "Loved or liked", value: (verdicts.Loved ?? 0) + (verdicts.Liked ?? 0), icon: Heart },
    { label: "Favourite genre", value: GENRES[0], icon: Star },
  ];

  return (
    <div className="relative">
      {/* cinema backdrop: same language as the sidebar */}
      <div className="pointer-events-none fixed inset-0 -z-0 lg:left-[264px]" aria-hidden="true">
        <div className="cinema-pattern absolute inset-0 !opacity-[0.06]" />
        <div className="absolute -left-24 top-10 h-96 w-96 rounded-full bg-[radial-gradient(circle,var(--glow)_0%,transparent_70%)]" />
        <div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-[radial-gradient(circle,var(--glow)_0%,transparent_70%)]" />
        <CinemaArt className="absolute bottom-6 right-8 hidden w-[340px] text-accent-text opacity-25 xl:block" />
        <CinemaArt className="absolute -left-10 top-24 hidden w-[220px] -scale-x-100 rotate-6 text-accent-text opacity-10 xl:block" />
      </div>

      <div className="relative z-10 space-y-8">
        {/* header */}
        <div className="overflow-hidden rounded-3xl border border-line bg-card/90 backdrop-blur">
          <div className="filmstrip-h h-24 bg-gradient-to-r from-[#1a1508] via-[#2b230a] to-[#1a1508]" />
          <div className="flex flex-wrap items-end gap-6 px-7 pb-7 sm:px-9">
            <Avatar size={104} className="relative z-10 -mt-12 ring-4" />
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-[30px] font-semibold tracking-[-0.03em] text-ink">{PROFILE.name}</h1>
                <Badge tone="accent">Demo profile</Badge>
              </div>
              <div className="mt-1 text-[14px] text-muted">{PROFILE.handle} · Member since {PROFILE.joined}</div>
            </div>
            <Button variant="secondary" disabled>Edit profile · soon</Button>
          </div>
        </div>

        {/* stats */}
        <div className="grid gap-4 sm:grid-cols-3">
          {stats.map((s) => (
            <Card key={s.label} className="bg-card/90 backdrop-blur">
              <div className="flex items-center gap-3 text-[12.5px] font-medium text-muted">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-soft text-accent-text"><s.icon className="h-4 w-4" /></span>{s.label}
              </div>
              <div className="mt-4 font-display text-[28px] font-semibold tracking-[-0.03em] text-ink">{s.value}</div>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          {/* recently viewed */}
          <Card className="bg-card/90 backdrop-blur">
            <h2 className="mb-5 text-[15px] font-semibold text-ink">Your recent movies</h2>
            {recent.length === 0 ? (
              <Empty icon={<Clapperboard className="h-5 w-5" />} title="Nothing here yet" text="Movies you open will show up on your profile.">
                <Button className="mt-4" onClick={() => nav("/app/movies")}>Find a movie</Button>
              </Empty>
            ) : (
              <div className="grid grid-cols-3 gap-4 sm:grid-cols-4">
                {recent.slice(0, 8).map((m) => (
                  <button key={m.id} onClick={() => nav(`/app/movies?id=${encodeURIComponent(m.id)}`)} className="group text-left">
                    <div className="overflow-hidden rounded-lg border border-line transition group-hover:-translate-y-1 group-hover:border-accent">
                      {m.poster ? <img src={m.poster} alt="" className="aspect-[2/3] w-full object-cover" />
                        : <div className="grid aspect-[2/3] w-full place-items-center bg-raise-2 text-subtle"><Clapperboard className="h-5 w-5" /></div>}
                    </div>
                    <div className="mt-2 truncate text-[12.5px] font-medium text-ink">{m.title}</div>
                    <div className="text-[11.5px] text-subtle">{m.verdict ?? m.year}</div>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <div className="space-y-6">
            <Card className="bg-card/90 backdrop-blur">
              <h2 className="mb-4 text-[15px] font-semibold text-ink">Favourite genres</h2>
              <div className="flex flex-wrap gap-2">{GENRES.map((g) => <Badge key={g} tone="outline" className="px-3 py-1 text-[12.5px]">{g}</Badge>)}</div>
            </Card>
            <Card className="bg-card/90 backdrop-blur">
              <h2 className="mb-4 text-[15px] font-semibold text-ink">Badges</h2>
              <div className="space-y-3">
                {BADGES.map((b, i) => (
                  <div key={b.title} className={[recent.length > 0, false, recent.length >= 10][i] ? "flex items-center gap-3" : "flex items-center gap-3 opacity-40"}>
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-accent text-accent-ink"><b.icon className="h-5 w-5" /></span>
                    <div><div className="text-[13.5px] font-semibold text-ink">{b.title}</div><div className="text-[12px] text-subtle">{b.text}</div></div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
