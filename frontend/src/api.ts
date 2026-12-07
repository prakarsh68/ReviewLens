// Thin client for the FastAPI backend.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json = any;

async function handle(res: Response) {
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.detail) msg = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch { /* not json */ }
    throw new Error(msg);
  }
  return res.json();
}

export const get = (path: string): Promise<Json> => fetch(`/api${path}`).then(handle);
export const post = (path: string, body: unknown): Promise<Json> =>
  fetch(`/api${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(handle);
export const upload = (path: string, file: File): Promise<Json> => {
  const fd = new FormData();
  fd.append("file", file);
  return fetch(`/api${path}`, { method: "POST", body: fd }).then(handle);
};

export const pct = (v: number | null | undefined, d = 1) =>
  v == null || Number.isNaN(v) ? "—" : `${(v * 100).toFixed(d)}%`;
export const num = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("en-US"));

/** Theme-aware colours as CSS variables (work in inline styles and SVG fills). */
export const POS = "var(--pos)";
export const NEG = "var(--neg)";
export const MODEL_COLORS: Record<string, string> = Object.fromEntries(
  ["logreg", "naive_bayes", "vader", "lstm", "cnn_lstm"].map((m) => [m, `var(--m-${m})`]),
);
