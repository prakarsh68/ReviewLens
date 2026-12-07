"""FastAPI backend: every NLP feature exposed as a JSON endpoint, plus the built dashboard."""

from __future__ import annotations

import json
import re
import threading
import time
from collections import Counter
from functools import cache, lru_cache

import joblib
import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__, classify, collect, config, live, preprocess
from .clean import clean_report, clean_text

M = config.MODELS_DIR
app = FastAPI(title="ReviewLens API", version=__version__)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

MODEL_INFO = {
    "logreg": {"name": "Logistic regression", "family": "Statistical", "features": "TF-IDF uni+bigrams"},
    "naive_bayes": {"name": "Naive Bayes", "family": "Statistical", "features": "Bag of words uni+bigrams"},
    "vader": {"name": "VADER", "family": "Rule-based", "features": "Sentiment lexicon + rules"},
    "lstm": {"name": "LSTM", "family": "Deep learning", "features": "Embedding → LSTM"},
    "cnn_lstm": {"name": "CNN + LSTM", "family": "Deep learning", "features": "Embedding → Conv1D → LSTM"},
}


# ------------------------------------------------------------------ resources
def _json(name: str):
    p = M / name
    return json.loads(p.read_text()) if p.exists() else None


@cache
def model(name: str):
    p = M / f"{name}.joblib"
    if not p.exists():
        raise HTTPException(503, f"Model '{name}' is not trained yet. Run: python -m reviewlens train")
    return joblib.load(p)


@lru_cache(maxsize=1)
def vader():
    return classify.Vader()


@cache
def search_index():
    """The similar-review index, stored as float32: half the memory, the same ranking."""
    idx = model("search")
    idx.matrix = idx.matrix.astype(np.float32)
    return idx


def corpus_rows(ids: list[int]):
    """Look reviews up in SQLite when needed instead of keeping all 50,000 in memory."""
    if not ids:
        return {}
    marks = ",".join("?" * len(ids))
    df = collect.read_corpus("id, clean, tokens, label", f"WHERE id IN ({marks})", [int(i) for i in ids])
    return {int(r.id): r for r in df.itertuples(index=False)}


_deep: dict = {}
_deep_lock = threading.Lock()


def _load_deep() -> None:
    with _deep_lock:
        if _deep:
            return
        try:
            from . import deep

            for name in ("lstm", "cnn_lstm"):
                p = M / f"{name}.keras"
                if p.exists():
                    _deep[name] = deep.load(p)
            if _deep:
                _deep["_vocab"] = joblib.load(M / "vocab.joblib")
        except Exception as exc:  # TensorFlow missing or model incompatible
            _deep["_error"] = str(exc)


def _preload() -> None:
    """Load every model in the background so the first visitor does not wait for it (slow on small hosts)."""
    try:
        for name in ("logreg", "naive_bayes", "lda"):
            if (M / f"{name}.joblib").exists():
                model(name)
        vader()
        preprocess.preprocess("warming up the lemmatizer")
        if (M / "search.joblib").exists():
            search_index()
    except Exception:  # noqa: BLE001 - a failure here only means the first request loads it instead
        pass


@app.on_event("startup")
def warm_up() -> None:
    preprocess.ensure_nltk()
    threading.Thread(target=_preload, daemon=True).start()
    if config.DEEP_MODELS:  # off on small hosts: TensorFlow alone needs ~350 MB of RAM
        threading.Thread(target=_load_deep, daemon=True).start()


def available_models() -> list[str]:
    names = [n for n in ("logreg", "naive_bayes") if (M / f"{n}.joblib").exists()] + ["vader"]
    names += [n for n in ("lstm", "cnn_lstm") if n in _deep]
    return names


# ---------------------------------------------------------------- schemas
class TextIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=20_000)


class SentimentIn(TextIn):
    model: str = "logreg"


class ScrapeIn(BaseModel):
    url: str
    selector: str | None = None


