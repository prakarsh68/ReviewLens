"""End-to-end training pipeline: one command builds every artifact the app needs.

    python -m reviewlens train             # full IMDB 50k (about 15-25 minutes on a laptop CPU)
    python -m reviewlens train --sample 8000 --skip-deep   # quick start (~2 minutes)
"""

from __future__ import annotations

import json
import random
import time
from collections import Counter

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from . import classify, collect, config, embeddings, evaluate, features, ngram, preprocess, topics
from .clean import clean_text

M = config.MODELS_DIR


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def save_json(name: str, obj) -> None:
    (M / name).write_text(json.dumps(obj, indent=1, default=float))


# ----------------------------------------------------------------- Phase 1 + 2
def build_corpus(sample: int | None) -> pd.DataFrame:
    log("Phase 1 - loading and cleaning the corpus")
    collect.download_imdb()
    df = collect.load_csv(config.IMDB_CSV, source="imdb")
    if sample and sample < len(df):
        df = pd.concat([df[df["label"] == lab].sample(sample // 2, random_state=config.RANDOM_STATE)
                        for lab in (0, 1)])
    df = df.sample(frac=1, random_state=config.RANDOM_STATE).reset_index(drop=True)
    df["id"] = np.arange(1, len(df) + 1)
    df["clean"] = [clean_text(t) for t in df["text"]]
    log(f"Phase 2 - preprocessing {len(df):,} reviews (tokenise, stop words, lemmatise)")
    df["tokens"] = preprocess.preprocess_corpus(df["clean"].tolist())
    train_idx, test_idx = train_test_split(df.index, test_size=0.2, stratify=df["label"],
                                           random_state=config.RANDOM_STATE)
    train_idx, val_idx = train_test_split(train_idx, test_size=0.125, stratify=df.loc[train_idx, "label"],
                                          random_state=config.RANDOM_STATE)
    df["split"] = "train"
    df.loc[val_idx, "split"] = "val"
    df.loc[test_idx, "split"] = "test"
    n = collect.store_corpus(df)
    log(f"Stored {n:,} reviews in SQLite ({config.DB_PATH.name})")
    return df


def explore_stats(df: pd.DataFrame) -> dict:
    log("Explorer - frequencies, word cloud, POS, stemming vs lemmatisation")
    stats: dict = {"n_reviews": int(len(df)), "label_counts": df["label"].value_counts().to_dict()}
    tok_lists = df["tokens"].str.split()
    counts = {"all": Counter(), 1: Counter(), 0: Counter()}
    for toks, lab in zip(tok_lists, df["label"], strict=False):
        counts["all"].update(toks)
        counts[lab].update(toks)
    stats["vocab_size"] = len(counts["all"])
    stats["n_tokens"] = int(sum(counts["all"].values()))
    stats["top_keywords"] = [{"term": w, "count": c} for w, c in counts["all"].most_common(40)]
    # distinctive words per sentiment: log-odds ratio with an informative Dirichlet prior
    # (Monroe et al. 2008), z-scored so that frequent, reliable words rank above rare names
    tot_p, tot_n = sum(counts[1].values()), sum(counts[0].values())
    tot_all = tot_p + tot_n
    alpha0 = 1000.0
    lo = {}
    for w, c in counts["all"].items():
        if c < 50:
            continue
        a = alpha0 * c / tot_all
        yp, yn = counts[1][w], counts[0][w]
        delta = np.log((yp + a) / (tot_p + alpha0 - yp - a)) - np.log((yn + a) / (tot_n + alpha0 - yn - a))
        lo[w] = float(delta / np.sqrt(1 / (yp + a) + 1 / (yn + a)))
    ranked = sorted(lo.items(), key=lambda t: t[1])
    stats["distinctive"] = {
        "positive": [{"term": w, "score": s, "count": counts[1][w]} for w, s in ranked[::-1][:30]],
        "negative": [{"term": w, "score": -s, "count": counts[0][w]} for w, s in ranked[:30]],
    }
    stats["cloud"] = {
        "all": [{"term": w, "count": c} for w, c in counts["all"].most_common(90)],
        "positive": [{"term": w, "count": c} for w, c in counts[1].most_common(90)],
        "negative": [{"term": w, "count": c} for w, c in counts[0].most_common(90)],
    }
    # review length distribution (words in the cleaned review)
    lengths = df["clean"].str.split().str.len()
    edges = [0, 50, 100, 150, 200, 300, 400, 600, 800, 1200, 10_000]
    hist = pd.cut(lengths, edges, right=False).value_counts().sort_index()
    stats["length"] = {
        "mean": float(lengths.mean()), "median": float(lengths.median()),
        "bins": [{"bin": f"{int(i.left)}-{int(i.right) if i.right < 10_000 else '+'}", "count": int(c)}
                 for i, c in hist.items()],
    }
    stats["tokens_per_review"] = float(tok_lists.str.len().mean())
    # POS tagging on a sample -> tagged corpus
    sample = df.sample(min(1500, len(df)), random_state=1)["clean"].tolist()
    pos_counts: Counter = Counter()
    adj_counts: Counter = Counter()
    for t in sample:
        tags = preprocess.pos_tag(t)
        pos_counts.update(tag for _, tag in tags)
        adj_counts.update(w.lower() for w, tag in tags if tag == "ADJ")
    total = sum(pos_counts.values())
    stats["pos"] = [{"tag": k, "count": v, "share": v / total} for k, v in pos_counts.most_common()]
    stats["top_adjectives"] = [{"term": w, "count": c} for w, c in adj_counts.most_common(20)]
    stats["pos_example"] = preprocess.pos_tag(df["clean"].iloc[0][:300])
    # stemming vs lemmatisation
    words = [w for w, _ in Counter(
        w for t in df["clean"].head(3000) for w in preprocess.word_tokens(t)).most_common(6000)]
    diffs = [{"word": w, "stem": preprocess.stem(w), "lemma": preprocess.lemma(w)}
             for w in words if preprocess.stem(w) != preprocess.lemma(w)]
    stats["stem_vs_lemma"] = {
        "vocab_raw": len(words),
        "vocab_stem": len({preprocess.stem(w) for w in words}),
        "vocab_lemma": len({preprocess.lemma(w) for w in words}),
        "examples": diffs[:24],
    }
    # bigrams (collocations)
    bigrams = Counter()
    for toks in tok_lists.head(15000):
        bigrams.update(zip(toks, toks[1:], strict=False))
    stats["top_bigrams"] = [{"term": f"{a} {b}", "count": c} for (a, b), c in bigrams.most_common(25)]
    stats["samples"] = df[["id", "clean", "label"]].head(5).to_dict("records")
    return stats


# --------------------------------------------------------------------- Phase 3
def build_search(df: pd.DataFrame) -> None:
    log("Phase 3 - TF-IDF search index (cosine similarity)")
    idx = features.SearchIndex().fit(df["tokens"].tolist(), df["id"].tolist())
    joblib.dump(idx, M / "search.joblib", compress=3)
    toy = features.tf_idf_by_hand(features.PDF_DOCS)
    toy["cosine"] = [[features.cosine(a, b) for b in toy["tfidf"]] for a in toy["tfidf"]]
    save_json("tfidf_toy.json", toy)


# --------------------------------------------------------------------- Phase 4
def build_classifiers(df: pd.DataFrame) -> dict:
    log("Phase 4 - Naive Bayes (BOW), logistic regression (TF-IDF), VADER (rule-based)")
    tr, va, te = (df[df.split == s] for s in ("train", "val", "test"))
    results, extra = {}, {}
    for name, model in (("naive_bayes", classify.naive_bayes()), ("logreg", classify.logistic_regression())):
        t0 = time.time()
        model.fit(tr["tokens"], tr["label"])
        fit_s = time.time() - t0
        prob = model.predict_proba(te["tokens"])[:, 1]
        pred = (prob >= 0.5).astype(int)
        val_acc = float((model.predict(va["tokens"]) == va["label"]).mean())
        results[name] = {**classify.metrics(te["label"], pred), "val_accuracy": val_acc, "train_seconds": fit_s}
        extra[name] = (pred, prob)
        joblib.dump(model, M / f"{name}.joblib", compress=3)
        log(f"  {name}: test accuracy {results[name]['accuracy']:.4f}")
    vader = classify.Vader()
    t0 = time.time()
    vp = vader.predict_proba(te["clean"].tolist())[:, 1]
    results["vader"] = {**classify.metrics(te["label"], (vp >= 0.5).astype(int)),
                        "val_accuracy": None, "train_seconds": 0.0, "predict_seconds": time.time() - t0}
    log(f"  vader: test accuracy {results['vader']['accuracy']:.4f}")
    pred, prob = extra["logreg"]
    errors = evaluate.error_analysis(te["clean"].tolist(), te["label"].tolist(), pred, prob)
    lr = joblib.load(M / "logreg.joblib")
    return {"results": results, "errors": errors, "top_features": classify.top_features(lr, 25),
            "split_sizes": {"train": len(tr), "val": len(va), "test": len(te)}}


# --------------------------------------------------------------------- Phase 5
def build_topics(df: pd.DataFrame, k_values=(5, 8, 10, 15), chosen: int | None = 10) -> dict:
    """Sweeps k and reports c_v coherence for each.

    Coherence differences between k values are small (about +-0.03 run to run), so k=10 is kept
    by default as a readable number of themes; pass chosen=None to keep the most coherent k.
    """
    log("Phase 5 - topic models (LSA + LDA) and coherence")
    docs_df = df.sample(min(20000, len(df)), random_state=config.RANDOM_STATE)
    docs = docs_df["tokens"].tolist()
    coh_texts = [d.split() for d in docs[:4000]]
    sweep = []
    models = {}
    for k in k_values:
        lda = topics.LDAModel(k).fit(docs)
        words = [[w for w, _ in t] for t in lda.topics(10)]
        coh = topics.coherence(words, coh_texts)
        lsa = topics.LSAModel(k).fit(docs)
        lsa_words = [[w for w, _ in t] for t in lsa.topics(10)]
        lsa_coh = topics.coherence(lsa_words, coh_texts)
        sweep.append({"k": k, "lda_coherence": coh, "lsa_coherence": lsa_coh, "lda_perplexity": lda.perplexity()})
        models[k] = (lda, lsa)
        log(f"  k={k}: LDA c_v={coh:.3f}  LSA c_v={lsa_coh:.3f}")
    if chosen not in models:
        chosen = max(sweep, key=lambda r: r["lda_coherence"])["k"]
    lda, lsa = models[chosen]
    joblib.dump(lda, M / "lda.joblib", compress=3)
    joblib.dump(lsa, M / "lsa.joblib", compress=3)
    labels = docs_df["label"].to_numpy()
    out = {"k": chosen, "sweep": sweep, "methods": {}}
    for name, model in (("lda", lda), ("lsa", lsa)):
        dt = model.doc_topics
        dom = dt.argmax(axis=1)
        topic_list = []
        all_terms = model.topics(12)
        names = (topics.name_topics([[w for w, _ in t] for t in all_terms]) if name == "lda"
                 else [topics.auto_label([w for w, _ in t]) for t in all_terms])
        for i, terms in enumerate(all_terms):
            mask = dom == i
            ex_idx = np.argsort(-dt[:, i])[:3]
            topic_list.append({
                "id": i,
                "label": names[i],
                "terms": [{"term": w, "weight": s} for w, s in terms],
                "share": float(mask.mean()),
                "positive_share": float(labels[mask].mean()) if mask.any() else None,
                "n_docs": int(mask.sum()),
                "examples": [{"id": int(docs_df["id"].iloc[j]), "text": docs_df["clean"].iloc[j][:400],
                              "label": int(labels[j]), "weight": float(dt[j, i])} for j in ex_idx],
            })
        entry = {"topics": topic_list}
        if name == "lsa":
            entry["explained_variance"] = model.explained_variance
        else:
            entry["perplexity"] = model.perplexity()
        out["methods"][name] = entry
    return out


# --------------------------------------------------------------------- Phase 6
def build_ngram(df: pd.DataFrame) -> dict:
    log("Phase 6 - n-gram language model (1/2/3-grams) and autocomplete index")
    train = df[df.split == "train"]["clean"].head(15000).tolist()
    held = df[df.split == "test"]["clean"].head(1000).tolist()
    model = ngram.NGramModel(3).fit(train)
    table = [{"order": n, "name": ["", "Unigram", "Bigram", "Trigram"][n],
              "perplexity": model.perplexity(held, n),
              "perplexity_interpolated": model.perplexity_interpolated(held, n)} for n in (1, 2, 3)]
    for row in table:
        log(f"  {row['name']} perplexity: add-one {row['perplexity']:.1f}, "
            f"interpolated {row['perplexity_interpolated']:.1f}")
    index = model.build_index(top=8, min_count=2)
    joblib.dump(index, M / "ngram_index.joblib", compress=3)
    examples = {p: ngram.suggest(index, p, 3) for p in
                ["this movie is", "i would not", "the acting was", "one of the", "waste of"]}
    return {"perplexity": table, "vocab_size": len(model.vocab), "train_docs": len(train),
            "held_out_docs": len(held),
            "n_bigrams": len(model.counts[2]), "n_trigrams": len(model.counts[3]), "examples": examples}


# --------------------------------------------------------------------- Phase 7
PROBE_WORDS = ["great", "terrible", "boring", "funny", "scary", "actor", "music", "ending",
               "zombie", "romantic", "plot", "beautiful"]


def build_embeddings(df: pd.DataFrame) -> dict:
    log("Phase 7a - Word2Vec CBOW and Skip-gram")
    sents = [s for t in df["clean"] for s in (preprocess.word_tokens(x) for x in [t]) if s]
    out = {"neighbours": {}, "map": {}}
    for name, sg in (("cbow", False), ("skipgram", True)):
        t0 = time.time()
        model = embeddings.train_word2vec(sents, skip_gram=sg)
        model.save(str(M / f"w2v_{name}.model"))
        out[f"{name}_seconds"] = time.time() - t0
        out[f"{name}_vocab"] = len(model.wv)
        out["neighbours"][name] = {w: embeddings.neighbours(model, w, 8) for w in PROBE_WORDS}
        words = [w for w in model.wv.index_to_key[:1200] if w not in preprocess.core_stop_words()
                 and len(w) > 2][:260]
        out["map"][name] = embeddings.projection(model, words)
        log(f"  {name}: vocab {len(model.wv):,} in {out[f'{name}_seconds']:.0f}s")
    out["probe_words"] = PROBE_WORDS
    return out


def build_deep(df: pd.DataFrame, epochs: int = 6) -> dict:
    log("Phase 7b - Keras LSTM and CNN+LSTM")
    from . import deep

    tr, va, te = (df[df.split == s] for s in ("train", "val", "test"))
    vocab = preprocess.Vocabulary(config.VOCAB_SIZE).fit([t.split() for t in tr["tokens"]])
    joblib.dump(vocab, M / "vocab.joblib")

    def enc(frame):
        return preprocess.pad([vocab.encode(t.split()) for t in frame["tokens"]], config.MAX_LEN)

    xtr, xva, xte = enc(tr), enc(va), enc(te)
    ytr, yva, yte = (f["label"].to_numpy().astype("float32") for f in (tr, va, te))
    out = {"results": {}, "history": {}, "config": {
        "vocab_size": len(vocab), "max_len": config.MAX_LEN, "embed_dim": config.EMBED_DIM}}
    for name, builder in (("lstm", deep.build_lstm), ("cnn_lstm", deep.build_cnn_lstm)):
        import keras

        keras.utils.set_random_seed(config.RANDOM_STATE)
        model = builder(len(vocab), config.EMBED_DIM, config.MAX_LEN)
        t0 = time.time()
        hist = deep.train(model, xtr, ytr, xva, yva, epochs=epochs)
        fit_s = time.time() - t0
        prob = model.predict(xte, batch_size=512, verbose=0).ravel()
        pred = (prob >= 0.5).astype(int)
        out["results"][name] = {**classify.metrics(yte.astype(int), pred),
                                "val_accuracy": float(max(hist["val_accuracy"])),
                                "train_seconds": fit_s, "epochs_run": len(hist["loss"]),
                                "params": int(model.count_params())}
        out["history"][name] = hist
        model.save(M / f"{name}.keras")
        log(f"  {name}: test accuracy {out['results'][name]['accuracy']:.4f} ({fit_s:.0f}s)")
    return out


def run(sample: int | None = None, skip_deep: bool = False, only: list[str] | None = None) -> None:
    random.seed(config.RANDOM_STATE)
    np.random.seed(config.RANDOM_STATE)
    t_start = time.time()
    preprocess.ensure_nltk()
    steps = set(only or ["corpus", "explore", "search", "classify", "topics", "ngram", "embeddings", "deep"])
    if "corpus" in steps or not config.DB_PATH.exists():
        df = build_corpus(sample)
    else:
        df = collect.read_corpus()
    manifest_path = M / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    manifest.update({"dataset": "IMDB 50k movie reviews", "n_reviews": int(len(df)), "sample": sample})
    if "explore" in steps:
        save_json("explore.json", explore_stats(df))
    if "search" in steps:
        build_search(df)
    if "classify" in steps:
        save_json("classical.json", build_classifiers(df))
    if "topics" in steps:
        save_json("topics.json", build_topics(df))
    if "ngram" in steps:
        save_json("ngram.json", build_ngram(df))
    if "embeddings" in steps:
        save_json("embeddings.json", build_embeddings(df))
    if "deep" in steps and not skip_deep:
        try:
            save_json("deep.json", build_deep(df))
        except ImportError as exc:  # TensorFlow is optional
            log(f"Skipping deep learning: {exc}")
    manifest["trained_at"] = time.strftime("%Y-%m-%d %H:%M")
    manifest["train_minutes"] = round((time.time() - t_start) / 60, 1)
    save_json("manifest.json", manifest)
    log(f"Done in {manifest['train_minutes']} min. Artifacts in {M}")
