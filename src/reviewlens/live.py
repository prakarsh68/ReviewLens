"""Live review intelligence: search a movie and analyse what people are saying about it right now.

Sources (all legal, public APIs, no scraping of sites that forbid it):
  * TMDB (themoviedb.org)  - movie search, details and user reviews        (free key: TMDB_API_KEY)
  * OMDb (omdbapi.com)     - IMDb / Rotten Tomatoes / Metacritic scores     (free key: OMDB_API_KEY)
  * Wikipedia              - the film's critical-response section          (no key)

Every fetched review goes through the same cleaning + preprocessing pipeline as the training corpus and is
scored by the trained sentiment model. On top of that the report adds sentence-level aspect sentiment
(acting, story, visuals, ...), a positive / mixed / negative split and a per-source breakdown.
"""

from __future__ import annotations

import json
import re
import sqlite3
import time
from collections import Counter
from collections.abc import Callable
from contextlib import closing
from dataclasses import asdict, dataclass, field
from datetime import datetime

import requests
from bs4 import BeautifulSoup

from . import config, preprocess
from .clean import clean_text

USER_AGENT = "ReviewLens/1.0 (educational review-analysis project)"
TMDB_API = "https://api.themoviedb.org/3"
TMDB_IMG = "https://image.tmdb.org/t/p"
OMDB_API = "https://www.omdbapi.com/"
WIKI_API = "https://en.wikipedia.org/w/api.php"
WIKI_REST = "https://en.wikipedia.org/api/rest_v1"

MAX_TMDB_PAGES = 5  # 20 reviews per page


class LiveError(RuntimeError):
    pass


# ------------------------------------------------------------------------------ HTTP
_session: requests.Session | None = None


class FixtureSession:
    """Serves recorded API responses from a folder: used by the tests and for offline demos
    (set REVIEWLENS_LIVE_FIXTURES=tests/fixtures/live). Only the fictional sample film exists there."""

    def __init__(self, folder):
        from pathlib import Path

        self.folder = Path(folder)

    @staticmethod
    def _key(url: str, params: dict) -> str:
        """What makes a request specific: the TMDB movie id, the IMDb id or the Wikipedia query/page."""
        m = re.search(r"/movie/(\d+)", url)
        if m:
            return m.group(1)
        if params.get("i"):
            return params["i"]
        text = str(params.get("srsearch") or params.get("page") or "")
        return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")

    def _name(self, url: str, params: dict) -> str:
        if "themoviedb" in url:
            if "/trending/" in url:
                return "tmdb_trending.json"
            if "/search/" in url:
                return "tmdb_search.json"
            if "/discover/" in url:
                return "tmdb_discover.json"
            if url.endswith("/recommendations"):
                return "tmdb_recommendations.json"
            if url.endswith("/reviews"):
                return f"tmdb_reviews_{params.get('page', 1)}.json"
            return "tmdb_details.json"
        if "omdbapi" in url:
            return "omdb.json"
        if "/page/summary/" in url:
            return "wiki_summary.json"
        if params.get("list") == "search":
            return "wiki_search.json"
        return "wiki_sections.json" if params.get("prop") == "sections" else "wiki_section_text.json"

    def get(self, url, params=None, headers=None, timeout=None):
        params = params or {}
        name = self._name(url, params)
        key = self._key(url, params)
        specific = self.folder / name.replace(".json", f"__{key}.json")
        path = specific if key and specific.exists() else self.folder / name

        class Resp:
            status_code = 200 if path.exists() else 404

            @staticmethod
            def json():
                return json.loads(path.read_text(encoding="utf-8"))

        return Resp()


def http():
    global _session
    if _session is None and config.LIVE_FIXTURES:
        _session = FixtureSession(config.LIVE_FIXTURES)
    if _session is None:
        _session = requests.Session()
        _session.headers["User-Agent"] = USER_AGENT
    return _session


def _get(url: str, params: dict | None = None, headers: dict | None = None) -> dict:
    try:
        resp = http().get(url, params=params, headers=headers, timeout=12)
    except requests.RequestException as exc:
        raise LiveError(f"could not reach {url.split('/')[2]}: {exc.__class__.__name__}") from exc
    if resp.status_code == 401:
        raise LiveError("API key rejected (401). Check the key in your .env file")
    if resp.status_code == 404:
        raise LiveError("not found")
    if resp.status_code >= 400:
        raise LiveError(f"{url.split('/')[2]} answered HTTP {resp.status_code}")
    return resp.json()


def status() -> dict:
    return {
        "demo": bool(config.LIVE_FIXTURES),
        "tmdb": bool(config.TMDB_API_KEY),
        "omdb": bool(config.OMDB_API_KEY),
        "wikipedia": True,
    }


# ---------------------------------------------------------------------------- cache
def _cache_con() -> sqlite3.Connection:
    con = sqlite3.connect(config.DB_PATH)
    con.executescript(
        """
        CREATE TABLE IF NOT EXISTS live_cache (key TEXT PRIMARY KEY, payload TEXT, ts REAL);
        CREATE TABLE IF NOT EXISTS live_reviews (
            uid TEXT PRIMARY KEY, movie TEXT, source TEXT, author TEXT, text TEXT,
            rating REAL, url TEXT, created TEXT, fetched REAL
        );
        """
    )
    return con


