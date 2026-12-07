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

from . import __version__, classify, collect, config, embeddings, live, ngram, preprocess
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


@lru_cache(maxsize=2)
def w2v(kind: str):
    from gensim.models import Word2Vec

    p = M / f"w2v_{kind}.model"
    if not p.exists():
        raise HTTPException(503, "Word2Vec models are not trained yet")
    return Word2Vec.load(str(p))


@lru_cache(maxsize=1)
def corpus():
    df = collect.read_corpus("id, clean, tokens, label, split")
    return df.set_index("id")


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


@app.on_event("startup")
def warm_up() -> None:
    preprocess.ensure_nltk()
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


class SearchIn(BaseModel):
    query: str = Field(..., min_length=1, max_length=2_000)
    k: int = Field(5, ge=1, le=25)
    sentiment: int | None = None


class AutocompleteIn(BaseModel):
    text: str = Field("", max_length=5_000)
    k: int = Field(5, ge=1, le=10)


class ScrapeIn(BaseModel):
    url: str
    selector: str | None = None


class PreprocessIn(TextIn):
    stemming: bool = False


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
    idx = model("search")
    hits = idx.query(query, k=k * 4 if sentiment is not None else k)
    df = corpus()
    out = []
    for doc_id, score in hits:
        if doc_id not in df.index:
            continue
        row = df.loc[doc_id]
        if sentiment is not None and int(row["label"]) != sentiment:
            continue
        out.append({
            "id": int(doc_id), "score": score, "text": row["clean"], "label": int(row["label"]),
            "matched": idx.matched_terms(query, row["tokens"]),
        })
        if len(out) >= k:
            break
    return out


# ----------------------------------------------------------------- endpoints
@app.get("/api/health")
def health():
    return {"status": "ok", "version": __version__, "trained": (M / "manifest.json").exists(),
            "models": available_models(), "deep_error": _deep.get("_error")}


@app.get("/api/overview")
def overview():
    explore = _json("explore.json") or {}
    classical = _json("classical.json") or {}
    deep = _json("deep.json") or {}
    results = {**classical.get("results", {}), **deep.get("results", {})}
    best = max(results.items(), key=lambda kv: kv[1]["accuracy"]) if results else None
    topics = _json("topics.json")
    return {
        "manifest": _json("manifest.json"),
        "n_reviews": explore.get("n_reviews"),
        "label_counts": explore.get("label_counts"),
        "vocab_size": explore.get("vocab_size"),
        "n_tokens": explore.get("n_tokens"),
        "avg_length": (explore.get("length") or {}).get("mean"),
        "best_model": {"model": best[0], **MODEL_INFO[best[0]], **best[1]} if best else None,
        "models": [{"model": k, **MODEL_INFO[k], "accuracy": v["accuracy"], "f1": v["f1"]}
                   for k, v in sorted(results.items(), key=lambda kv: -kv[1]["accuracy"])],
        "topics": [{"label": lab, "share": t["share"], "positive_share": t["positive_share"]}
                   for lab, t in zip(topic_labels("lda"), topics["methods"]["lda"]["topics"], strict=False)]
        if topics else [],
        "distinctive": explore.get("distinctive"),
        "available_models": available_models(),
    }


@app.post("/api/clean")
def api_clean(body: TextIn):
    return clean_report(body.text)


@app.post("/api/preprocess")
def api_preprocess(body: PreprocessIn):
    vocab = joblib.load(M / "vocab.joblib") if (M / "vocab.joblib").exists() else None
    rep = preprocess.pipeline_report(clean_text(body.text), vocab)
    rep["final"] = rep["stems"] if body.stemming else rep["lemmas"]
    return rep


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


@app.get("/api/explore")
def api_explore():
    data = _json("explore.json")
    if not data:
        raise HTTPException(503, "Run the training pipeline first")
    return data


@app.post("/api/search")
def api_search(body: SearchIn):
    t0 = time.perf_counter()
    res = search(body.query, body.k, body.sentiment)
    return {"query": body.query, "tokens": preprocess.preprocess(body.query), "results": res,
            "ms": (time.perf_counter() - t0) * 1000, "corpus_size": int(model("search").matrix.shape[0])}


@app.get("/api/tfidf-example")
def api_tfidf_example():
    return _json("tfidf_toy.json")


@app.get("/api/topics")
def api_topics():
    data = _json("topics.json")
    if not data:
        raise HTTPException(503, "Run the training pipeline first")
    for method in ("lda", "lsa"):
        for t, lab in zip(data["methods"][method]["topics"], topic_labels(method), strict=False):
            t["name"] = lab
    return data


@app.post("/api/topics/infer")
def api_topics_infer(body: TextIn):
    toks = " ".join(preprocess.preprocess(clean_text(body.text)))
    return {"lda": topic_mix(toks, "lda"), "lsa": topic_mix(toks, "lsa")}


@app.post("/api/autocomplete")
def api_autocomplete(body: AutocompleteIn):
    idx = model("ngram_index")
    return ngram.suggest(idx, body.text, body.k)


@app.get("/api/ngram")
def api_ngram():
    return _json("ngram.json")


@app.get("/api/embeddings")
def api_embeddings():
    return _json("embeddings.json")


@app.get("/api/embeddings/neighbours")
def api_neighbours(word: str, k: int = 10):
    out = {}
    for kind in ("cbow", "skipgram"):
        out[kind] = embeddings.neighbours(w2v(kind), word, k)
    return {"word": word.lower().strip(), **out, "in_vocab": bool(out["cbow"])}


@app.get("/api/embeddings/map")
def api_embedding_map(kind: str = "skipgram", word: str = "", k: int = 10):
    """Base map + the query word and its neighbours projected onto the same PCA axes."""
    if kind not in ("cbow", "skipgram"):
        raise HTTPException(400, "kind must be cbow or skipgram")
    meta = _json("embeddings.json") or {}
    base = [p["word"] for p in meta.get("map", {}).get(kind, [])]
    model_ = w2v(kind)
    extra = [word.lower().strip()] + [n["word"] for n in embeddings.neighbours(model_, word, k)] if word else []
    return {"points": embeddings.projection(model_, base, extra)}


@app.get("/api/embeddings/analogy")
def api_analogy(positive: str, negative: str = "", kind: str = "skipgram"):
    pos = [w.strip().lower() for w in positive.split(",") if w.strip()]
    neg = [w.strip().lower() for w in negative.split(",") if w.strip()]
    return {"results": embeddings.analogy(w2v(kind), pos, neg)}


@app.get("/api/models")
def api_models():
    classical = _json("classical.json") or {}
    deep = _json("deep.json") or {}
    results = {**classical.get("results", {}), **deep.get("results", {})}
    return {
        "table": [{"model": k, **MODEL_INFO[k], **v} for k, v in
                  sorted(results.items(), key=lambda kv: -kv[1]["accuracy"])],
        "history": deep.get("history", {}),
        "deep_config": deep.get("config"),
        "errors": classical.get("errors"),
        "top_features": classical.get("top_features"),
        "split_sizes": classical.get("split_sizes"),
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
    df = corpus()
    df = df[df["split"] == "test"]
    if label is not None:
        df = df[df["label"] == label]
    df = df[df["clean"].str.len().between(200, 700)]
    s = df.sample(min(n, len(df)))
    return [{"id": int(i), "text": r["clean"], "label": int(r["label"])} for i, r in s.iterrows()]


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
