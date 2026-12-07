"""Phase 3 - representations (course 3.2): BOW, DTM, TF-IDF, cosine similarity, search."""

from __future__ import annotations

import math
from collections import Counter

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

from .preprocess import preprocess

# The three pre-processed documents used in the course slides (3.2, Term Frequency example).
PDF_DOCS = [
    "learning intelligence machine learning statistics",
    "machine classification learning performance",
    "machine classification machine learning machine performance",
]


def bow(docs: list[list[str]]) -> tuple[list[str], list[list[int]]]:
    """Bag of words -> (vocabulary, document-term matrix) by hand."""
    vocab: list[str] = []
    for d in docs:
        for w in d:
            if w not in vocab:
                vocab.append(w)
    dtm = [[Counter(d)[w] for w in vocab] for d in docs]
    return vocab, dtm


def tf_idf_by_hand(docs: list[str], log=math.log10) -> dict:
    """Reproduces the slides: TF = count / doc length, IDF = log(N / df), TF-IDF = TF * IDF."""
    tokenised = [d.split() for d in docs]
    vocab, dtm = bow(tokenised)
    n = len(docs)
    tf = [[c / len(tokenised[j]) for c in row] for j, row in enumerate(dtm)]
    df = [sum(1 for row in dtm if row[i] > 0) for i in range(len(vocab))]
    idf = [log(n / d) for d in df]
    tfidf = [[tf[j][i] * idf[i] for i in range(len(vocab))] for j in range(n)]
    return {"docs": docs, "vocab": vocab, "dtm": dtm, "tf": tf, "df": df, "idf": idf, "tfidf": tfidf}


def cosine(a, b) -> float:
    a, b = np.asarray(a, float), np.asarray(b, float)
    denom = np.linalg.norm(a) * np.linalg.norm(b)
    return float(a @ b / denom) if denom else 0.0


def analyzer(text: str) -> list[str]:
    return preprocess(text)


class SearchIndex:
    """TF-IDF document vectors + cosine similarity -> k most similar reviews."""

    def __init__(self, max_features: int = 60_000):
        self.vectorizer = TfidfVectorizer(
            tokenizer=str.split, preprocessor=None, lowercase=False, token_pattern=None,
            ngram_range=(1, 2), min_df=2, max_df=0.6, max_features=max_features, sublinear_tf=True,
        )
        self.matrix = None
        self.ids: np.ndarray | None = None

    def fit(self, token_strings: list[str], ids) -> SearchIndex:
        self.matrix = self.vectorizer.fit_transform(token_strings)
        self.ids = np.asarray(ids)
        return self

    def query(self, text: str, k: int = 5) -> list[tuple[int, float]]:
        q = self.vectorizer.transform([" ".join(preprocess(text))])
        if q.nnz == 0:
            return []
        scores = linear_kernel(q, self.matrix).ravel()  # rows are L2-normalised -> cosine
        top = np.argpartition(-scores, range(min(k, len(scores))))[:k]
        top = top[np.argsort(-scores[top])]
        return [(int(self.ids[i]), float(scores[i])) for i in top if scores[i] > 0]

    def matched_terms(self, text: str, doc_tokens: str, limit: int = 8) -> list[str]:
        q = set(preprocess(text))
        return [t for t in dict.fromkeys(doc_tokens.split()) if t in q][:limit]
