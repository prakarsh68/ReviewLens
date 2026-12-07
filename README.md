# ReviewLens

**Review intelligence built from the NLP & Text Mining course (Chapter 7).**
Give ReviewLens a pile of customer reviews from a dataset, a CSV or a scraped page. It cleans them, reports
sentiment from five models, finds themes and similar reviews, and suggests the next word as you type.
**Search any movie** and ReviewLens pulls its reviews live from TMDB, IMDb / Rotten Tomatoes / Metacritic (via OMDb)
and Wikipedia, then shows the overall verdict, a score for each aspect (acting, story, music, visuals…), where critics
and audiences disagree, and a spoiler-free summary. Save films to a watchlist, earn badges on your profile and
browse by mood. It all runs in a clean dark/light web app with a yellow-and-black theme.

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

## Deploy

ReviewLens ships as one Docker image (`Dockerfile`): the React app is built and served by FastAPI. By default the
image leaves out TensorFlow and reads WordNet lemmas from a small exported table, so the whole site runs in about
**350 MB of RAM** and fits **Render's free plan** (512 MB). Check a review then shows three models instead of five;
everything else is the same. On a bigger host, build with `--build-arg DEEP_MODELS=1` for all five.

The trained models and corpus are too big for git, so they live in a free Hugging Face dataset repository that the
container downloads from.

1. **Publish the models** (once, and again after retraining). Train first with `./run.sh` or `.\run.ps1`, create a
   free account at huggingface.co and a token with **Write** access (Settings → Access Tokens), then:

```bash
pip install huggingface_hub
hf auth login
python scripts/publish_assets.py YOUR-USERNAME/reviewlens-assets
```

   This uploads about 200 MB: the classic and topic models, the search index and the corpus without raw text.
   If your username differs from the one in `render.yaml`, change `REVIEWLENS_ASSETS_REPO` there.

2. **Create the site on Render.** Sign in at render.com with GitHub → **New → Blueprint** → pick this repository and
   branch. Render reads `render.yaml` (free plan, Docker, health check) and asks for `TMDB_API_KEY` and
   `OMDB_API_KEY`: paste your keys. The first build takes about 10 minutes; the site is then live at
   `https://reviewlens-XXXX.onrender.com`. Every push to the branch redeploys it.

A free Render service sleeps after 15 minutes without visitors and takes about a minute to wake. Its disk is
temporary, so the live-review cache starts empty after each restart.

Any other Docker host works the same way: set `REVIEWLENS_ASSETS_REPO` (or build from a folder that has your
`models/` and `data/processed/reviewlens.db`) and the two API keys. The container listens on `$PORT` (default 7860).

```bash
docker build -t reviewlens .
docker run -p 7860:7860 -e TMDB_API_KEY=... -e OMDB_API_KEY=... reviewlens
```

## What's inside

The app has five pages in a cinema-themed sidebar (Home, Movie reviews, Compare movies, Check a review and
Bulk analysis), plus your profile and a 404 page. The trigram language model, Word2Vec embeddings and the full model comparison are still trained by
the pipeline (`python -m reviewlens train`) and their results are in the tables above, but they have no page in the
app: users see answers, not model internals.

| View | What you see | Course topic |
|---|---|---|
| **Movie reviews (live)** | Search any film, then: the ReviewLens score next to IMDb / RT / Metacritic / TMDB, a positive / mixed / negative split, **a 0–100 score per aspect** (acting, story, music, visuals, pacing…) with quotes, **critics vs audience** on one scale with the aspects they split on, a **spoiler shield** that blurs reviews giving away the plot and keeps them out of the summary, praised and criticised keywords, every review filterable by website and type, favourite / watchlist buttons and **“If you liked this”** recommendations | 1.2, 2.x, 3.3, 3.4 |
| **Compare movies** | Two films side by side: verdict and audience score, IMDb / RT / Metacritic, the positive / mixed / negative split, an aspect-by-aspect head-to-head and a one-line bottom line. Ready-made match-ups on Home | 3.3, 3.4 |
| **Home** | Movie search, this week's trending films (TMDB), **“If you liked…”** based on your last film, **browse by mood or genre** (feel-good, mind-bending, spooky…), popular match-ups and recently viewed movies | — |
| **Your profile** | Editable name, username, bio and photo; watchlist, favourites and recently viewed; favourite genres from the films you open; seven badges with progress. Stored in the browser only, no account needed | — |
| **Check a review** | All five models' verdicts, word-level highlighting of what drove the verdict, the full preprocessing trace (tokens → lemmas → POS → integer encoding → padding), the topic mix and the closest reviews | 1.3, 2.1–2.7, 3.2–3.4, 4.1 |
| **Bulk analysis** | Upload a CSV, scrape a URL (robots.txt respected) or paste reviews, and get a batch report: sentiment, themes, praised and criticised terms | 1.2 |

| | |
|---|---|
| ![Home: if you liked, browse by mood](docs/screenshots/home.png) | ![Your profile](docs/screenshots/profile.png) |
| ![Opinion by aspect (light theme)](docs/screenshots/movie-aspects.png) | ![Critics vs audience (light theme)](docs/screenshots/critics-vs-audience.png) |
| ![Compare (light theme)](docs/screenshots/compare.png) | ![Analyze](docs/screenshots/analyze.png) |
| ![Landing page: feature tile and quote wall](docs/screenshots/landing-features.png) | |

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
├── frontend/src/        App.tsx · pages/ (8 views) · components/ (UI kit, insights, poster rows) · profile.ts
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
9. **Reports that go beyond one score.** Aspect sentiment is split by who wrote the sentence (critics vs users), so
   the report can show where the two disagree. A spoiler detector (explicit warnings plus plot-reveal patterns such
   as “turns out”, “is revealed”, “dies”) keeps reveals out of quotes and summaries.
10. **Discovery.** “If you liked X” uses TMDB recommendations, explained by the aspects reviewers praised in X and
    re-ranked by shared praise when those films have been analysed too. Moods map to sets of TMDB genres.

## Testing

```bash
./run.sh test        # or: pytest -q   ·   ruff check src tests
```

CI (GitHub Actions) runs ruff, pytest and the frontend build on every push.

## Dataset & ethics

The IMDB Large Movie Review dataset (Maas et al., 2011) has 50,000 labelled, balanced reviews. The scraper
checks `robots.txt`, identifies itself with a user agent, and is intended for small demos only.