def cached(key: str, ttl_hours: float, fn: Callable[[], dict], refresh: bool = False) -> dict:
    with closing(_cache_con()) as con:
        if not refresh:
            row = con.execute("SELECT payload, ts FROM live_cache WHERE key = ?", (key,)).fetchone()
            if row and time.time() - row[1] < ttl_hours * 3600:
                out = json.loads(row[0])
                out["cached"] = True
                return out
        out = fn()
        if not out.pop("_no_cache", False):  # a result spoiled by a failing source is not kept
            con.execute("INSERT OR REPLACE INTO live_cache VALUES (?, ?, ?)", (key, json.dumps(out), time.time()))
            con.commit()
        out["cached"] = False
        return out


def store_reviews(movie: str, reviews: list[Review]) -> None:
    """Keep every fetched review: the live corpus grows as people search (raw corpus table, Phase 1)."""
    with closing(_cache_con()) as con:
        con.executemany(
            "INSERT OR REPLACE INTO live_reviews VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [(r.uid, movie, r.source, r.author, r.text, r.rating, r.url, r.created, time.time()) for r in reviews],
        )
        con.commit()


# --------------------------------------------------------------------------- models
@dataclass
class Review:
    uid: str
    source: str
    text: str
    author: str = ""
    rating: float | None = None  # normalised to 0-10
    url: str = ""
    created: str = ""
    kind: str = "user"  # user | critic
    extra: dict = field(default_factory=dict)


# ----------------------------------------------------------------------------- TMDB
def _tmdb(path: str, **params) -> dict:
    key = config.TMDB_API_KEY
    if not key:
        raise LiveError("TMDB_API_KEY is not set")
    headers = None
    if key.startswith("eyJ"):  # v4 read-access token
        headers = {"Authorization": f"Bearer {key}", "accept": "application/json"}
    else:
        params["api_key"] = key
    return _get(f"{TMDB_API}{path}", params, headers)


def _img(path: str | None, size: str) -> str | None:
    return f"{TMDB_IMG}/{size}{path}" if path else None


def _year(date: str | None) -> str:
    return (date or "")[:4]


def tmdb_search(query: str) -> list[dict]:
    data = _tmdb("/search/movie", query=query, include_adult="false", page=1)
    out = []
    for m in data.get("results", [])[:10]:
        out.append({
            "id": f"tmdb:{m['id']}",
            "title": m.get("title") or m.get("original_title"),
            "year": _year(m.get("release_date")),
            "overview": m.get("overview", ""),
            "poster": _img(m.get("poster_path"), "w185"),
            "rating": m.get("vote_average"),
            "votes": m.get("vote_count"),
            "popularity": m.get("popularity", 0),
        })
    return out


def tmdb_trending() -> list[dict]:
    data = _tmdb("/trending/movie/week")
    return [{
        "id": f"tmdb:{m['id']}",
        "title": m.get("title") or m.get("original_title"),
        "year": _year(m.get("release_date")),
        "overview": m.get("overview", ""),
        "poster": _img(m.get("poster_path"), "w342"),
        "backdrop": _img(m.get("backdrop_path"), "w780"),
        "rating": m.get("vote_average"),
        "votes": m.get("vote_count"),
    } for m in data.get("results", [])[:18]]


def _card(m: dict) -> dict:
    return {
        "id": f"tmdb:{m['id']}",
        "title": m.get("title") or m.get("original_title"),
        "year": _year(m.get("release_date")),
        "overview": m.get("overview", ""),
        "poster": _img(m.get("poster_path"), "w342"),
        "rating": m.get("vote_average"),
        "votes": m.get("vote_count"),
        "genre_ids": m.get("genre_ids", []),
    }


def tmdb_recommendations(tmdb_id: str) -> list[dict]:
    data = _tmdb(f"/movie/{tmdb_id}/recommendations", page=1)
    return [_card(m) for m in data.get("results", [])][:16]


def tmdb_discover(genres: str) -> list[dict]:
    """Popular, well-rated films in any of the given TMDB genres ('35|10751' means comedy OR family)."""
    data = _tmdb("/discover/movie", with_genres=genres, sort_by="popularity.desc", include_adult="false",
                 **{"vote_count.gte": 600, "vote_average.gte": 6.3}, page=1)
    return [_card(m) for m in data.get("results", [])][:18]


