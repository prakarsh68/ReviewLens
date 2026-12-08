"""Live-source parsing and analysis, against recorded API responses (no network)."""

from pathlib import Path

import pytest

from reviewlens import config, live

FIX = Path(__file__).parent / "fixtures" / "live"


@pytest.fixture(autouse=True)
def offline(monkeypatch, tmp_path):
    monkeypatch.setattr(live, "_session", live.FixtureSession(FIX))
    monkeypatch.setattr(config, "TMDB_API_KEY", "test-key")
    monkeypatch.setattr(config, "OMDB_API_KEY", "test-key")
    monkeypatch.setattr(config, "DB_PATH", tmp_path / "live.db")


def fake_predict(tokens):
    """Tiny lexicon model so the tests do not depend on trained artifacts."""
    pos = {"gem", "beautiful", "superb", "brilliant", "masterpiece", "excellent", "wonderful", "stunning",
           "best", "gorgeous", "haunt", "strong", "remarkable", "praise", "powerful", "recommend", "solid", "lovely"}
    neg = {"dull", "bore", "waste", "mess", "flat", "slow", "drag", "confuse", "pretentious", "predictable",
           "rush", "clunky", "thin", "unsatisfying", "criticise", "terribly", "painfully", "obvious", "uneven"}
    out = []
    for t in tokens:
        w = t.split()
        p, n = sum(x in pos for x in w), sum(x in neg for x in w)
        out.append(0.5 if p == n else (0.9 if p > n else 0.1) if abs(p - n) > 1 else (0.7 if p > n else 0.3))
    return out


def test_tmdb_search_parses_results():
    res = live.search("northern")
    assert res["source"] == "TMDB"
    assert res["results"][0]["id"] == "tmdb:900001"
    assert res["results"][0]["year"] == "2024"


def test_search_falls_back_to_wikipedia_without_tmdb_key(monkeypatch):
    monkeypatch.setattr(config, "TMDB_API_KEY", "")
    res = live.search("northern lights")
    assert res["source"] == "Wikipedia"
    assert res["results"][0]["id"] == "wiki:Northern Lights (2024 film)"


def test_omdb_scores_are_normalised():
    sc = {s["source"]: s["normalised"] for s in live.omdb_scores("tt0000001")["scores"]}
    assert sc == {"Internet Movie Database": 76.0, "Rotten Tomatoes": 84.0, "Metacritic": 71.0}


def test_wikipedia_critics_section_is_extracted_without_footnotes():
    reviews, url = live.wiki_critics("Northern Lights (2024 film)")
    assert len(reviews) == 3
    assert "[1]" not in reviews[0].text
    assert url.endswith("#Critical_response")
    assert all(r.kind == "critic" for r in reviews)


def test_full_report_combines_sources():
    rep = live.report("tmdb:900001", fake_predict)
    assert rep["cached"] is False
    a = rep["analysis"]
    assert a["n"] == 12  # 9 TMDB user reviews + 3 Wikipedia critic paragraphs
    assert {s["source"] for s in a["sources"]} == {"TMDB", "Wikipedia"}
    assert rep["source_status"]["OMDb"]["ok"] and rep["movie"]["omdb"]["scores"]
    assert sum(a["split"].values()) == a["n"]
    aspects = {x["aspect"] for x in a["aspects"]}
    assert {"Acting", "Visuals", "Pacing", "Music & sound"} <= aspects
    assert a["n_rated"] == 8  # one TMDB review has no rating
    # second call is served from the SQLite cache
    assert live.report("tmdb:900001", fake_predict)["cached"] is True


def test_missing_source_is_reported_not_fatal(monkeypatch):
    monkeypatch.setattr(config, "OMDB_API_KEY", "")
    rep = live.report("tmdb:900001", fake_predict, refresh=True)
    assert rep["source_status"]["OMDb"]["ok"] is False
    assert rep["analysis"]["n"] == 12


def test_empty_report_from_failing_sources_is_not_cached(monkeypatch):
    def down(*a, **k):
        raise live.LiveError("could not reach the source")

    reviews, find = live.tmdb_reviews, live.wiki_find_page
    monkeypatch.setattr(live, "tmdb_reviews", down)
    monkeypatch.setattr(live, "wiki_find_page", down)
    rep = live.report("tmdb:900001", fake_predict)
    assert rep["analysis"]["n"] == 0 and "_no_cache" not in rep
    monkeypatch.setattr(live, "tmdb_reviews", reviews)
    monkeypatch.setattr(live, "wiki_find_page", find)
    rep = live.report("tmdb:900001", fake_predict)  # sources back: fetched again, not the empty copy
    assert rep["cached"] is False and rep["analysis"]["n"] > 0


