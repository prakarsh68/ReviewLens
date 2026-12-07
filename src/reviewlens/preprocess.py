"""Phase 2 - preprocessing (course 2.1-2.7).

Tokenisation, negation-aware stop-word removal, lemmatisation / stemming, POS tagging,
integer encoding with a frequency-ranked vocabulary and padding.
"""

from __future__ import annotations

import os
import re
from collections import Counter
from functools import lru_cache

import nltk
from nltk.corpus import stopwords
from nltk.stem import PorterStemmer, WordNetLemmatizer

# Negations flip sentiment ("not good" -> "good" if removed), so they are never stop words.
NEGATIONS = {
    "not", "no", "nor", "never", "none", "nobody", "nothing", "neither", "nowhere",
    "cannot", "without", "n't",
}
_CONTRACTIONS = {"ca": "can", "wo": "will", "sha": "shall", "n't": "not", "'s": "", "'re": "are", "'ve": "have", "'ll": "will", "'d": "would", "'m": "am"}
_WORD_RE = re.compile(r"^[a-z][a-z'-]*$")


_nltk_ready = False


def ensure_nltk() -> None:
    """Download the NLTK resources once (no-op if present).

    Called before every tokenisation, so after the first successful check it returns at once: recent NLTK
    versions scan the data folders on each lookup, which made a 100-review movie report several times slower."""
    global _nltk_ready
    if _nltk_ready:
        return
    needed = {
        "tokenizers/punkt_tab": "punkt_tab",
        "corpora/stopwords": "stopwords",
        "corpora/wordnet": "wordnet",
        "taggers/averaged_perceptron_tagger_eng": "averaged_perceptron_tagger_eng",
        "taggers/universal_tagset": "universal_tagset",
    }
    for path, pkg in needed.items():
        try:
            nltk.data.find(path)
        except LookupError:
            nltk.download(pkg, quiet=True)  # wordnet stays a zip that NLTK reads in place
    _nltk_ready = True


@lru_cache(maxsize=1)
def stop_words() -> frozenset[str]:
    ensure_nltk()
    base = set(stopwords.words("english"))
    # NLTK's list also has the contracted negatives: "don't", "wasn't", "isn't", ...
    base = {w for w in base if not w.endswith("n't") and w not in NEGATIONS}
    base |= {"br", "movie", "film", "one", "would", "could", "also", "get", "even", "make", "really"}
    return frozenset(base - NEGATIONS)


# A smaller list for the general-purpose pipeline (domain words kept).
@lru_cache(maxsize=1)
def core_stop_words() -> frozenset[str]:
    ensure_nltk()
    base = {w for w in stopwords.words("english") if not w.endswith("n't")}
    return frozenset(base - NEGATIONS)


class TableLemmatizer:
    """WordNetLemmatizer for nouns and verbs, from a small exported table instead of all of WordNet.

    NLTK keeps every part of speech, offset and synset index in memory (~140 MB); ReviewLens only ever asks
    for noun and verb lemmas, which need the two lemma lists and their exception lists (~15 MB). The rules
    below are NLTK's own _morphy, so the results are identical (checked by tests/test_preprocess.py)."""

    SUBSTITUTIONS = {
        "n": [("s", ""), ("ses", "s"), ("ves", "f"), ("xes", "x"), ("zes", "z"), ("ches", "ch"), ("shes", "sh"),
              ("men", "man"), ("ies", "y")],
        "v": [("s", ""), ("ies", "y"), ("es", "e"), ("es", ""), ("ed", "e"), ("ed", ""), ("ing", "e"), ("ing", "")],
    }

    def __init__(self, table: dict):
        self.lemmas = {pos: set(table["lemmas"][pos]) for pos in ("n", "v")}
        self.exceptions = table["exceptions"]

    def lemmatize(self, word: str, pos: str = "n") -> str:
        exc = self.exceptions[pos]
        if word in exc:
            forms = exc[word]
        else:
            forms = [word[: -len(old)] + new for old, new in self.SUBSTITUTIONS[pos] if word.endswith(old)]
        found, seen = [], set()
        for f in [word, *forms]:
            if f in self.lemmas[pos] and f not in seen:
                found.append(f)
                seen.add(f)
        return min(found, key=len) if found else word


def export_lemma_table(path) -> None:
    """Write the noun / verb part of WordNet that TableLemmatizer needs (run once, e.g. at Docker build)."""
    import gzip
    import json

    from nltk.corpus import wordnet as wn

    wn.ensure_loaded()
    table = {
        "lemmas": {pos: sorted(k for k, v in wn._lemma_pos_offset_map.items() if pos in v) for pos in ("n", "v")},
        "exceptions": {pos: wn._exception_map[pos] for pos in ("n", "v")},
    }
    with gzip.open(path, "wt", encoding="utf-8") as f:
        json.dump(table, f)


def _make_lemmatizer():
    path = os.environ.get("REVIEWLENS_LEMMA_TABLE")
    if path and os.path.exists(path):
        import gzip
        import json

        with gzip.open(path, "rt", encoding="utf-8") as f:
            return TableLemmatizer(json.load(f))
    return WordNetLemmatizer()


_lemmatizer = _make_lemmatizer()
_stemmer = PorterStemmer()