# ------------------------------------------------------------------ helpers
def predict_all(clean: str, tokens: list[str]) -> list[dict]:
    joined = " ".join(tokens)
    out = []
    for name in available_models():
        t0 = time.perf_counter()
        if name in ("logreg", "naive_bayes"):
            p = float(model(name).predict_proba([joined])[0, 1])
        elif name == "vader":
            p = float(vader().predict_proba([clean])[0, 1])
        else:
            vocab = _deep["_vocab"]
            x = preprocess.pad([vocab.encode(tokens)], config.MAX_LEN)
            p = float(_deep[name](x, training=False).numpy().ravel()[0])
        out.append({
            "model": name, **MODEL_INFO[name],
            "label": "positive" if p >= 0.5 else "negative",
            "positive": p, "confidence": p if p >= 0.5 else 1 - p,
            "ms": (time.perf_counter() - t0) * 1000,
        })
    return out


_SURFACE_RE = re.compile(r"[A-Za-z][A-Za-z'-]*")


def highlights(clean: str, contrib: list[dict]) -> list[dict]:
    """Map term contributions (lemmas) back onto the surface words of the review."""
    weights = {c["term"]: c["weight"] for c in contrib if " " not in c["term"]}
    spans = []
    for m in _SURFACE_RE.finditer(clean):
        w = m.group(0).lower()
        lem = preprocess.lemma(w)
        if lem in weights:
            spans.append({"start": m.start(), "end": m.end(), "weight": weights[lem]})
    return spans


def vader_contrib(clean: str) -> list[dict]:
    lex = vader().sia.lexicon
    seen, out = set(), []
    for m in _SURFACE_RE.finditer(clean):
        w = m.group(0).lower()
        if w in lex and w not in seen:
            seen.add(w)
            out.append({"term": w, "weight": float(lex[w]) / 4})
    return sorted(out, key=lambda c: -abs(c["weight"]))[:12]


def topic_mix(token_str: str, method: str = "lda") -> list[dict]:
    meta = _json("topics.json")
    if not meta or not (M / f"{method}.joblib").exists():
        return []
    z = model(method).transform([token_str])[0]
    if method == "lsa":
        z = np.clip(z, 0, None)
    total = z.sum() or 1
    labels = topic_labels(method)
    mix = [{"id": i, "label": labels[i], "weight": float(v / total)} for i, v in enumerate(z)]
    return sorted(mix, key=lambda t: -t["weight"])


def topic_labels(method: str) -> list[str]:
    meta = _json("topics.json")
    custom = _json("topic_labels.json") or {}
    topics = meta["methods"][method]["topics"]
    names = custom.get(method, {})
    return [names.get(str(t["id"]), t["label"]) for t in topics]


def search(query: str, k: int, sentiment: int | None = None) -> list[dict]:
    idx = search_index()
    hits = idx.query(query, k=k * 4 if sentiment is not None else k)
    rows = corpus_rows([d for d, _ in hits])
    out = []
    for doc_id, score in hits:
        row = rows.get(int(doc_id))
        if row is None:
            continue
        if sentiment is not None and int(row.label) != sentiment:
            continue
        out.append({
            "id": int(doc_id), "score": score, "text": row.clean, "label": int(row.label),
            "matched": idx.matched_terms(query, row.tokens),
        })
        if len(out) >= k:
            break
    return out


# ----------------------------------------------------------------- endpoints
@app.get("/api/health")
def health():
    return {"status": "ok", "version": __version__, "trained": (M / "manifest.json").exists(),
            "models": available_models(), "deep_error": _deep.get("_error")}


@app.post("/api/sentiment")
def api_sentiment(body: SentimentIn):
    clean = clean_text(body.text)
    tokens = preprocess.preprocess(clean)
    preds = predict_all(clean, tokens)
    chosen = body.model if body.model in {p["model"] for p in preds} else "logreg"
    if chosen == "naive_bayes":
        contrib = classify.explain_nb(model("naive_bayes"), tokens)
    elif chosen == "vader":
        contrib = vader_contrib(clean)
    else:
        contrib = classify.explain_linear(model("logreg"), tokens)
    return {
        "clean": clean, "tokens": tokens, "model": chosen,
        "prediction": next(p for p in preds if p["model"] == chosen),
        "predictions": preds, "contributions": contrib,
        "explained_by": chosen if chosen in ("logreg", "naive_bayes", "vader") else "logreg",
        "highlights": highlights(clean, contrib if chosen != "vader" else contrib),
    }


