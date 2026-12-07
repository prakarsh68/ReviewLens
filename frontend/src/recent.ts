// Recently viewed movies, kept in localStorage.
export type Recent = { id: string; title: string; year: string; poster: string | null; verdict?: string; genres?: string[] };

const KEY = "rl-recent";

export function readRecent(): Recent[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}

export function pushRecent(r: Recent) {
  const list = [r, ...readRecent().filter((x) => x.id !== r.id)].slice(0, 12);
  localStorage.setItem(KEY, JSON.stringify(list));
}

export const clearRecent = () => localStorage.removeItem(KEY);
