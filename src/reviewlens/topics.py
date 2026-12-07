"""Phase 5 - topic modeling (course 3.4): LSA (truncated SVD on TF-IDF) and LDA (on BOW counts)."""

from __future__ import annotations

import numpy as np
from sklearn.decomposition import LatentDirichletAllocation, TruncatedSVD
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer

from .config import RANDOM_STATE

# Words that are frequent in every review and say nothing about the theme.
TOPIC_STOPWORDS = {
    "good", "bad", "like", "see", "watch", "time", "story", "character", "show", "think", "well",
    "much", "great", "people", "scene", "go", "know", "look", "thing", "way", "say", "first",
    "made", "many", "seem", "end", "love", "lot", "little", "plot", "act", "actor", "give",
    "come", "take", "want", "find", "work", "best", "better", "still", "never", "not", "no",
    "ever", "another", "two", "year", "try", "man", "real", "part", "seen", "use", "something",
    "feel", "point", "back", "bit", "every", "actually", "nothing", "anything", "quite", "pretty",
    "watching", "though", "however", "may", "enough", "us", "u", "least", "around", "big",
    "whole", "almost", "kind", "sure", "minute", "dvd", "rather", "fact", "probably", "long",
    "without", "since", "maybe", "start", "tell", "keep", "life", "new", "old",
    "role", "play", "cast", "performance", "direct", "director", "acting", "set", "version",
    "original", "episode", "series", "making", "need", "let", "far", "anyone", "always", "everything",
    "although", "especially", "yet", "else", "mean", "last", "right", "day", "become", "turn",
}


def _vec_kwargs():
    return dict(tokenizer=str.split, lowercase=False, token_pattern=None,
                stop_words=sorted(TOPIC_STOPWORDS), min_df=15, max_df=0.3, max_features=8000)


def top_terms(components: np.ndarray, names: np.ndarray, n: int = 10) -> list[list[tuple[str, float]]]:
    out = []
    for comp in components:
        idx = np.argsort(-comp)[:n]
        out.append([(str(names[i]), float(comp[i])) for i in idx])
    return out


class LSAModel:
    def __init__(self, n_topics: int = 10):
        self.vectorizer = TfidfVectorizer(**_vec_kwargs(), sublinear_tf=True)
        self.svd = TruncatedSVD(n_components=n_topics, random_state=RANDOM_STATE)

    def fit(self, docs: list[str]):
        x = self.vectorizer.fit_transform(docs)
        self.doc_topics = self.svd.fit_transform(x)
        # SVD components are sign-ambiguous: flip so the largest-magnitude loading is positive
        for i, comp in enumerate(self.svd.components_):
            if abs(comp.min()) > comp.max():
                self.svd.components_[i] = -comp
                self.doc_topics[:, i] = -self.doc_topics[:, i]
        return self

    def topics(self, n: int = 10):
        return top_terms(self.svd.components_, self.vectorizer.get_feature_names_out(), n)

    def transform(self, docs: list[str]) -> np.ndarray:
        return self.svd.transform(self.vectorizer.transform(docs))

    @property
    def explained_variance(self) -> list[float]:
        return self.svd.explained_variance_ratio_.tolist()


class LDAModel:
    def __init__(self, n_topics: int = 10, max_iter: int = 15):
        self.vectorizer = CountVectorizer(**_vec_kwargs())
        self.lda = LatentDirichletAllocation(
            n_components=n_topics, learning_method="online", max_iter=max_iter,
            batch_size=512, random_state=RANDOM_STATE, n_jobs=-1,
            doc_topic_prior=0.1, topic_word_prior=0.01,
        )

    def fit(self, docs: list[str]):
        self.x = self.vectorizer.fit_transform(docs)
        self.doc_topics = self.lda.fit_transform(self.x)
        return self

    def topics(self, n: int = 10):
        comps = self.lda.components_ / self.lda.components_.sum(axis=1, keepdims=True)
        return top_terms(comps, self.vectorizer.get_feature_names_out(), n)

    def transform(self, docs: list[str]) -> np.ndarray:
        return self.lda.transform(self.vectorizer.transform(docs))

    def perplexity(self) -> float:
        return float(self.lda.perplexity(self.x))


def coherence(topic_words: list[list[str]], texts: list[list[str]], measure: str = "c_v") -> float:
    """Topic coherence with gensim (higher = more interpretable topics)."""
    from gensim.corpora import Dictionary
    from gensim.models import CoherenceModel

    dictionary = Dictionary(texts)
    topic_words = [[w for w in t if w in dictionary.token2id] for t in topic_words]
    cm = CoherenceModel(topics=topic_words, texts=texts, dictionary=dictionary,
                        coherence=measure, processes=1)
    return float(cm.get_coherence())


# Hand-written topic names (Phase 5: "name topics by hand"). A topic gets the first name whose
# anchor word appears in its top terms, so the names survive retraining with a different seed or k.
TOPIC_NAMES: list[tuple[str, str]] = [
    ("horror", "Horror & creature features"),
    ("comedy", "Comedy & laughs"),
    ("war", "War & westerns"),
    ("murder", "Crime & thrillers"),
    ("cop", "Crime & thrillers"),
    ("romantic", "Romance & drama"),
    ("romance", "Romance & drama"),
    ("book", "Adaptations & TV"),
    ("novel", "Adaptations & TV"),
    ("waste", "Weak scripts & wasted time"),
    ("worst", "Weak scripts & wasted time"),
    ("production", "Style, sound & production"),
    ("camera", "Style, sound & production"),
    ("relationship", "Life & relationships"),
    ("human", "Life & relationships"),
    ("kid", "Family, kids & coming of age"),
    ("girl", "Family, kids & coming of age"),
    ("action", "Action & adventure"),
    ("music", "Music & musicals"),
    ("song", "Music & musicals"),
    ("animation", "Animation"),
    ("documentary", "Documentary"),
]


def auto_label(words: list[str], n: int = 3) -> str:
    return " · ".join(words[:n])


def name_topics(term_lists: list[list[str]], top: int = 6) -> list[str]:
    """Assign each topic a unique human name from TOPIC_NAMES, falling back to its top words."""
    used: set[str] = set()
    names = []
    for words in term_lists:
        name = None
        for anchor, label in TOPIC_NAMES:
            if anchor in words[:top] and label not in used:
                name = label
                break
        if name is None:
            name = auto_label(words).capitalize()
        used.add(name)
        names.append(name)
    return names