def tmdb_details(tmdb_id: str) -> dict:
    m = _tmdb(f"/movie/{tmdb_id}", append_to_response="credits")
    crew = (m.get("credits") or {}).get("crew", [])
    cast = (m.get("credits") or {}).get("cast", [])
    return {
        "title": m.get("title"),
        "year": _year(m.get("release_date")),
        "release_date": m.get("release_date"),
        "tagline": m.get("tagline") or "",
        "overview": m.get("overview") or "",
        "genres": [g["name"] for g in m.get("genres", [])],
        "runtime": m.get("runtime"),
        "poster": _img(m.get("poster_path"), "w342"),
        "backdrop": _img(m.get("backdrop_path"), "w1280"),
        "directors": [c["name"] for c in crew if c.get("job") == "Director"],
        "cast": [c["name"] for c in cast[:6]],
        "imdb_id": m.get("imdb_id"),
        "tmdb_rating": m.get("vote_average"),
        "tmdb_votes": m.get("vote_count"),
        "tmdb_url": f"https://www.themoviedb.org/movie/{tmdb_id}",
    }


_MD_RE = re.compile(r"(\*\*|__|\*|_|~~|#+\s|>\s)")


def tmdb_reviews(tmdb_id: str, max_pages: int = MAX_TMDB_PAGES) -> list[Review]:
    reviews: list[Review] = []
    page, total = 1, 1
    while page <= min(total, max_pages):
        data = _tmdb(f"/movie/{tmdb_id}/reviews", page=page)
        total = data.get("total_pages", 1) or 1
        for r in data.get("results", []):
            details = r.get("author_details") or {}
            text = _MD_RE.sub("", r.get("content", ""))
            reviews.append(Review(
                uid=f"tmdb:{r.get('id')}", source="TMDB", text=text,
                author=r.get("author") or details.get("username") or "anonymous",
                rating=details.get("rating"), url=r.get("url", ""),
                created=(r.get("created_at") or "")[:10], kind="user",
            ))
        page += 1
    return reviews


# ----------------------------------------------------------------------------- OMDb
def omdb_scores(imdb_id: str) -> dict:
    if not config.OMDB_API_KEY:
        raise LiveError("OMDB_API_KEY is not set")
    d = _get(OMDB_API, {"i": imdb_id, "apikey": config.OMDB_API_KEY})
    if d.get("Response") == "False":
        raise LiveError(d.get("Error", "OMDb lookup failed"))
    scores = []
    for r in d.get("Ratings", []):
        src, val = r.get("Source", ""), r.get("Value", "")
        scores.append({"source": src, "value": val, "normalised": _normalise_score(val)})
    return {
        "scores": scores,
        "imdb_votes": d.get("imdbVotes"),
        "rated": d.get("Rated"),
        "awards": d.get("Awards") if d.get("Awards") not in (None, "N/A") else None,
        "box_office": d.get("BoxOffice") if d.get("BoxOffice") not in (None, "N/A") else None,
        "imdb_url": f"https://www.imdb.com/title/{imdb_id}/",
    }


def _normalise_score(value: str) -> float | None:
    """'8.8/10' -> 88, '87%' -> 87, '74/100' -> 74."""
    try:
        if value.endswith("%"):
            return float(value[:-1])
        num, den = value.split("/")
        return round(float(num) / float(den) * 100, 1)
    except (ValueError, ZeroDivisionError):
        return None


# ------------------------------------------------------------------------ Wikipedia
_SECTION_RE = re.compile(r"critical (response|reception)|^reception$|critics", re.I)
_REF_RE = re.compile(r"\[\d+\]|\[citation needed\]|\[[a-z]\]")


def _wiki(params: dict) -> dict:
    return _get(WIKI_API, {**params, "format": "json", "formatversion": 2})


def wiki_find_page(title: str, year: str = "") -> str | None:
    hits = _wiki({"action": "query", "list": "search", "srsearch": f"{title} {year} film", "srlimit": 6})
    results = [h["title"] for h in hits.get("query", {}).get("search", [])]
    t = title.lower()
    for cand in results:  # prefer "Title (2010 film)" / "Title (film)" / exact title
        c = cand.lower()
        if c.startswith(t) and ("film" in c or c == t or (year and year in c)):
            return cand
    return results[0] if results else None


def wiki_search(query: str) -> list[dict]:
    hits = _wiki({"action": "query", "list": "search", "srsearch": f"{query} film", "srlimit": 8})
    out = []
    for h in hits.get("query", {}).get("search", []):
        snippet = BeautifulSoup(h.get("snippet", ""), "html.parser").get_text()
        if "film" not in (h["title"] + snippet).lower():
            continue
        m = re.search(r"\((\d{4})", h["title"])
        out.append({"id": f"wiki:{h['title']}", "title": re.sub(r"\s*\(.*\)$", "", h["title"]),
                    "year": m.group(1) if m else "", "overview": snippet, "poster": None,
                    "rating": None, "votes": None, "popularity": 0})
    return out


def wiki_summary(page: str) -> dict:
    d = _get(f"{WIKI_REST}/page/summary/{requests.utils.quote(page.replace(' ', '_'), safe='')}")
    return {
        "title": re.sub(r"\s*\(.*\)$", "", d.get("title", page)),
        "overview": d.get("extract", ""),
        "poster": (d.get("thumbnail") or {}).get("source"),
        "wiki_url": (d.get("content_urls") or {}).get("desktop", {}).get("page"),
    }


