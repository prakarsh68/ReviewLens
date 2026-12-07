import pytest

from reviewlens.ngram import NGramModel, lm_tokens, sentences_of, suggest

CORPUS = [
    "This movie is great. This movie is great fun. This movie is boring.",
    "The acting is great. I would not watch it again.",
]


@pytest.fixture(scope="module")
def model():
    return NGramModel(3).fit(CORPUS)


def test_tokens_and_sentences():
    assert lm_tokens("It's GREAT!") == ["it's", "great", "!"]
    assert sentences_of("One. Two words!") == [["one"], ["two", "words"]]


def test_counts(model):
    assert model.counts[3][("this", "movie", "is")] == 3
    assert model.context_counts[3][("movie", "is")] == 3


def test_laplace_probability_sums_to_one(model):
    ctx = ("movie", "is")
    total = sum(model.prob_laplace(w, ctx) for w in model.vocab)
    assert total == pytest.approx(1.0, abs=1e-9)


def test_suggest_next_word(model):
    idx = model.build_index(min_count=1)
    res = suggest(idx, "this movie is ", k=2)
    assert res["suggestions"][0]["word"] == "great"
    assert res["order_used"] == 3


def test_suggest_completes_partial_word(model):
    idx = model.build_index(min_count=1)
    res = suggest(idx, "this movie is bor", k=3)
    assert res["completing"] == "bor"
    assert res["suggestions"][0]["word"] == "boring"


def test_perplexity_is_finite(model):
    for n in (1, 2, 3):
        assert 1 < model.perplexity(["this movie is great."], n) < 1e6
        assert 1 < model.perplexity_interpolated(["this movie is great."], n) < 1e6