def test_score_normalisation_edge_cases():
    assert live._normalise_score("N/A") is None
    assert live._normalise_score("3.5/5") == 70.0


def test_summary_is_plain_english():
    from reviewlens.live import summarise, verdict

    aspects = [
        {"aspect": "Acting", "mentions": 5, "score": 0.9},
        {"aspect": "Pacing", "mentions": 4, "score": 0.2},
        {"aspect": "Ending", "mentions": 1, "score": 0.1},  # too few mentions to count
    ]
    text = summarise(68, aspects)
    assert verdict(68) == "Liked" and verdict(20) == "Panned"
    assert text.startswith("Reviewers mostly like this film.")
    assert "acting" in text and "pacing" in text and "ending" not in text


def test_trending_lists_movies():
    res = live.trending()["results"]
    assert res[0]["id"] == "tmdb:900001" and res[1]["title"].startswith("Northern Lights II")


def test_compare_two_movies():
    r = live.compare("tmdb:900001", "tmdb:900002", fake_predict)
    assert r["a"]["movie"]["title"] != r["b"]["movie"]["title"]
    assert [c["winner"] for c in r["critics"]] == ["a", "a", "a"]  # 7.6 vs 5.8, 84% vs 41%, 71 vs 48
    assert r["aspects"] and all(set(x) >= {"aspect", "a", "b", "winner"} for x in r["aspects"])
    assert "Northern Lights" in r["bottom_line"]
    assert "Wikipedia" not in r["b"]["source_status"]  # the sequel has no Wikipedia page


def test_compare_rejects_same_movie():
    with pytest.raises(live.LiveError):
        live.compare("tmdb:900001", "tmdb:900001", fake_predict)


def test_bottom_line_wording():
    wins = {"a": ["Acting", "Story"], "b": ["Visuals"]}
    line = live.bottom_line("A", "B", 80, 60, "a", wins)
    assert line == "A is better reviewed than B. A wins on acting and story; B wins on visuals."
    assert live.bottom_line("A", "B", 70, 68, None, {"a": [], "b": []}).startswith("Reviewers feel about the same")
    assert "not enough reviews of B" in live.bottom_line("A", "B", 70, None, None, {"a": [], "b": []})


def test_spoiler_detection():
    assert live.is_spoiler("Spoilers ahead. It was great.")
    assert live.is_spoiler("It turns out that the keeper was dead all along.")
    assert not live.is_spoiler("A spoiler-free review: the acting is great.")
    assert not live.is_spoiler("I will not spoil the twist, but go and see it.")
    assert not live.is_spoiler("The ending is moving and the score is lovely.")


def test_report_flags_spoilers_and_keeps_them_out_of_quotes():
    a = live.report("tmdb:900001", fake_predict)["analysis"]
    flagged = [r for r in a["reviews"] if r["spoiler"]]
    assert a["spoilers"] == len(flagged) == 1
    quotes = " ".join((x["praise"] or "") + (x["criticism"] or "") for x in a["aspects"])
    assert "dead all along" not in quotes


def test_critics_vs_audience():
    cva = live.report("tmdb:900001", fake_predict)["critics_vs_audience"]
    labels = [x["label"] for x in cva["critics"]] + [x["label"] for x in cva["audience"]]
    assert {"Rotten Tomatoes", "Metacritic", "Critics' reviews", "IMDb users", "User reviews"} <= set(labels)
    assert cva["gap"] == cva["critics_avg"] - cva["audience_avg"]
    assert all(0 <= x["value"] <= 100 for x in cva["critics"] + cva["audience"])
    assert cva["headline"].endswith(".")


def test_disagreement_wording():
    assert live.disagreement(3, []).startswith("Critics and audiences broadly agree")
    assert live.disagreement(-15, []) == "Audiences like it more than critics do (15 points higher)."
    line = live.disagreement(12, [{"aspect": "Pacing", "critics": 80, "audience": 40}])
    assert line.endswith("The biggest split is the pacing, which critics rate higher.")


def test_similar_films_are_explained_by_praised_aspects():
    live.report("tmdb:900001", fake_predict)
    live.report("tmdb:900002", fake_predict)
    r = live.similar("tmdb:900001")
    assert [m["id"] for m in r["results"]] == ["tmdb:900002"]
    assert r["praised"]  # what reviewers liked about the first film
    assert set(r["results"][0]["shared"]) <= set(r["praised"])
    assert live.similar("wiki:Some film") == {"results": [], "praised": []}


def test_discover_by_mood_and_genre():
    r = live.discover(mood="mind-bending")
    assert r["label"] == "Mind-bending" and len(r["results"]) == 2
    assert live.discover(genre=878)["label"] == "Science Fiction"
    with pytest.raises(live.LiveError):
        live.discover(mood="nope")
    with pytest.raises(live.LiveError):
        live.discover()