@app.post("/api/analyze")
def api_analyze(body: TextIn):
    """Everything about one review: cleaning, pipeline trace, all models, topics, neighbours."""
    clean = clean_text(body.text)
    tokens = preprocess.preprocess(clean)
    contrib = classify.explain_linear(model("logreg"), tokens, top=16)
    vocab = joblib.load(M / "vocab.joblib") if (M / "vocab.joblib").exists() else None
    return {
        "cleaning": clean_report(body.text),
        "pipeline": preprocess.pipeline_report(clean, vocab),
        "predictions": predict_all(clean, tokens),
        "contributions": contrib,
        "highlights": highlights(clean, contrib),
        "topics": topic_mix(" ".join(tokens), "lda")[:5],
        "similar": search(clean, 3),
    }


def analyze_batch(texts: list[str], source: str) -> dict:
    texts = [t for t in texts if isinstance(t, str) and t.strip()][:5000]
    if not texts:
        raise HTTPException(400, "No review text found")
    cleans = [clean_text(t) for t in texts]
    toks = preprocess.preprocess_corpus(cleans, workers=1 if len(cleans) < 2000 else None)
    probs = model("logreg").predict_proba(toks)[:, 1]
    rows = []
    topic_meta = _json("topics.json")
    dom = None
    if topic_meta:
        z = model("lda").transform(toks)
        dom = z.argmax(axis=1)
        labels = topic_labels("lda")
    counts_all, counts_pos, counts_neg = Counter(), Counter(), Counter()
    for i, (c, t, p) in enumerate(zip(cleans, toks, probs, strict=False)):
        words = t.split()
        counts_all.update(words)
        (counts_pos if p >= 0.5 else counts_neg).update(words)
        if i < 300:
            rows.append({"i": i, "text": c, "positive": float(p),
                         "topic": labels[dom[i]] if dom is not None else None})
    topic_summary = []
    if dom is not None:
        for tid, lab in enumerate(labels):
            mask = dom == tid
            if mask.any():
                topic_summary.append({"label": lab, "count": int(mask.sum()),
                                      "positive_share": float((probs[mask] >= 0.5).mean())})
        topic_summary.sort(key=lambda r: -r["count"])
    hist = np.histogram(probs, bins=10, range=(0, 1))[0].tolist()
    return {
        "source": source, "n": len(texts), "positive_share": float((probs >= 0.5).mean()),
        "avg_confidence": float(np.mean(np.maximum(probs, 1 - probs))),
        "histogram": hist, "keywords": [{"term": w, "count": c} for w, c in counts_all.most_common(60)],
        "positive_keywords": [{"term": w, "count": c} for w, c in counts_pos.most_common(15)],
        "negative_keywords": [{"term": w, "count": c} for w, c in counts_neg.most_common(15)],
        "topics": topic_summary, "rows": rows,
    }


@app.post("/api/batch/upload")
async def api_upload(file: UploadFile = File(...)):
    raw = await file.read()
    if len(raw) > 25 * 1024 * 1024:
        raise HTTPException(413, "File too large (25 MB max)")
    try:
        df = collect.load_csv(raw, source=file.filename or "upload")
    except Exception as exc:
        raise HTTPException(400, f"Could not read CSV: {exc}") from exc
    res = analyze_batch(df["text"].tolist(), file.filename or "upload")
    if df["label"].notna().any():
        lab = df["label"].head(len(res["rows"]))
        res["has_labels"] = True
        res["agreement"] = None
        known = [(r["positive"] >= 0.5, lab.iloc[r["i"]]) for r in res["rows"] if lab.iloc[r["i"]] in (0, 1)]
        if known:
            res["agreement"] = float(np.mean([int(a) == int(b) for a, b in known]))
    return res