def wiki_critics(page: str) -> tuple[list[Review], str | None]:
    """Paragraphs of the film's critical-response section, one 'critic' review each."""
    sections = _wiki({"action": "parse", "page": page, "prop": "sections", "redirects": 1})
    secs = sections.get("parse", {}).get("sections", [])
    target = None
    for s in secs:
        if _SECTION_RE.search(s.get("line", "")):
            target = s
            if "critical" in s.get("line", "").lower():
                break
    if not target:
        return [], None
    html = _wiki({"action": "parse", "page": page, "prop": "text", "section": target["index"], "redirects": 1})
    soup = BeautifulSoup(html.get("parse", {}).get("text", ""), "html.parser")
    for tag in soup.select("sup, .mw-editsection, table, style, .reflist, .hatnote"):
        tag.decompose()
    url = f"https://en.wikipedia.org/wiki/{page.replace(' ', '_')}#{target.get('anchor', '')}"
    reviews = []
    for i, p in enumerate(soup.find_all("p")):
        text = _REF_RE.sub("", " ".join(p.get_text(" ", strip=True).split()))
        text = re.sub(r"\s+([.,;:])", r"\1", text)
        if len(text) > 80:
            reviews.append(Review(uid=f"wiki:{page}:{i}", source="Wikipedia", text=text,
                                  author="Critics' consensus", url=url, kind="critic"))
    return reviews, url


# ------------------------------------------------------------------------- spoilers
_SPOILER_SAFE = re.compile(r"spoiler[- ]?free|\b(no|without|zero|avoid(ing)?|won'?t|will not|not|never)\W+(\w+\W+){0,2}spoil",
                           re.I)
_SPOILER_FLAG = re.compile(r"\bspoil(er|ers|ing)?\b", re.I)
_REVEAL = re.compile(
    r"\b(turns? out (that|to be)|the (big |final )?twist (is|was)|it(?:'s| is) revealed|is revealed (to|that|as)|"
    r"reveals? (that|himself|herself|themselves)|was (dead|dreaming|a ghost) all along|"
    r"(he|she|they|who|everyone) (dies|die|died)|gets? killed|(is|was) killed (off|by)|kills? (him|her|them|off)|"
    r"(is|was) (really|secretly|actually) (the|his|her|their|a)|in the (final|last) scene|the ending (is|reveals|shows) that)\b",
    re.I,
)


def is_spoiler_sentence(sentence: str) -> bool:
    return bool(_REVEAL.search(sentence))


def is_spoiler(text: str) -> bool:
    """A review is flagged when it warns about spoilers itself, or gives away a plot reveal."""
    flagged = bool(_SPOILER_FLAG.search(text)) and not _SPOILER_SAFE.search(text)
    return flagged or bool(_REVEAL.search(text))


# ------------------------------------------------------------------------- analysis
ASPECTS: dict[str, list[str]] = {
    "Acting": ["acting", "actor", "actress", "performance", "cast", "portrayal", "perform", "role"],
    "Story": ["story", "plot", "script", "writing", "narrative", "screenplay", "twist", "dialogue"],
    "Characters": ["character", "protagonist", "villain", "hero", "chemistry"],
    "Direction": ["direction", "director", "directing", "filmmaking"],
    "Visuals": ["visual", "cinematography", "effect", "cgi", "shot", "camera", "imagery", "animation"],
    "Music & sound": ["music", "score", "soundtrack", "sound", "song"],
    "Pacing": ["pace", "pacing", "slow", "runtime", "length", "drag", "rushed"],
    "Humour": ["funny", "humor", "humour", "joke", "laugh", "comedic"],
    "Ending": ["ending", "finale", "conclusion", "climax"],
}
_ASPECT_INDEX = {w: a for a, ws in ASPECTS.items() for w in ws}

PredictFn = Callable[[list[str]], list[float]]  # token strings -> P(positive)
TopicFn = Callable[[list[str]], list[str | None]]  # token strings -> dominant topic name


def _label(p: float, lo: float = 0.35, hi: float = 0.65) -> str:
    return "positive" if p >= hi else "negative" if p <= lo else "mixed"


