import { useCallback, useEffect, useRef, useState } from "react";
import type { Json } from "./api";

const cache = new Map<string, Json>();

/** Fetch-on-mount with a tiny in-memory cache so page switches feel instant. */
export function useApi(key: string | null, fn: () => Promise<Json>) {
  const [data, setData] = useState<Json>(key ? cache.get(key) : undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!data && !!key);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const load = useCallback(() => {
    if (!key) return;
    setLoading(true);
    fnRef.current()
      .then((d) => { cache.set(key, d); setData(d); setError(null); })
      .catch((e) => setError(String(e.message ?? e)))
      .finally(() => setLoading(false));
  }, [key]);

  useEffect(() => { if (key && !cache.has(key)) load(); }, [key, load]);
  return { data, error, loading, reload: load };
}

/** Imperative action with loading / error state. */
export function useAction<A extends unknown[]>(fn: (...args: A) => Promise<Json>) {
  const [data, setData] = useState<Json>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const run = useCallback(async (...args: A) => {
    setLoading(true);
    setError(null);
    try {
      const d = await fn(...args);
      setData(d);
      return d;
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setLoading(false);
    }
  }, [fn]);
  return { data, error, loading, run, setData };
}
