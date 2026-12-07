# ReviewLens

**Review intelligence built from the NLP & Text Mining course (Chapter 7).**
Give ReviewLens a pile of customer reviews from a dataset, a CSV or a scraped page. It cleans them, reports
sentiment from five models, finds themes and similar reviews, and suggests the next word as you type.
**Search any movie** and ReviewLens pulls its reviews live from TMDB, IMDb / Rotten Tomatoes / Metacritic (via OMDb)
and Wikipedia, then shows the overall verdict, each source's take and what people praise or criticise.
It all runs in a clean dark/light web app with a yellow-and-black theme.

![Landing page](docs/screenshots/landing.png)

![Live movie report](docs/screenshots/movie.png)

## Results (IMDB 50k, 10,000-review stratified test set)

| Model | Approach | Accuracy | F1 | Train time (CPU) |
|---|---|---:|---:|---:|
| Logistic regression (TF-IDF uni+bigrams) | Statistical | **90.9%** | **91.0%** | 13 s |
| CNN + LSTM (Embedding → Conv1D → MaxPool → LSTM) | Deep learning | 89.2% | 89.3% | 48 s |
| LSTM (Embedding → LSTM) | Deep learning | 88.9% | 89.1% | 80 s |
| Multinomial Naive Bayes (BOW uni+bigrams) | Statistical | 88.1% | 88.0% | 11 s |
| VADER (lexicon + rules) | Rule-based | 69.8% | 73.9% | none |

| Other component | Result |
|---|---|
| Topic models | LDA with k = 10 has the best c_v coherence (0.500, sweep over k = 5, 8, 10, 15). Topics are horror, crime, family, music, war & history, TV & animation, and a "wasted time" cluster that is 92% negative |
| n-gram LM (held-out perplexity) | add-one: 993 / 2,661 / 16,792 (uni / bi / tri) · interpolated: 993 / 356 / 381 |
| Word2Vec (Skip-gram) | great → wonderful, fantastic, terrific · scary → creepy, frightening · music → soundtrack, score |

These numbers meet the plan's success metrics (≥ 85% for NB and LR). The deep models fall short of the TF-IDF
baseline; the Methodology page explains why.

## Quick start

You need Python 3.10+ and Node 18+.

```bash
git clone https://github.com/prakarsh68/ReviewLens.git
cd ReviewLens
./run.sh            # macOS / Linux   (Windows PowerShell: .\run.ps1)
```

Then open **http://localhost:8000**.

The first run installs the dependencies and downloads IMDB 50k and the NLTK data. It then trains every model
(about 10–20 minutes on a laptop CPU), builds the dashboard and starts the server. Later runs start in seconds.

| Command | What it does |
|---|---|
| `./run.sh quick` | Trains on a 10k sample without the Keras models (about 3 minutes) |
| `./run.sh dev` | API with auto-reload on :8000 and a hot-reloading UI on **http://localhost:5173** |
| `./run.sh train` | Retrains everything on the full dataset |
| `./run.sh test` | Runs the test suite |

### Live movie reviews (free API keys)

```bash
cp .env.example .env       # Windows: copy .env.example .env
```

Put two free keys in `.env` and restart the server. The models do not need retraining.

| Key | Where to get it | What it adds |
|---|---|---|
| `TMDB_API_KEY` | themoviedb.org → Settings → API (the v3 key or the v4 read token both work) | Movie search, posters and user reviews |
| `OMDB_API_KEY` | omdbapi.com/apikey.aspx (free tier, 1,000 calls/day) | IMDb, Rotten Tomatoes and Metacritic scores |

Wikipedia needs no key. Without keys, search falls back to Wikipedia and its critical-response section.
Results are cached in SQLite for 6 hours (`REVIEWLENS_CACHE_HOURS`); **Fetch again** on the Sources tab refreshes them.
To try the feature offline with two fictional sample films, start the API with
`REVIEWLENS_LIVE_FIXTURES=tests/fixtures/live` and search for “northern” (or open the Northern Lights match-up on Compare).