def analyse(reviews: list[Review], predict: PredictFn, topics: TopicFn | None = None) -> dict:
    """Score every review and every sentence; aggregate by source, aspect and keyword."""
    reviews = [r for r in reviews if len(r.text.strip()) > 20]
    if not reviews:
        return {"n": 0, "reviews": [], "sources": [], "aspects": [], "split": {}, "keywords": {}}

    cleans = [clean_text(r.text) for r in reviews]
    tokens = [" ".join(preprocess.preprocess(c)) for c in cleans]
    probs = predict(tokens)
    topic_names = topics(tokens) if topics else [None] * len(reviews)

    # sentence level: aspects + mixed detection
    spoilers = [is_spoiler(r.text) for r in reviews]
    sent_rows = []  # (review_idx, sentence, aspects)
    for i, c in enumerate(cleans):
        for s in preprocess.sentences(c):
            if len(s) < 25:
                continue
            words = {preprocess.lemma(w) for w in preprocess.word_tokens(s)}
            asp = {_ASPECT_INDEX[w] for w in words if w in _ASPECT_INDEX}
            sent_rows.append((i, s, asp))
    sent_probs = predict([" ".join(preprocess.preprocess(s)) for _, s, _ in sent_rows]) if sent_rows else []

    per_review_sents: dict[int, list[float]] = {}
    aspect_hits: dict[str, list[tuple[float, str, int]]] = {a: [] for a in ASPECTS}
    safe: set[str] = set()  # sentences that can be quoted without spoiling anything
    for (i, s, asp), p in zip(sent_rows, sent_probs, strict=True):
        per_review_sents.setdefault(i, []).append(p)
        if not spoilers[i] and not is_spoiler_sentence(s):
            safe.add(s)
        for a in asp:
            aspect_hits[a].append((p, s, i))

    rows = []
    for i, (r, p) in enumerate(zip(reviews, probs, strict=True)):
        sp = per_review_sents.get(i, [])
        strong_pos = sum(x >= 0.7 for x in sp)
        strong_neg = sum(x <= 0.3 for x in sp)
        kind = _label(p)
        # praises some things and criticises others -> mixed, whatever the overall score says
        if kind != "mixed" and len(sp) >= 3 and min(strong_pos, strong_neg) >= max(1, 0.25 * len(sp)):
            kind = "mixed"
        agrees = None
        if r.rating is not None:
            agrees = (r.rating >= 6) == (p >= 0.5)
        rows.append({
            **{k: v for k, v in asdict(r).items() if k != "extra"},
            "text": cleans[i], "positive": float(p), "type": kind, "topic": topic_names[i],
            "words": len(cleans[i].split()), "rating_agrees": agrees, "spoiler": spoilers[i],
        })

    split = Counter(r["type"] for r in rows)
    n = len(rows)

    sources = []
    for src in dict.fromkeys(r["source"] for r in rows):
        rs = [r for r in rows if r["source"] == src]
        rated = [r["rating"] for r in rs if r["rating"] is not None]
        sources.append({
            "source": src, "kind": rs[0]["kind"], "count": len(rs),
            "positive_share": sum(r["positive"] >= 0.5 for r in rs) / len(rs),
            "avg_positive": sum(r["positive"] for r in rs) / len(rs),
            "avg_rating": sum(rated) / len(rated) if rated else None,
            "split": dict(Counter(r["type"] for r in rs)),
        })

    aspects = []
    for a, hits in aspect_hits.items():
        if not hits:
            continue
        pos = [h for h in hits if h[0] >= 0.6]
        neg = [h for h in hits if h[0] <= 0.4]
        quotable = [h for h in hits if h[1] in safe] or hits
        best = max(quotable, key=lambda h: h[0])
        worst = min(quotable, key=lambda h: h[0])
        by_kind = {k: [h[0] for h in hits if reviews[h[2]].kind == k] for k in ("critic", "user")}
        aspects.append({
            "aspect": a, "mentions": len(hits), "reviews": len({h[2] for h in hits}),
            "positive": len(pos), "negative": len(neg), "neutral": len(hits) - len(pos) - len(neg),
            "score": sum(h[0] for h in hits) / len(hits),
            "critic_score": sum(by_kind["critic"]) / len(by_kind["critic"]) if by_kind["critic"] else None,
            "audience_score": sum(by_kind["user"]) / len(by_kind["user"]) if by_kind["user"] else None,
            "praise": best[1] if best[0] >= 0.6 else None,
            "criticism": worst[1] if worst[0] <= 0.4 else None,
        })
    aspects.sort(key=lambda a: -a["mentions"])

    kw_pos, kw_neg, kw_all = Counter(), Counter(), Counter()
    for t, p in zip(tokens, probs, strict=True):
        words = [w for w in t.split() if len(w) > 2 and w not in preprocess.NEGATIONS]
        kw_all.update(set(words))
        (kw_pos if p >= 0.5 else kw_neg).update(set(words))

    def top(counter: Counter, k: int = 14) -> list[dict]:
        return [{"term": w, "count": c} for w, c in counter.most_common(k) if c > 1 or n < 6]

    timeline = Counter(r["created"][:4] for r in rows if r["created"])
    rated_rows = [r for r in rows if r["rating_agrees"] is not None]

    score = round(100 * sum(r["positive"] for r in rows) / n)
    return {
        "n": n,
        "verdict": verdict(score),
        "summary": summarise(score, aspects),
        "positive_share": sum(r["positive"] >= 0.5 for r in rows) / n,
        "score": score,
        "split": {k: split.get(k, 0) for k in ("positive", "mixed", "negative")},
        "sources": sources,
        "aspects": aspects,
        "keywords": {"all": top(kw_all, 40), "positive": top(kw_pos), "negative": top(kw_neg)},
        "topics": [{"topic": t, "count": c} for t, c in Counter(r["topic"] for r in rows if r["topic"]).most_common(6)],
        "timeline": [{"year": y, "count": c} for y, c in sorted(timeline.items())],
        "rating_agreement": (sum(r["rating_agrees"] for r in rated_rows) / len(rated_rows)) if rated_rows else None,
        "n_rated": len(rated_rows),
        "avg_words": sum(r["words"] for r in rows) / n,
        "spoilers": sum(spoilers),
        "reviews": sorted(rows, key=lambda r: -r["words"]),
    }


