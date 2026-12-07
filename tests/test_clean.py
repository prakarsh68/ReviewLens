from reviewlens.clean import EMAIL_RE, PHONE_RE, URL_RE, clean_report, clean_text, find_entities


def test_url_regex():
    assert URL_RE.search("see https://example.com/a?b=1 now").group(0) == "https://example.com/a?b=1"
    assert URL_RE.search("visit www.imdb.com").group(0) == "www.imdb.com"


def test_email_regex():
    assert EMAIL_RE.search("mail jane.doe+x@mail.example.co.uk today").group(0) == "jane.doe+x@mail.example.co.uk"
    assert EMAIL_RE.search("no at sign here") is None


def test_phone_groups_keep_last_four():
    m = PHONE_RE.search("call (555) 123-4567")
    assert m.group(4) == "4567"
    assert "[PHONE ***-4567]" in clean_text("call (555) 123-4567 please")
    assert "[PHONE ***-9876]" in clean_text("ring +1 555.321.9876")


def test_phone_regex_ignores_short_numbers_and_years():
    assert PHONE_RE.search("it came out in 1999 and ran 120 minutes") is None


def test_html_and_whitespace():
    assert clean_text("Great<br /><br />film   &amp; cast!!!!") == "Great film & cast!!"


def test_report_counts_entities():
    rep = clean_report("a@b.com and http://x.y <b>bold</b>")
    kinds = sorted(e["kind"] for e in rep["entities"])
    assert kinds == ["email", "url"]
    assert rep["html_tags_removed"] == 2


def test_find_entities_sorted():
    ents = find_entities("x http://a.b y a@b.co")
    assert [e.kind for e in ents] == ["url", "email"]
