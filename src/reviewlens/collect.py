"""Phase 1 - data collection (course 1.2): CSV loading, a polite scraper and SQLite storage."""

from __future__ import annotations

import io
import sqlite3
import urllib.robotparser
from contextlib import closing
from urllib.parse import urljoin, urlparse

import pandas as pd
import requests
from bs4 import BeautifulSoup

from . import config

USER_AGENT = "ReviewLensBot/1.0 (educational text-mining project)"
TEXT_COLUMNS = ("review", "text", "review_text", "reviewtext", "content", "body", "comment", "summary")
LABEL_COLUMNS = ("sentiment", "label", "polarity", "class")
RATING_COLUMNS = ("rating", "stars", "score", "overall", "star_rating")


# --------------------------------------------------------------------------- CSV
def _pick(columns: list[str], candidates: tuple[str, ...]) -> str | None:
    lowered = {c.lower().strip(): c for c in columns}
    for cand in candidates:
        if cand in lowered:
            return lowered[cand]
    return None


def normalise_frame(df: pd.DataFrame, source: str) -> pd.DataFrame:
    """Map an arbitrary review CSV onto the corpus schema: text, label, rating, source."""
    text_col = _pick(list(df.columns), TEXT_COLUMNS)
    if text_col is None:
        # fall back to the column with the longest average string
        obj = [c for c in df.columns if df[c].dtype == object]
        if not obj:
            raise ValueError("No text column found in CSV")
        text_col = max(obj, key=lambda c: df[c].astype(str).str.len().mean())
    out = pd.DataFrame({"text": df[text_col].astype(str)})

    label_col = _pick(list(df.columns), LABEL_COLUMNS)
    rating_col = _pick(list(df.columns), RATING_COLUMNS)
    out["rating"] = pd.to_numeric(df[rating_col], errors="coerce") if rating_col else None
    if label_col:
        lab = df[label_col].astype(str).str.lower().str.strip()
        out["label"] = lab.map({"positive": 1, "pos": 1, "1": 1, "negative": 0, "neg": 0, "0": 0})
    elif rating_col:
        # star ratings give free labels: 4-5 positive, 1-2 negative, 3 neutral (dropped from training)
        out["label"] = out["rating"].map(lambda r: 1 if r >= 4 else (0 if r <= 2 else None))
    else:
        out["label"] = None
    out["source"] = source
    out = out[out["text"].str.strip().str.len() > 0]
    return out.reset_index(drop=True)


def load_csv(path_or_bytes, source: str = "csv") -> pd.DataFrame:
    if isinstance(path_or_bytes, (bytes, bytearray)):
        df = pd.read_csv(io.BytesIO(path_or_bytes))
    else:
        df = pd.read_csv(path_or_bytes)
    return normalise_frame(df, source)


def download_imdb(force: bool = False) -> str:
    """Fetch the IMDB 50k dataset (labelled, balanced) once."""
    if config.IMDB_CSV.exists() and not force:
        return str(config.IMDB_CSV)
    resp = requests.get(config.IMDB_URL, timeout=120, headers={"User-Agent": USER_AGENT})
    resp.raise_for_status()
    config.IMDB_CSV.write_bytes(resp.content)
    return str(config.IMDB_CSV)


# ----------------------------------------------------------------------- scraper
def robots_allows(url: str) -> bool:
    parts = urlparse(url)
    rp = urllib.robotparser.RobotFileParser()
    try:
        resp = requests.get(
            urljoin(f"{parts.scheme}://{parts.netloc}", "/robots.txt"),
            timeout=10,
            headers={"User-Agent": USER_AGENT},
        )
        if resp.status_code >= 400:
            return True  # no robots.txt -> allowed
        rp.parse(resp.text.splitlines())
    except requests.RequestException:
        return True
    return rp.can_fetch(USER_AGENT, url)


def extract_reviews(html: str, selector: str | None = None, min_chars: int = 40) -> list[str]:
    """BeautifulSoup extraction: a CSS selector if given, otherwise review-like blocks, then <p>."""
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "nav", "footer", "header"]):
        tag.decompose()
    nodes = soup.select(selector) if selector else []
    if not nodes:
        nodes = soup.select(
            "[class*=review] p, [class*=review-text], [class*=reviewText], [data-hook=review-body], "
            "[itemprop=reviewBody], [class*=comment] p"
        )
    if not nodes:
        nodes = soup.find_all("p")
    seen, texts = set(), []
    for n in nodes:
        t = " ".join(n.get_text(" ", strip=True).split())
        if len(t) >= min_chars and t not in seen:
            seen.add(t)
            texts.append(t)
    return texts


def scrape(url: str, selector: str | None = None, max_items: int = 500) -> dict:
    if urlparse(url).scheme not in ("http", "https"):
        raise ValueError("URL must start with http:// or https://")
    if not robots_allows(url):
        raise PermissionError("robots.txt disallows fetching this page")
    resp = requests.get(url, timeout=20, headers={"User-Agent": USER_AGENT})
    resp.raise_for_status()
    texts = extract_reviews(resp.text, selector)[:max_items]
    return {"url": url, "status": resp.status_code, "count": len(texts), "texts": texts}


# ------------------------------------------------------------------------ SQLite
SCHEMA = """
CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY,
    text TEXT NOT NULL,
    clean TEXT,
    tokens TEXT,
    label INTEGER,
    rating REAL,
    source TEXT,
    split TEXT
);
CREATE INDEX IF NOT EXISTS idx_reviews_split ON reviews(split);
"""


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(config.DB_PATH)
    con.executescript(SCHEMA)
    return con


def store_corpus(df: pd.DataFrame) -> int:
    cols = ["id", "text", "clean", "tokens", "label", "rating", "source", "split"]
    with closing(connect()) as con:
        con.execute("DELETE FROM reviews")
        df[cols].to_sql("reviews", con, if_exists="append", index=False)
        con.commit()
        return con.execute("SELECT COUNT(*) FROM reviews").fetchone()[0]


def read_corpus(columns: str = "*", where: str = "", params: list | None = None) -> pd.DataFrame:
    with closing(connect()) as con:
        return pd.read_sql_query(f"SELECT {columns} FROM reviews {where}", con, params=params)