def verdict(score: int) -> str:
    """One word for the overall mood of the reviews."""
    if score >= 75:
        return "Loved"
    if score >= 60:
        return "Liked"
    if score >= 45:
        return "Mixed"
    if score >= 30:
        return "Disliked"
    return "Panned"


def _join(names: list[str]) -> str:
    names = [x.lower() for x in names]
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def summarise(score: int, aspects: list[dict]) -> str:
    """A plain-English summary built from the overall score and the aspect results."""
    mood = {"Loved": "Reviewers love this film", "Liked": "Reviewers mostly like this film",
            "Mixed": "Opinion on this film is split", "Disliked": "Reviewers mostly dislike this film",
            "Panned": "Reviewers strongly dislike this film"}[verdict(score)]
    talked = [a for a in aspects if a["mentions"] >= 2]
    good = [a["aspect"] for a in sorted(talked, key=lambda a: -a["score"]) if a["score"] >= 0.6][:3]
    bad = [a["aspect"] for a in sorted(talked, key=lambda a: a["score"]) if a["score"] <= 0.45][:2]
    parts = [mood + "."]
    if good:
        parts.append(f"The {_join(good)} {'gets' if len(good) == 1 else 'get'} the most praise.")
    if bad:
        parts.append(f"The main complaints are about the {_join(bad)}.")
    return " ".join(parts)


# ---------------------------------------------------------------------------- facade
def search(query: str, refresh: bool = False) -> dict:
    query = query.strip()
    if not query:
        return {"results": [], "source": None}

    def run():
        if config.TMDB_API_KEY:
            res = tmdb_search(query)
            res.sort(key=lambda m: -(m["popularity"] or 0) * (1 + (m["votes"] or 0) / 1000))
            return {"results": res, "source": "TMDB"}
        return {"results": wiki_search(query), "source": "Wikipedia"}

    return cached(f"search:{int(bool(config.TMDB_API_KEY))}:{query.lower()}", 1, run, refresh)


def report(movie_id: str, predict: PredictFn, topics: TopicFn | None = None, refresh: bool = False) -> dict:
    """Fetch every source for one movie (each failure is reported, not fatal) and analyse it."""

    def run():
        movie: dict = {}
        reviews: list[Review] = []
        src_status: dict[str, dict] = {}

        if movie_id.startswith("tmdb:"):
            tid = movie_id.split(":", 1)[1]
            movie = tmdb_details(tid)
            try:
                rs = tmdb_reviews(tid)
                reviews += rs
                src_status["TMDB"] = {"ok": True, "count": len(rs), "url": movie["tmdb_url"] + "/reviews"}
            except LiveError as exc:
                src_status["TMDB"] = {"ok": False, "error": str(exc)}
            if movie.get("imdb_id"):
                try:
                    movie["omdb"] = omdb_scores(movie["imdb_id"])
                    src_status["OMDb"] = {"ok": True, "count": len(movie["omdb"]["scores"]),
                                          "url": movie["omdb"]["imdb_url"]}
                except LiveError as exc:
                    src_status["OMDb"] = {"ok": False, "error": str(exc)}
            page = None
            try:
                page = wiki_find_page(movie["title"], movie.get("year", ""))
            except LiveError as exc:
                src_status["Wikipedia"] = {"ok": False, "error": str(exc)}
        elif movie_id.startswith("wiki:"):
            page = movie_id.split(":", 1)[1]
            movie = wiki_summary(page)
            m = re.search(r"\((\d{4})", page)
            movie["year"] = m.group(1) if m else ""
        else:
            raise LiveError("unknown movie id")

        if page:
            try:
                rs, url = wiki_critics(page)
                reviews += rs
                movie.setdefault("wiki_url", f"https://en.wikipedia.org/wiki/{page.replace(' ', '_')}")
                src_status["Wikipedia"] = {"ok": True, "count": len(rs), "url": url or movie["wiki_url"]}
            except LiveError as exc:
                src_status["Wikipedia"] = {"ok": False, "error": str(exc)}

        store_reviews(movie_id, reviews)
        analysis = analyse(reviews, predict, topics)
        failed = any(not st.get("ok") for st in src_status.values())
        return {
            "_no_cache": failed and analysis["n"] == 0,
            "id": movie_id, "movie": movie, "source_status": src_status,
            "fetched_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
            "analysis": analysis,
            "critics_vs_audience": critics_vs_audience(movie, analysis),
        }

    return cached(f"report:v2:{movie_id}", config.LIVE_CACHE_HOURS, run, refresh)


