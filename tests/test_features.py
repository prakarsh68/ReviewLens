import math

import pytest

from reviewlens.features import PDF_DOCS, bow, cosine, tf_idf_by_hand


def test_tfidf_matches_course_slides():
    r = tf_idf_by_hand(PDF_DOCS)
    i = {w: k for k, w in enumerate(r["vocab"])}
    # TF slide: learning in doc 1 = 2/5
    assert r["tf"][0][i["learning"]] == pytest.approx(0.4)
    assert r["tf"][2][i["machine"]] == pytest.approx(0.5)
    # IDF slide: log10(3/1) = 0.48, log10(3/2) = 0.18, log10(3/3) = 0
    assert r["idf"][i["intelligence"]] == pytest.approx(0.477, abs=1e-3)
    assert r["idf"][i["classification"]] == pytest.approx(0.176, abs=1e-3)
    assert r["idf"][i["machine"]] == 0
    # TF-IDF slide: 0.095 for intelligence in doc 1, 0.044 for classification in doc 2, 0.03 in doc 3
    assert r["tfidf"][0][i["intelligence"]] == pytest.approx(0.095, abs=1e-3)
    assert r["tfidf"][1][i["classification"]] == pytest.approx(0.044, abs=1e-3)
    assert r["tfidf"][2][i["performance"]] == pytest.approx(0.03, abs=1e-3)


def test_bow_dtm():
    vocab, dtm = bow([["a", "b", "a"], ["b", "c"]])
    assert vocab == ["a", "b", "c"]
    assert dtm == [[2, 1, 0], [0, 1, 1]]


def test_cosine():
    assert cosine([1, 0], [1, 0]) == pytest.approx(1)
    assert cosine([1, 0], [0, 1]) == pytest.approx(0)
    assert cosine([1, 1], [1, 0]) == pytest.approx(1 / math.sqrt(2))
    assert cosine([0, 0], [1, 0]) == 0