@lru_cache(maxsize=200_000)
def lemma(word: str) -> str:
    """Verb lemma first ("watched" -> "watch"), then noun lemma ("movies" -> "movie")."""
    v = _lemmatizer.lemmatize(word, "v")
    return v if v != word else _lemmatizer.lemmatize(word, "n")


@lru_cache(maxsize=200_000)
def stem(word: str) -> str:
    return _stemmer.stem(word)


def sentences(text: str) -> list[str]:
    ensure_nltk()
    return nltk.sent_tokenize(text)


def word_tokens(text: str) -> list[str]:
    """NLTK Treebank tokenisation, lowercased, contractions normalised, punctuation dropped."""
    ensure_nltk()
    out = []
    for tok in nltk.word_tokenize(text.lower()):
        tok = _CONTRACTIONS.get(tok, tok)
        if tok and _WORD_RE.match(tok):
            out.append(tok.strip("'-"))
    return [t for t in out if t]


def preprocess(
    text: str,
    use_stemming: bool = False,
    remove_stopwords: bool = True,
    domain_stopwords: bool = True,
) -> list[str]:
    """The one pipeline function used everywhere: tokenise, lowercase, stop words, lemma/stem."""
    sw = stop_words() if domain_stopwords else core_stop_words()
    toks = word_tokens(text)
    if remove_stopwords:
        toks = [t for t in toks if t not in sw and len(t) > 1 or t in NEGATIONS]
    norm = stem if use_stemming else lemma
    out = [norm(t) for t in toks]
    if remove_stopwords:  # "movies" -> "movie", "got" -> "get": filter again after normalising
        out = [t for t in out if t not in sw or t in NEGATIONS]
    return out


def pos_tag(text: str, tagset: str | None = "universal") -> list[tuple[str, str]]:
    ensure_nltk()
    toks = [t for t in nltk.word_tokenize(text) if any(c.isalnum() for c in t)]
    return nltk.pos_tag(toks, tagset=tagset) if tagset else nltk.pos_tag(toks)


def _preprocess_one(text: str) -> str:
    return " ".join(preprocess(text))


def preprocess_corpus(texts: list[str], workers: int | None = None) -> list[str]:
    """Process a whole corpus in parallel; returns space-joined token strings."""
    ensure_nltk()
    workers = workers or max(1, (os.cpu_count() or 2))
    if workers == 1 or len(texts) < 2000:
        return [_preprocess_one(t) for t in texts]
    import multiprocessing as mp

    # "fork" is fastest but only exists on Linux/macOS; Windows uses "spawn", which re-imports
    # this module in each worker (fine, since _preprocess_one is a top-level function).
    method = "fork" if "fork" in mp.get_all_start_methods() else "spawn"
    with mp.get_context(method).Pool(workers) as pool:
        return pool.map(_preprocess_one, texts, chunksize=500)


# ----------------------------------------------------- integer encoding + padding
class Vocabulary:
    """Frequency-ranked vocabulary (course 2.5). Index 0 = padding, 1 = out-of-vocabulary."""

    PAD, OOV = 0, 1

    def __init__(self, max_size: int = 20_000):
        self.max_size = max_size
        self.word_index: dict[str, int] = {}
        self.counts: Counter = Counter()

    def fit(self, docs: list[list[str]]) -> Vocabulary:
        for d in docs:
            self.counts.update(d)
        for rank, (w, _) in enumerate(self.counts.most_common(self.max_size - 2), start=2):
            self.word_index[w] = rank
        return self

    def encode(self, tokens: list[str]) -> list[int]:
        return [self.word_index.get(t, self.OOV) for t in tokens]

    def __len__(self) -> int:
        return len(self.word_index) + 2


def pad(seqs: list[list[int]], max_len: int, padding: str = "pre", truncating: str = "pre"):
    """Pad / truncate to a fixed length (course 2.6), same semantics as keras pad_sequences."""
    import numpy as np

    out = np.zeros((len(seqs), max_len), dtype="int32")
    for i, s in enumerate(seqs):
        s = s[-max_len:] if truncating == "pre" else s[:max_len]
        if not s:
            continue
        if padding == "pre":
            out[i, -len(s):] = s
        else:
            out[i, : len(s)] = s
    return out


def one_hot(index: int, size: int) -> list[int]:
    """Course 2.7, shown in the pipeline view for small vocabularies."""
    v = [0] * size
    if 0 <= index < size:
        v[index] = 1
    return v


def pipeline_report(text: str, vocab: Vocabulary | None = None, max_len: int = 24) -> dict:
    """Step-by-step trace of the pipeline for one text (used by the Analyze view)."""
    toks = word_tokens(text)
    sw = stop_words()
    kept = [t for t in toks if t not in sw and len(t) > 1 or t in NEGATIONS]
    lemmas = [lemma(t) for t in kept]
    stems = [stem(t) for t in kept]
    encoded = vocab.encode(lemmas) if vocab else []
    return {
        "sentences": sentences(text),
        "tokens": toks,
        "stopwords_removed": [t for t in toks if t not in kept],
        "kept": kept,
        "lemmas": lemmas,
        "stems": stems,
        "pos": pos_tag(text),
        "encoded": encoded,
        "padded": pad([encoded], max_len).tolist()[0] if encoded else [],
        "negations_kept": [t for t in kept if t in NEGATIONS],
    }
