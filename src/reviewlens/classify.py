"""Phase 4 - classical sentiment classification (course 3.3) + a rule-based baseline (1.4)."""

from __future__ import annotations

import numpy as np
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline

LABELS = ["negative", "positive"]


def naive_bayes() -> Pipeline:
    """Multinomial Naive Bayes on a bag-of-words (counts), uni+bigrams so 'not good' is a feature."""
    return Pipeline([
        ("bow", CountVectorizer(tokenizer=str.split, lowercase=False, token_pattern=None,
                                ngram_range=(1, 2), min_df=3, max_features=100_000)),
        ("clf", MultinomialNB(alpha=0.5)),
    ])


def logistic_regression() -> Pipeline:
    """Logistic regression on TF-IDF."""
    return Pipeline([
        ("tfidf", TfidfVectorizer(tokenizer=str.split, lowercase=False, token_pattern=None,
                                  ngram_range=(1, 2), min_df=3, max_features=100_000, sublinear_tf=True)),
        ("clf", LogisticRegression(C=4.0, max_iter=2000)),
    ])


def metrics(y_true, y_pred, y_prob=None) -> dict:
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred)),
        "recall": float(recall_score(y_true, y_pred)),
        "f1": float(f1_score(y_true, y_pred)),
        "confusion": confusion_matrix(y_true, y_pred).tolist(),
    }


def explain_linear(model: Pipeline, tokens: list[str], top: int = 12) -> list[dict]:
    """Per-term contribution (tf-idf weight x coefficient) for one document."""
    vec, clf = model.named_steps["tfidf"], model.named_steps["clf"]
    x = vec.transform([" ".join(tokens)])
    names = vec.get_feature_names_out()
    coef = clf.coef_[0]
    contrib = [(names[j], float(x[0, j] * coef[j])) for j in x.nonzero()[1]]
    contrib.sort(key=lambda t: -abs(t[1]))
    return [{"term": t, "weight": w} for t, w in contrib[:top]]


def explain_nb(model: Pipeline, tokens: list[str], top: int = 12) -> list[dict]:
    """Log-likelihood ratio log P(w|pos)/P(w|neg) for every term the review contains."""
    vec, clf = model.named_steps["bow"], model.named_steps["clf"]
    x = vec.transform([" ".join(tokens)])
    names = vec.get_feature_names_out()
    llr = clf.feature_log_prob_[1] - clf.feature_log_prob_[0]
    contrib = [(names[j], float(llr[j] * x[0, j])) for j in x.nonzero()[1]]
    contrib.sort(key=lambda t: -abs(t[1]))
    return [{"term": t, "weight": w} for t, w in contrib[:top]]


def top_features(model: Pipeline, k: int = 20) -> dict:
    step = "tfidf" if "tfidf" in model.named_steps else "bow"
    names = model.named_steps[step].get_feature_names_out()
    clf = model.named_steps["clf"]
    w = clf.coef_[0] if hasattr(clf, "coef_") else clf.feature_log_prob_[1] - clf.feature_log_prob_[0]
    order = np.argsort(w)
    return {
        "positive": [{"term": names[i], "weight": float(w[i])} for i in order[::-1][:k]],
        "negative": [{"term": names[i], "weight": float(w[i])} for i in order[:k]],
    }


# ------------------------------------------------------------- rule-based (VADER)
class Vader:
    """Lexicon + rules (negation, intensifiers, punctuation) - the rule-based NLP approach."""

    def __init__(self):
        from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

        self.sia = SentimentIntensityAnalyzer()

    def score(self, text: str) -> float:
        return self.sia.polarity_scores(text)["compound"]

    def predict_proba(self, texts: list[str]) -> np.ndarray:
        s = np.array([self.score(t) for t in texts])
        p = (s + 1) / 2
        return np.column_stack([1 - p, p])
