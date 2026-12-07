import pandas as pd

from reviewlens.collect import extract_reviews, normalise_frame
from reviewlens.topics import name_topics


def test_normalise_imdb_style():
    df = normalise_frame(pd.DataFrame({"review": ["good", "bad"], "sentiment": ["positive", "negative"]}), "t")
    assert df["label"].tolist() == [1, 0]


def test_star_ratings_become_labels():
    df = normalise_frame(pd.DataFrame({"reviewText": ["a", "b", "c"], "overall": [5, 3, 1]}), "t")
    assert df["label"].tolist()[0] == 1 and df["label"].tolist()[2] == 0
    assert pd.isna(df["label"].tolist()[1])


def test_extract_reviews_with_and_without_selector():
    html = """<html><body><nav>menu</nav>
    <div class="review"><p>This blender is excellent, crushes ice in seconds and is quiet.</p></div>
    <div class="review"><p>Broke after two weeks of light use, very disappointed with it.</p></div>
    <p>short</p></body></html>"""
    assert len(extract_reviews(html)) == 2
    assert len(extract_reviews(html, ".review p")) == 2


def test_topic_names_are_unique():
    names = name_topics([["horror", "blood"], ["gore", "horror"], ["war", "soldier"]])
    assert names[0] == "Horror & creature features"
    assert names[2] == "War & westerns"
    assert len(set(names)) == 3