@app.post("/api/batch/scrape")
def api_scrape(body: ScrapeIn):
    try:
        scraped = collect.scrape(body.url, body.selector)
    except PermissionError as exc:
        raise HTTPException(403, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(502, f"Could not fetch page: {exc}") from exc
    if not scraped["texts"]:
        raise HTTPException(422, "No review-like text found on that page. Try a CSS selector.")
    return analyze_batch(scraped["texts"], body.url)


@app.post("/api/batch/text")
def api_batch_text(body: TextIn):
    texts = [t.strip() for t in body.text.split("\n") if len(t.strip()) > 3]
    return analyze_batch(texts, "pasted")


@app.get("/api/samples")
def api_samples(n: int = 6, label: int | None = None):
    where = "WHERE split = 'test' AND length(clean) BETWEEN 200 AND 700"
    params: list = []
    if label is not None:
        where += " AND label = ?"
        params.append(int(label))
    df = collect.read_corpus("id, clean, label", f"{where} ORDER BY RANDOM() LIMIT ?", [*params, max(1, min(n, 50))])
    return [{"id": int(r.id), "text": r.clean, "label": int(r.label)} for r in df.itertuples(index=False)]


# ------------------------------------------------------------------- live data
def _predict(tokens: list[str]) -> list[float]:
    return model("logreg").predict_proba(tokens)[:, 1].tolist() if tokens else []


def _topics(tokens: list[str]) -> list[str | None]:
    if not tokens or not (M / "lda.joblib").exists():
        return [None] * len(tokens)
    labels = topic_labels("lda")
    return [labels[i] for i in model("lda").transform(tokens).argmax(axis=1)]


@app.get("/api/live/status")
def api_live_status():
    return live.status()


@app.get("/api/live/search")
def api_live_search(q: str, refresh: bool = False):
    try:
        return live.search(q, refresh)
    except live.LiveError as exc:
        raise HTTPException(502, str(exc)) from exc


@app.get("/api/live/trending")
def api_live_trending(refresh: bool = False):
    try:
        return live.trending(refresh)
    except live.LiveError as exc:
        raise HTTPException(502, str(exc)) from exc


@app.get("/api/live/compare")
def api_live_compare(a: str, b: str, refresh: bool = False):
    try:
        return live.compare(a, b, _predict, _topics, refresh)
    except live.LiveError as exc:
        raise HTTPException(400 if "different" in str(exc) else 404 if str(exc) == "not found" else 502, str(exc)) from exc


@app.get("/api/live/similar")
def api_live_similar(id: str, refresh: bool = False):
    try:
        return live.similar(id, refresh)
    except live.LiveError as exc:
        raise HTTPException(404 if str(exc) == "not found" else 502, str(exc)) from exc


@app.get("/api/live/discover")
def api_live_discover(mood: str | None = None, genre: int | None = None, refresh: bool = False):
    try:
        return live.discover(mood, genre, refresh)
    except live.LiveError as exc:
        raise HTTPException(400 if "mood" in str(exc) else 502, str(exc)) from exc


@app.get("/api/live/moods")
def api_live_moods():
    return {"moods": [{"id": k, "label": v[0]} for k, v in live.MOODS.items()],
            "genres": [{"id": k, "label": v} for k, v in sorted(live.GENRES.items(), key=lambda x: x[1])]}


@app.get("/api/live/movie")
def api_live_movie(id: str, refresh: bool = False):
    try:
        return live.report(id, _predict, _topics, refresh)
    except live.LiveError as exc:
        raise HTTPException(404 if str(exc) == "not found" else 502, str(exc)) from exc


# ------------------------------------------------------------- static frontend
if config.FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=config.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = config.FRONTEND_DIST / path
        if path and f.is_file():
            return FileResponse(f)
        return FileResponse(config.FRONTEND_DIST / "index.html")
