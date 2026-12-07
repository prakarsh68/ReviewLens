from reviewlens.preprocess import NEGATIONS, Vocabulary, lemma, pad, preprocess, stem, stop_words, word_tokens


def test_negations_are_not_stopwords():
    sw = stop_words()
    for w in ("not", "no", "nor", "never"):
        assert w not in sw
    assert NEGATIONS.isdisjoint(sw)


def test_not_good_keeps_negation():
    toks = preprocess("This movie is not good")
    assert "not" in toks and "good" in toks
    assert toks.index("not") < toks.index("good")


def test_contraction_negation_normalised():
    assert "not" in word_tokens("I didn't like it")
    assert "not" in preprocess("It wasn't funny")
    assert "ca" not in preprocess("I can't stand it")


def test_lemma_vs_stem():
    assert lemma("watched") == "watch"
    assert lemma("movies") == "movie"
    assert stem("studies") == "studi"
    assert lemma("studies") == "study"


def test_stopwords_removed_after_lemmatising():
    assert "movie" not in preprocess("The movies were great")


def test_stemming_switch():
    assert preprocess("running quickly", use_stemming=True) == ["run", "quickli"]


def test_vocabulary_frequency_ranked():
    v = Vocabulary(10).fit([["a", "b", "a"], ["a", "c"]])
    assert v.word_index["a"] == 2  # 0 = pad, 1 = oov, most frequent first
    assert v.encode(["a", "zzz"]) == [2, 1]


def test_pad_pre_and_truncate():
    out = pad([[1, 2], [1, 2, 3, 4, 5]], 4)
    assert out.tolist() == [[0, 0, 1, 2], [2, 3, 4, 5]]
