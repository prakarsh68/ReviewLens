"""Evaluation helpers: model comparison and error analysis (Phase 4 / Phase 9)."""

from __future__ import annotations

import re

NEGATION_RE = re.compile(r"\b(not|no|never|n't|nothing|nobody|neither|nor|hardly)\b", re.I)
CONTRAST_RE = re.compile(r"\b(but|however|although|though|yet|despite|whereas)\b", re.I)
SARCASM_RE = re.compile(
    r"\b(yeah right|oh great|oh joy|what a (?:treat|joy)|thanks a lot|just what i needed|"
    r"brilliant\.{2,}|so-called|masterpiece\?|genius\?|wow\.)|\"(?:great|brilliant|masterpiece|funny)\"",
    re.I,
)


def error_category(text: str) -> list[str]:
    cats = []
    if SARCASM_RE.search(text):
        cats.append("sarcasm")
    if len(CONTRAST_RE.findall(text)) >= 2:
        cats.append("mixed")
    if len(NEGATION_RE.findall(text)) >= 4:
        cats.append("negation")
    return cats or ["other"]


def error_analysis(texts, y_true, y_pred, y_prob, per_cat: int = 3) -> dict:
    errors = [(t, yt, yp, pr) for t, yt, yp, pr in zip(texts, y_true, y_pred, y_prob, strict=False) if yt != yp]
    counts: dict[str, int] = {}
    examples: dict[str, list] = {}
    for t, yt, yp, pr in errors:
        for c in error_category(t):
            counts[c] = counts.get(c, 0) + 1
            bucket = examples.setdefault(c, [])
            if len(bucket) < per_cat and 150 < len(t) < 900:
                bucket.append({
                    "text": t, "true": int(yt), "pred": int(yp),
                    "confidence": float(pr if yp == 1 else 1 - pr),
                })
    return {"n_errors": len(errors), "n_total": len(texts), "counts": counts, "examples": examples}