def _mean(xs: list[float]) -> float | None:
    return sum(xs) / len(xs) if xs else None


def critics_vs_audience(movie: dict, analysis: dict) -> dict | None:
    """Every critic signal and every audience signal on a 0-100 scale, and where the two sides disagree.

    Critics: Rotten Tomatoes, Metacritic and the sentiment of the critics' paragraphs on Wikipedia.
    Audience: IMDb and TMDB user ratings and the sentiment of the user reviews."""
    scores = {s["source"]: s for s in (movie.get("omdb") or {}).get("scores", [])}
    rows = analysis.get("reviews", [])
    text_score = {k: _mean([r["positive"] for r in rows if r["kind"] == k]) for k in ("critic", "user")}
    counts = {k: sum(r["kind"] == k for r in rows) for k in ("critic", "user")}

    critics, audience = [], []
    for src, label in (("Rotten Tomatoes", "Rotten Tomatoes"), ("Metacritic", "Metacritic")):
        if scores.get(src, {}).get("normalised") is not None:
            critics.append({"label": label, "value": round(scores[src]["normalised"]), "display": scores[src]["value"]})
    if text_score["critic"] is not None:
        critics.append({"label": "Critics' reviews", "value": round(100 * text_score["critic"]),
                        "display": f"{counts['critic']} read", "from_text": True})
    imdb = scores.get("Internet Movie Database", {})
    if imdb.get("normalised") is not None:
        audience.append({"label": "IMDb users", "value": round(imdb["normalised"]), "display": imdb["value"]})
    if movie.get("tmdb_rating") and movie.get("tmdb_votes"):
        audience.append({"label": "TMDB users", "value": round(movie["tmdb_rating"] * 10),
                         "display": f"{movie['tmdb_rating']:.1f}/10"})
    if text_score["user"] is not None:
        audience.append({"label": "User reviews", "value": round(100 * text_score["user"]),
                         "display": f"{counts['user']} read", "from_text": True})
    if not critics or not audience:
        return None

    c_avg = round(_mean([x["value"] for x in critics]))
    a_avg = round(_mean([x["value"] for x in audience]))
    gap = c_avg - a_avg
    aspects = [{"aspect": x["aspect"], "critics": round(100 * x["critic_score"]), "audience": round(100 * x["audience_score"])}
               for x in analysis.get("aspects", []) if x.get("critic_score") is not None and x.get("audience_score") is not None]
    aspects.sort(key=lambda x: -abs(x["critics"] - x["audience"]))
    return {"critics": critics, "audience": audience, "critics_avg": c_avg, "audience_avg": a_avg, "gap": gap,
            "headline": disagreement(gap, aspects), "aspects": aspects}


def disagreement(gap: int, aspects: list[dict]) -> str:
    if abs(gap) < 8:
        first = "Critics and audiences broadly agree on this one."
    elif gap > 0:
        first = f"Critics like it more than audiences do ({gap} points higher)."
    else:
        first = f"Audiences like it more than critics do ({-gap} points higher)."
    split = [x for x in aspects if abs(x["critics"] - x["audience"]) >= 20]
    if split:
        x = split[0]
        who = "critics" if x["critics"] > x["audience"] else "audiences"
        first += f" The biggest split is the {x['aspect'].lower()}, which {who} rate higher."
    return first


def _praised(movie_id: str) -> list[str]:
    """The aspects reviewers praise most in a film we have already analysed (from the cache, never fetched)."""
    with closing(_cache_con()) as con:
        row = con.execute("SELECT payload FROM live_cache WHERE key = ?", (f"report:v2:{movie_id}",)).fetchone()
    if not row:
        return []
    aspects = json.loads(row[0])["analysis"].get("aspects", [])
    good = [a for a in aspects if a["mentions"] >= 2 and a["score"] >= 0.6]
    return [a["aspect"] for a in sorted(good, key=lambda a: -a["score"])][:3]


def similar(movie_id: str, refresh: bool = False) -> dict:
    """'If you liked X': TMDB recommendations, explained by what reviewers praised in X and,
    for films already analysed here, re-ranked so the ones praised for the same things come first."""
    if not movie_id.startswith("tmdb:") or not config.TMDB_API_KEY:
        return {"results": [], "praised": []}
    tid = movie_id.split(":", 1)[1]
    out = cached(f"similar:{tid}", 24, lambda: {"results": tmdb_recommendations(tid)}, refresh)
    praised = _praised(movie_id)
    for m in out["results"]:
        shared = [a for a in _praised(m["id"]) if a in praised]
        m["shared"] = shared
    out["results"].sort(key=lambda m: -len(m["shared"]))
    out["praised"] = praised
    return out


GENRES = {
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama",
    10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance",
    878: "Science Fiction", 53: "Thriller", 10752: "War", 37: "Western",
}
MOODS = {
    "feel-good": ("Feel-good", "35|10751|10402"),
    "mind-bending": ("Mind-bending", "878|9648"),
    "edge-of-your-seat": ("Edge of your seat", "53|28|80"),
    "heartfelt": ("Heartfelt", "10749|18"),
    "spooky": ("Spooky", "27"),
    "epic": ("Epic adventures", "12|14"),
    "animated": ("Animated", "16"),
    "true-stories": ("True stories", "99|36"),
}


