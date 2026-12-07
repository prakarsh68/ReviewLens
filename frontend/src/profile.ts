// The user's profile, kept in this browser (localStorage). No account or server needed.
import { useSyncExternalStore } from "react";
import { Award, Bookmark, Compass, Heart, Layers, Popcorn, Ticket, type LucideIcon } from "lucide-react";

export type Film = { id: string; title: string; year: string; poster: string | null; verdict?: string; genres?: string[] };

export type Profile = {
  name: string;
  handle: string;
  bio: string;
  color: string; // avatar gradient start
  photo: string | null; // small data URL
  joined: string; // ISO date
  watchlist: Film[];
  favourites: Film[];
  viewed: string[]; // every film id ever opened
  genres: Record<string, number>; // genre -> films opened
  comparisons: number;
  moods: string[];
};

export const AVATAR_COLORS = ["#fcd535", "#fb923c", "#f472b6", "#a78bfa", "#60a5fa", "#34d399"];

const KEY = "rl-profile";
const fresh = (): Profile => ({
  name: "Movie Buff", handle: "moviebuff", bio: "", color: AVATAR_COLORS[0], photo: null,
  joined: new Date().toISOString(), watchlist: [], favourites: [], viewed: [], genres: {}, comparisons: 0, moods: [],
});

let state: Profile = load();
const listeners = new Set<() => void>();

function load(): Profile {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved) return { ...fresh(), ...saved };
  } catch { /* corrupted: start again */ }
  const p = fresh();
  localStorage.setItem(KEY, JSON.stringify(p));
  return p;
}

function save(next: Profile) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full (large photo) */ }
  listeners.forEach((l) => l());
}

const update = (fn: (p: Profile) => Partial<Profile>) => save({ ...state, ...fn(state) });

window.addEventListener("storage", (e) => { if (e.key === KEY) { state = load(); listeners.forEach((l) => l()); } });

export function useProfile(): Profile {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}

export const getProfile = () => state;

/* ------------------------------------------------------------------ actions */
export const editProfile = (patch: Partial<Pick<Profile, "name" | "handle" | "bio" | "color" | "photo">>) => update(() => patch);

const slim = (f: Film): Film => ({ id: f.id, title: f.title, year: f.year, poster: f.poster, verdict: f.verdict, genres: f.genres });
const toggle = (list: Film[], f: Film) => (list.some((x) => x.id === f.id) ? list.filter((x) => x.id !== f.id) : [slim(f), ...list]);

export const toggleWatchlist = (f: Film) => update((p) => ({ watchlist: toggle(p.watchlist, f) }));
export const toggleFavourite = (f: Film) => update((p) => ({ favourites: toggle(p.favourites, f) }));

/** Called when a movie report opens: counts the film once and its genres once. */
export function recordView(f: Film) {
  if (state.viewed.includes(f.id)) {
    // keep saved copies fresh (the verdict may have arrived after the first save)
    const refresh = (l: Film[]) => l.map((x) => (x.id === f.id ? slim(f) : x));
    if (state.watchlist.some((x) => x.id === f.id) || state.favourites.some((x) => x.id === f.id))
      update((p) => ({ watchlist: refresh(p.watchlist), favourites: refresh(p.favourites) }));
    return;
  }
  update((p) => {
    const genres = { ...p.genres };
    (f.genres ?? []).forEach((g) => { genres[g] = (genres[g] ?? 0) + 1; });
    return { viewed: [...p.viewed, f.id].slice(-500), genres };
  });
}

export const recordComparison = () => update((p) => ({ comparisons: p.comparisons + 1 }));
export const recordMood = (mood: string) => { if (!state.moods.includes(mood)) update((p) => ({ moods: [...p.moods, mood] })); };

/* ------------------------------------------------------------------ derived */
export const topGenres = (p: Profile, k = 5) => Object.entries(p.genres).sort((a, b) => b[1] - a[1]).slice(0, k).map(([g]) => g);

export const initials = (name: string) => name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

export type BadgeDef = { id: string; icon: LucideIcon; title: string; text: string; progress: (p: Profile) => [number, number] };

export const BADGES: BadgeDef[] = [
  { id: "popcorn", icon: Popcorn, title: "Popcorn critic", text: "Open your first movie report", progress: (p) => [p.viewed.length, 1] },
  { id: "double", icon: Ticket, title: "Double feature", text: "Compare two movies", progress: (p) => [p.comparisons, 1] },
  { id: "watch", icon: Bookmark, title: "Watchlister", text: "Save 5 films to your watchlist", progress: (p) => [p.watchlist.length, 5] },
  { id: "fan", icon: Heart, title: "Superfan", text: "Favourite 3 films", progress: (p) => [p.favourites.length, 3] },
  { id: "genres", icon: Layers, title: "Genre hopper", text: "Open films from 6 different genres", progress: (p) => [Object.keys(p.genres).length, 6] },
  { id: "moods", icon: Compass, title: "Mood explorer", text: "Browse 3 different moods", progress: (p) => [p.moods.length, 3] },
  { id: "festival", icon: Award, title: "Festival regular", text: "Open 10 different films", progress: (p) => [p.viewed.length, 10] },
];

export const earned = (b: BadgeDef, p: Profile) => { const [v, n] = b.progress(p); return v >= n; };

/** Shrink an uploaded picture to a small square so it fits comfortably in localStorage. */
export function resizePhoto(file: File, size = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => reject(new Error("That file is not an image we can read."));
    img.src = URL.createObjectURL(file);
  });
}
