"""Phase 7a - word embeddings (course 4.1): Word2Vec CBOW and Skip-gram with gensim."""

from __future__ import annotations

import numpy as np
from gensim.models import Word2Vec

from .config import RANDOM_STATE


def train_word2vec(sentences: list[list[str]], skip_gram: bool, vector_size: int = 100,
                   window: int = 5, min_count: int = 5, epochs: int = 5, workers: int = 4) -> Word2Vec:
    return Word2Vec(
        sentences=sentences, vector_size=vector_size, window=window, min_count=min_count,
        sg=1 if skip_gram else 0, epochs=epochs, workers=workers, seed=RANDOM_STATE,
        negative=10, sample=1e-4,
    )


def neighbours(model: Word2Vec, word: str, k: int = 10) -> list[dict]:
    word = word.lower().strip()
    if word not in model.wv:
        return []
    return [{"word": w, "similarity": float(s)} for w, s in model.wv.most_similar(word, topn=k)]


def analogy(model: Word2Vec, positive: list[str], negative: list[str], k: int = 5) -> list[dict]:
    pos = [w for w in positive if w in model.wv]
    neg = [w for w in negative if w in model.wv]
    if not pos:
        return []
    return [{"word": w, "similarity": float(s)}
            for w, s in model.wv.most_similar(positive=pos, negative=neg, topn=k)]


def projection(model: Word2Vec, words: list[str], extra: list[str] | None = None) -> list[dict]:
    """2-D PCA of word vectors for the embedding map. The axes are fitted on `words`;
    `extra` words (e.g. a query and its neighbours) are projected onto the same axes."""
    words = [w for w in words if w in model.wv]
    if len(words) < 3:
        return []
    m = np.stack([model.wv[w] for w in words])
    mean = m.mean(axis=0)
    _, _, vt = np.linalg.svd(m - mean, full_matrices=False)
    xy = (m - mean) @ vt[:2].T
    scale = np.abs(xy).max(axis=0)
    out = [{"word": w, "x": float(x), "y": float(y), "extra": False} for w, (x, y) in zip(words, xy / scale, strict=True)]
    seen = set(words)
    for w in extra or []:
        if w in model.wv and w not in seen:
            x, y = ((model.wv[w] - mean) @ vt[:2].T) / scale
            out.append({"word": w, "x": float(np.clip(x, -1, 1)), "y": float(np.clip(y, -1, 1)), "extra": True})
            seen.add(w)
    return out
