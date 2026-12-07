"""Central paths and tunable settings."""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(os.environ.get("REVIEWLENS_ROOT", Path(__file__).resolve().parents[2]))
DATA_DIR = ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
PROCESSED_DIR = DATA_DIR / "processed"
MODELS_DIR = ROOT / "models"
DB_PATH = PROCESSED_DIR / "reviewlens.db"
FRONTEND_DIST = ROOT / "frontend" / "dist"



def _load_dotenv(path: Path) -> None:
    """Minimal .env reader (KEY=value lines) so API keys never have to be committed."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(ROOT / ".env")

# Live review sources (optional). Free keys: themoviedb.org/settings/api and omdbapi.com/apikey.aspx
TMDB_API_KEY = os.environ.get("TMDB_API_KEY", "")
OMDB_API_KEY = os.environ.get("OMDB_API_KEY", "")
LIVE_FIXTURES = os.environ.get("REVIEWLENS_LIVE_FIXTURES", "")  # offline demo with recorded responses
if LIVE_FIXTURES:
    TMDB_API_KEY = TMDB_API_KEY or "fixture"
    OMDB_API_KEY = OMDB_API_KEY or "fixture"
LIVE_CACHE_HOURS = float(os.environ.get("REVIEWLENS_CACHE_HOURS", "6"))
DEEP_MODELS = os.environ.get("REVIEWLENS_DEEP_MODELS", "1").lower() not in ("0", "false", "no", "off")

IMDB_URL = "https://raw.githubusercontent.com/Ankit152/IMDB-sentiment-analysis/master/IMDB-Dataset.csv"
IMDB_CSV = RAW_DIR / "imdb.csv"

RANDOM_STATE = 42

# Deep-learning settings (Phase 7)
VOCAB_SIZE = 20_000
MAX_LEN = 250
EMBED_DIM = 128

for _d in (RAW_DIR, PROCESSED_DIR, MODELS_DIR):
    _d.mkdir(parents=True, exist_ok=True)
