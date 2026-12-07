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

IMDB_URL = "https://raw.githubusercontent.com/Ankit152/IMDB-sentiment-analysis/master/IMDB-Dataset.csv"
IMDB_CSV = RAW_DIR / "imdb.csv"

RANDOM_STATE = 42

# Deep-learning settings (Phase 7)
VOCAB_SIZE = 20_000
MAX_LEN = 250
EMBED_DIM = 128

for _d in (RAW_DIR, PROCESSED_DIR, MODELS_DIR):
    _d.mkdir(parents=True, exist_ok=True)