def discover(mood: str | None = None, genre: int | None = None, refresh: bool = False) -> dict:
    """Browse by mood (a set of genres) or by a single genre."""
    if mood:
        if mood not in MOODS:
            raise LiveError("unknown mood")
        label, genres = MOODS[mood]
    elif genre in GENRES:
        label, genres = GENRES[genre], str(genre)
    else:
        raise LiveError("pick a mood or a genre")
    if not config.TMDB_API_KEY:
        return {"label": label, "results": []}
    res = cached(f"discover:{genres}", 12, lambda: {"results": tmdb_discover(genres)}, refresh)
    return {"label": label, **res}


def trending(refresh: bool = False) -> dict:
    """This week's trending films (TMDB). Without a key the frontend falls back to a fixed list."""
    if not config.TMDB_API_KEY:
        return {"results": [], "source": None}
    return cached("trending", 3, lambda: {"results": tmdb_trending(), "source": "TMDB"}, refresh)


# ---------------------------------------------------------------------------- compare
CRITIC_ORDER = ["Internet Movie Database", "Rotten Tomatoes", "Metacritic"]


def compare(a_id: str, b_id: str, predict: PredictFn, topics: TopicFn | None = None, refresh: bool = False) -> dict:
    """Two movie reports side by side, plus an aspect-by-aspect face-off and a one-line verdict."""
    if a_id == b_id:
        raise LiveError("pick two different movies")
    a = report(a_id, predict, topics, refresh)
    b = report(b_id, predict, topics, refresh)
    return {"a": a, "b": b, **compare_analyses(a, b)}


def compare_analyses(a: dict, b: dict, min_mentions: int = 2, margin: int = 5) -> dict:
    ta, tb = a["movie"].get("title", "Movie A"), b["movie"].get("title", "Movie B")
    xa, xb = a["analysis"], b["analysis"]
    asp_a = {x["aspect"]: x for x in xa.get("aspects", []) if x["mentions"] >= min_mentions}
    asp_b = {x["aspect"]: x for x in xb.get("aspects", []) if x["mentions"] >= min_mentions}

    rows, wins = [], {"a": [], "b": []}
    for name in ASPECTS:
        if name not in asp_a and name not in asp_b:
            continue
        sa = round(100 * asp_a[name]["score"]) if name in asp_a else None
        sb = round(100 * asp_b[name]["score"]) if name in asp_b else None
        winner = None
        if sa is not None and sb is not None and abs(sa - sb) >= margin:
            winner = "a" if sa > sb else "b"
            wins[winner].append(name)
        rows.append({"aspect": name, "a": sa, "b": sb, "winner": winner,
                     "a_mentions": asp_a.get(name, {}).get("mentions", 0),
                     "b_mentions": asp_b.get(name, {}).get("mentions", 0)})
    rows.sort(key=lambda r: -(r["a_mentions"] + r["b_mentions"]))

    def critic(rep_: dict) -> dict:
        return {s["source"]: s for s in (rep_["movie"].get("omdb") or {}).get("scores", [])}

    ca, cb = critic(a), critic(b)
    critics = []
    for src in CRITIC_ORDER:
        if src in ca or src in cb:
            na, nb = ca.get(src, {}).get("normalised"), cb.get(src, {}).get("normalised")
            critics.append({"source": src, "a": ca.get(src, {}).get("value"), "b": cb.get(src, {}).get("value"),
                            "winner": None if na is None or nb is None or na == nb else ("a" if na > nb else "b")})

    score_a, score_b = xa.get("score"), xb.get("score")
    overall = None
    if xa.get("n") and xb.get("n") and abs(score_a - score_b) >= margin:
        overall = "a" if score_a > score_b else "b"
    return {"aspects": rows, "critics": critics, "overall": overall,
            "bottom_line": bottom_line(ta, tb, score_a if xa.get("n") else None, score_b if xb.get("n") else None,
                                       overall, wins)}


def bottom_line(ta: str, tb: str, sa: int | None, sb: int | None, overall: str | None, wins: dict) -> str:
    if sa is None or sb is None:
        missing = ta if sa is None else tb
        return f"There are not enough reviews of {missing} to compare yet."
    if overall is None:
        first = f"Reviewers feel about the same about {ta} and {tb}."
    else:
        best, other = (ta, tb) if overall == "a" else (tb, ta)
        first = f"{best} is better reviewed than {other}."
    parts = [first]
    wa, wb = wins["a"][:3], wins["b"][:3]
    if wa and wb:
        parts.append(f"{ta} wins on {_join(wa)}; {tb} wins on {_join(wb)}.")
    elif wa:
        parts.append(f"{ta} also comes out ahead on {_join(wa)}.")
    elif wb:
        parts.append(f"{tb} also comes out ahead on {_join(wb)}.")
    return " ".join(parts)

