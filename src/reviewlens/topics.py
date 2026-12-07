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


TOPIC_STOPWORDS |= {
    "guy", "interest", "audience", "viewer", "leave", "live", "world", "screen", "picture", "line",
    "write", "script", "star", "fan", "classic", "happen", "name", "saw", "watch", "ca", "wo",
}


def _vec_kwargs():
    return dict(tokenizer=str.split, lowercase=False, token_pattern=None,
                stop_words=sorted(TOPIC_STOPWORDS), min_df=20, max_df=0.3, max_features=6000)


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
    def __init__(self, n_topics: int = 10, max_iter: int = 30):
        self.vectorizer = CountVectorizer(**_vec_kwargs())
        # batch variational Bayes: slower than online updates but far more stable topics
        self.lda = LatentDirichletAllocation(
            n_components=n_topics, learning_method="batch", max_iter=max_iter,
            random_state=RANDOM_STATE, n_jobs=-1,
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


# Hand-written topic names (Phase 5: "name topics by hand"). Each topic takes the unused name whose
# anchor word ranks highest among its top terms, so names survive retraining with another seed or k.
TOPIC_NAMES: dict[str, list[str]] = {
    "Horror": ["horror", "zombie", "vampire", "gore", "scary"],
    "Comedy & laughs": ["comedy", "funny", "laugh", "joke"],
    "War & history": ["war", "soldier", "history", "documentary"],
    "Westerns": ["western", "cowboy"],
    "Crime & thrillers": ["murder", "police", "cop", "crime", "killer", "thriller"],
    "Romance": ["romantic", "romance"],
    "Sci-fi & space": ["alien", "space", "planet", "sci-fi"],
    "TV & animation": ["season", "episode", "tv", "cartoon", "animation", "series"],
    "Books & adaptations": ["book", "novel", "read"],
    "Weak scripts & wasted time": ["waste", "worst", "awful", "terrible"],
    "Style & production": ["production", "camera", "cinematography", "style"],
    "Family & parenthood": ["family", "father", "mother", "child", "kid", "parent"],
    "Women, teens & sexuality": ["girl", "woman", "sex", "school"],
    "Action": ["action", "fight", "martial", "hero"],
    "Music & musicals": ["music", "song", "dance", "musical", "sing"],
}


def auto_label(words: list[str], n: int = 3) -> str:
    return " · ".join(words[:n])


def name_topics(term_lists: list[list[str]], top: int = 5) -> list[str]:
    """Give each topic a unique human name from TOPIC_NAMES, falling back to its top words."""
    used: set[str] = set()
    names = []
    for words in term_lists:
        best, best_rank = None, top
        for label, anchors in TOPIC_NAMES.items():
            if label in used:
                continue
            for a in anchors:
                if a in words[:top] and words.index(a) < best_rank:
                    best, best_rank = label, words.index(a)
        name = best or auto_label(words).capitalize()
        used.add(name)
        names.append(name)
    return names