<details>
<summary>Manual setup</summary>

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && pip install -e .
python -m reviewlens download          # NLTK data + IMDB CSV
python -m reviewlens train             # or: --sample 10000 --skip-deep
cd frontend && npm install && npm run build && cd ..
python -m reviewlens serve             # http://localhost:8000
```
</details>

## What's inside

The sidebar has the five user-facing tools: Home, Movie reviews, Compare movies, Check a review and Bulk analysis.
The technical views (Text explorer, Similar reviews, Topics, Autocomplete, Word embeddings, Models, Methodology) are
not in the sidebar; open them from **How the models work** in the landing-page footer, or at `/app/models`,
`/app/topics`, `/app/embeddings` and so on.

| View | What you see | Course topic |
|---|---|---|
| **Movie reviews (live)** | Search any film, then: the ReviewLens score next to IMDb / RT / Metacritic / TMDB, a positive / mixed / negative split, aspect sentiment (acting, story, pacing, music…) with quotes, praised and criticised keywords, every review filterable by website and type, and per-source status | 1.2, 2.x, 3.3, 3.4 |
| **Compare movies** | Two films side by side: verdict and audience score, IMDb / RT / Metacritic, the positive / mixed / negative split, an aspect-by-aspect head-to-head and a one-line bottom line. Ready-made match-ups on Home | 3.3, 3.4 |
| **Home** | Movie search, this week's trending films (TMDB), popular match-ups and recently viewed movies | — |
| **Check a review** | All five models' verdicts, word-level highlighting of what drove the verdict, the full preprocessing trace (tokens → lemmas → POS → integer encoding → padding), the topic mix and the closest reviews | 1.3, 2.1–2.7, 3.2–3.4, 4.1 |
| **Bulk analysis** | Upload a CSV, scrape a URL (robots.txt respected) or paste reviews, and get a batch report: sentiment, themes, praised and criticised terms | 1.2 |
| **Text explorer** | Word clouds, top and distinctive keywords, POS distribution, review lengths, stemming vs lemmatisation, bigrams | 2.1–2.4, 1.6 |
| **Similar reviews** | TF-IDF + cosine search over 50k reviews, plus the slide's 3-document TF-IDF example reproduced exactly | 3.2 |
| **Topics** | LDA and LSA side by side, a coherence sweep, sentiment per topic, and topic inference for any text | 3.4 |
| **Autocomplete** | A trigram LM written from scratch, with ghost-text suggestions and a perplexity comparison | 3.1 |
| **Word embeddings** | CBOW vs Skip-gram neighbours, a 2-D embedding map and vector arithmetic | 4.1 |
| **Models** | The comparison table, confusion matrices, training curves, learned features and error analysis | 1.4, 1.5, 3.3, 4.1 |
| **Methodology** | Pipeline, findings and the course coverage map | all |

| | |
|---|---|
| ![Home](docs/screenshots/home.png) | ![Compare (light theme)](docs/screenshots/compare.png) |
| ![Aspect sentiment (light theme)](docs/screenshots/movie-aspects.png) | ![Analyze](docs/screenshots/analyze.png) |
| ![Models](docs/screenshots/models.png) | ![Topics (light theme)](docs/screenshots/topics.png) |
| ![Embeddings](docs/screenshots/embeddings.png) | |

## Architecture

```
                    ┌──────────────────────── python -m reviewlens train ────────────────────────┐
 IMDB CSV / upload  │ collect.py → clean.py → preprocess.py ──┬─ features.py  (TF-IDF search)     │
 scraped page  ───► │ (bs4,      (regex,     (NLTK: tokens,   ├─ classify.py  (NB, LR, VADER)     │──► models/
                    │  SQLite)    PII mask)   stop words,     ├─ topics.py    (LSA, LDA)          │    (joblib, .keras,
                    │                         lemma, POS)     ├─ ngram.py     (trigram LM)        │     gensim, JSON)
                    │                                         ├─ embeddings.py(Word2Vec)          │
                    │                                         └─ deep.py      (LSTM, CNN+LSTM)    │
                    └────────────────────────────────────────────────────────────────────────────┘
                                                      │
                 api.py (FastAPI, JSON) ◄─────────────┘
                        │
                 frontend/ (React + Vite + Tailwind + Recharts) ─── served by FastAPI on :8000
```

```
ReviewLens/
├── src/reviewlens/      collect · clean · preprocess · features · classify · topics · ngram
│                        embeddings · deep · evaluate · pipeline · api · __main__ (CLI)
├── frontend/src/        App.tsx · pages/ (10 views) · components/ (UI kit, word cloud, highlighter)
├── tests/               pytest: regexes, negation handling, the slides' TF-IDF numbers, n-grams, scraper
├── data/                raw/ and processed/ (SQLite corpus), git-ignored
├── models/              trained artifacts, git-ignored
└── run.sh / run.ps1     one-command start
```

## Changes from the original plan

The plan was followed phase by phase, with these changes:

1. **FastAPI + React instead of Streamlit.** The plan allowed Flask as an alternative. A custom frontend made the
   professional, fast dashboard possible, with interactive highlighting, ghost-text autocomplete and an embedding
   map. FastAPI serves the built UI, so it is still **one command and one port**.
2. **A rule-based baseline (VADER)** turns the plan's write-up topic "rule-based vs statistical vs deep learning"
   (course 1.4) into a live comparison in the app.
3. **Explainability.** Every prediction shows which words pushed it positive or negative (TF-IDF weight ×
   coefficient for LR, log-likelihood ratio for NB).
4. **Negation-safe preprocessing.** This addresses the plan's Phase 2 pitfall. Negations are never stop words,
   `n't` becomes `not`, stop words are filtered again after lemmatising, and bigram features capture `not worth`.
   Tests cover all of it.
5. **Smoothing comparison.** Add-one perplexity gets worse for trigrams, which demonstrates data sparsity.
   Jelinek-Mercer interpolation is added to show the fix.
6. **Topic naming that survives retraining.** Topics are named by hand through anchor words. Topic models use
   batch variational LDA, which was much more stable than online updates.
7. **Distinctive words** use log-odds with an informative Dirichlet prior (Monroe et al.), so rare names do not
   crowd out real signals.
8. **Batch analysis of your own data**, including agreement with the CSV's own labels when it has them.

## Testing

```bash
./run.sh test        # or: pytest -q   ·   ruff check src tests
```

CI (GitHub Actions) runs ruff, pytest and the frontend build on every push.

## Dataset & ethics

The IMDB Large Movie Review dataset (Maas et al., 2011) has 50,000 labelled, balanced reviews. The scraper
checks `robots.txt`, identifies itself with a user agent, and is intended for small demos only.
