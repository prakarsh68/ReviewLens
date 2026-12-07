import { get } from "./api";

/** Ready-made comparisons for the home and compare pages. */
export const MATCHUPS: [string, string][] = [
  ["Barbie", "Oppenheimer"],
  ["Dune", "Dune: Part Two"],
  ["The Dark Knight", "Joker"],
  ["Inception", "Interstellar"],
];
export const SAMPLE_MATCHUP: [string, string] = ["Northern Lights", "Northern Lights II"];

/** Turn a title into a movie id via the search endpoint (best match). */
async function resolve(title: string): Promise<string | null> {
  const d = await get(`/live/search?q=${encodeURIComponent(title)}`);
  const exact = d.results.find((m: { title: string }) => m.title.toLowerCase().replace(/\s*\(sample\)$/, "") === title.toLowerCase());
  return (exact ?? d.results[0])?.id ?? null;
}

export async function matchupUrl([a, b]: [string, string]): Promise<string> {
  const [ia, ib] = await Promise.all([resolve(a), resolve(b)]);
  const q = new URLSearchParams();
  if (ia) q.set("a", ia);
  if (ib && ib !== ia) q.set("b", ib);
  return `/app/compare?${q}`;
}
