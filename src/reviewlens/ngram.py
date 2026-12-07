"""Phase 6 - n-gram language model and autocomplete (course 3.1), written from scratch.

P(w1..wn) ~= prod P(wi | w(i-n+1)..w(i-1))   (chain rule + Markov approximation)
Smoothing: add-one (Laplace) for perplexity, stupid backoff for ranking suggestions.
"""

from __future__ import annotations

import math
import re
from collections import Counter, defaultdict

BOS, EOS = "<s>", "</s>"
_TOKEN_RE = re.compile(r"[a-z]+(?:'[a-z]+)?|[.!?]")


def lm_tokens(text: str) -> list[str]:
    """Light tokenisation for language modelling: keep stop words and word order."""
    return _TOKEN_RE.findall(text.lower())


def sentences_of(text: str) -> list[list[str]]:
    out, cur = [], []
    for t in lm_tokens(text):
        if t in ".!?":
            if cur:
                out.append(cur)
            cur = []
        else:
            cur.append(t)
    if cur:
        out.append(cur)
    return out


class NGramModel:
    def __init__(self, n: int = 3):
        self.n = n
        self.counts: list[Counter] = [Counter() for _ in range(n + 1)]  # counts[k][tuple of k words]
        self.context_counts: list[Counter] = [Counter() for _ in range(n + 1)]
        self.vocab: set[str] = set()

    def fit(self, texts: list[str]) -> NGramModel:
        for text in texts:
            for sent in sentences_of(text):
                toks = [BOS] * (self.n - 1) + sent + [EOS]
                self.vocab.update(sent)
                for k in range(1, self.n + 1):
                    for i in range(len(toks) - k + 1):
                        gram = tuple(toks[i:i + k])
                        if k == 1 and gram[0] == BOS:
                            continue
                        self.counts[k][gram] += 1
                        if k > 1:
                            self.context_counts[k][gram[:-1]] += 1
        self.vocab.add(EOS)
        self.total = sum(self.counts[1].values())
        return self

    # -------------------------------------------------------------- probabilities
    def prob_laplace(self, word: str, context: tuple[str, ...]) -> float:
        """Add-one smoothed P(word | context) = (C(context, word) + 1) / (C(context) + V)."""
        v = len(self.vocab)
        if not context:
            return (self.counts[1][(word,)] + 1) / (self.total + v)
        k = len(context) + 1
        return (self.counts[k][context + (word,)] + 1) / (self.context_counts[k][context] + v)

    def perplexity(self, texts: list[str], order: int) -> float:
        """exp(-1/N sum log P) on held-out text with add-one smoothing."""
        log_sum, n = 0.0, 0
        for text in texts:
            for sent in sentences_of(text):
                toks = [BOS] * (order - 1) + sent + [EOS]
                for i in range(order - 1, len(toks)):
                    ctx = tuple(toks[i - order + 1:i]) if order > 1 else ()
                    log_sum += math.log(self.prob_laplace(toks[i], ctx))
                    n += 1
        return math.exp(-log_sum / max(n, 1))

    def prob_interpolated(self, word: str, history: tuple[str, ...], lambdas=(0.1, 0.3, 0.6)) -> float:
        """Jelinek-Mercer interpolation of unigram/bigram/trigram ML estimates (+ tiny add-one floor)."""
        v = len(self.vocab)
        p = lambdas[0] * (self.counts[1][(word,)] + 1) / (self.total + v)
        for k, lam in zip(range(2, len(lambdas) + 1), lambdas[1:], strict=False):
            ctx = history[-(k - 1):]
            c_ctx = self.context_counts[k][ctx]
            if c_ctx:
                p += lam * self.counts[k][ctx + (word,)] / c_ctx
        return p

    def perplexity_interpolated(self, texts: list[str], order: int) -> float:
        lambdas = {1: (1.0,), 2: (0.3, 0.7), 3: (0.1, 0.3, 0.6)}[order]
        log_sum, n = 0.0, 0
        for text in texts:
            for sent in sentences_of(text):
                toks = [BOS] * 2 + sent + [EOS]
                for i in range(2, len(toks)):
                    log_sum += math.log(self.prob_interpolated(toks[i], tuple(toks[i - 2:i]), lambdas))
                    n += 1
        return math.exp(-log_sum / max(n, 1))

    # ---------------------------------------------------------------- suggestions
    def build_index(self, top: int = 8, min_count: int = 2) -> dict:
        """Compact context -> best next words table (trigram and bigram contexts + unigram fallback)."""
        idx: dict[str, dict[tuple, list]] = {}
        for k in range(2, self.n + 1):
            table: dict[tuple, list] = defaultdict(list)
            for gram, c in self.counts[k].items():
                if c >= min_count and gram[-1] != EOS:
                    table[gram[:-1]].append((gram[-1], c))
            idx[k] = {ctx: sorted(v, key=lambda t: -t[1])[:top] for ctx, v in table.items()}
        uni = [(g[0], c) for g, c in self.counts[1].most_common(top + 5) if g[0] not in (EOS,)]
        self.index = {"tables": idx, "unigram": uni[:top], "n": self.n}
        return self.index


def suggest(index: dict, prefix: str, k: int = 3, partial: bool = True) -> dict:
    """Next-word (or word-completion) suggestions using stupid backoff (alpha = 0.4)."""
    toks = lm_tokens(prefix)
    completing = partial and prefix and not prefix[-1].isspace() and toks and toks[-1] not in ".!?"
    stem = toks.pop() if completing else ""
    # start a new sentence after terminal punctuation
    if toks and toks[-1] in ".!?":
        toks = []
    toks = [t for t in toks if t not in ".!?"]
    n = index["n"]
    history = ([BOS] * (n - 1) + toks)[-(n - 1):]
    scores: dict[str, float] = {}
    used_order = 1
    weight = 1.0
    for order in range(n, 1, -1):
        ctx = tuple(history[-(order - 1):])
        cands = index["tables"][order].get(ctx, [])
        total = sum(c for _, c in cands) or 1
        hit = False
        for w, c in cands:
            if stem and not w.startswith(stem):
                continue
            if w not in scores:
                scores[w] = weight * c / total
                hit = True
        if hit and used_order == 1:
            used_order = order
        if len(scores) >= k:
            break
        weight *= 0.4
    if len(scores) < k:
        total = sum(c for _, c in index["unigram"]) or 1
        for w, c in index["unigram"]:
            if (not stem or w.startswith(stem)) and w not in scores:
                scores[w] = weight * c / total
    ranked = sorted(scores.items(), key=lambda t: -t[1])[:k]
    return {
        "context": [t for t in history if t != BOS],
        "completing": stem,
        "order_used": used_order,
        "suggestions": [{"word": w, "score": round(s, 4)} for w, s in ranked],
    }
