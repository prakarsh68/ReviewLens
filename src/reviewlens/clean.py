"""Phase 1 - regex cleaning and PII masking (course 1.3: string manipulation, regex)."""

from __future__ import annotations

import html
import re
from dataclasses import dataclass

# Metacharacters + groups. Each pattern is compiled once.
URL_RE = re.compile(r"(?:https?://|www\.)[^\s<>\"']+", re.IGNORECASE)
EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b")
# Groups: (country)(area)(prefix)(line). The last 4 digits are kept, the rest masked.
PHONE_RE = re.compile(
    r"(?<!\w)(\+?\d{1,3}[\s.-]?)?(\(?\d{3}\)?[\s.-]?)(\d{3}[\s.-]?)(\d{4})(?!\w)"
)
HTML_TAG_RE = re.compile(r"<[^>]+>")
BR_RE = re.compile(r"<br\s*/?>", re.IGNORECASE)
REPEAT_PUNCT_RE = re.compile(r"([!?.])\1{2,}")
WHITESPACE_RE = re.compile(r"\s+")


@dataclass
class Entity:
    kind: str
    value: str
    start: int
    end: int


def mask_phone(match: re.Match) -> str:
    """Use groups to keep only the last four digits: (555) 123-4567 -> [PHONE ***-4567]."""
    return f"[PHONE ***-{match.group(4)}]"


def find_entities(text: str) -> list[Entity]:
    found: list[Entity] = []
    for kind, pattern in (("url", URL_RE), ("email", EMAIL_RE), ("phone", PHONE_RE)):
        for m in pattern.finditer(text):
            if kind == "phone" and any(e.start <= m.start() < e.end for e in found):
                continue
            found.append(Entity(kind, m.group(0), m.start(), m.end()))
    return sorted(found, key=lambda e: e.start)


def strip_html(text: str) -> str:
    text = BR_RE.sub(" ", text)
    text = HTML_TAG_RE.sub(" ", text)
    return html.unescape(text)


def clean_text(text: str, mask: bool = True) -> str:
    """Raw review -> clean review. Order matters: HTML first, then PII, then whitespace."""
    if not isinstance(text, str):
        return ""
    text = strip_html(text)
    if mask:
        text = URL_RE.sub("[URL]", text)
        text = EMAIL_RE.sub("[EMAIL]", text)
        text = PHONE_RE.sub(mask_phone, text)
    text = REPEAT_PUNCT_RE.sub(r"\1\1", text)
    return WHITESPACE_RE.sub(" ", text).strip()


def clean_report(text: str) -> dict:
    """Everything the Cleaner view shows: raw vs clean text and what was masked."""
    no_html = strip_html(text)
    entities = find_entities(no_html)
    return {
        "raw": text,
        "cleaned": clean_text(text),
        "html_tags_removed": len(HTML_TAG_RE.findall(text)),
        "entities": [e.__dict__ for e in entities],
        "chars_before": len(text),
        "chars_after": len(clean_text(text)),
    }
