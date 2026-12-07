#!/usr/bin/env bash
# ReviewLens - one command from a fresh clone.
#
#   ./run.sh          install, download data, train (first run only), build the UI, serve on :8000
#   ./run.sh quick    same, but trains on a 10k sample without the Keras models (~3 min)
#   ./run.sh dev      API with auto-reload on :8000 + Vite hot-reload UI on :5173
#   ./run.sh train    retrain everything on the full dataset
#   ./run.sh test     run the test suite
set -euo pipefail
cd "$(dirname "$0")"
MODE="${1:-start}"
PY="${PYTHON:-python3}"

if [ ! -d .venv ]; then
  echo "→ Creating virtual environment"
  "$PY" -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate 2>/dev/null || source .venv/Scripts/activate

if [ ! -f .venv/.installed ] || [ requirements.txt -nt .venv/.installed ]; then
  echo "→ Installing Python dependencies"
  pip install -q --upgrade pip
  pip install -q -r requirements.txt || pip install -q $(grep -v tensorflow requirements.txt | grep -v '^#')
  pip install -q -e .
  touch .venv/.installed
fi

python -m reviewlens download >/dev/null

case "$MODE" in
  test) exec python -m pytest -q ;;
  train) python -m reviewlens train; exit 0 ;;
esac

if [ ! -f models/manifest.json ]; then
  if [ "$MODE" = "quick" ]; then
    echo "→ Training (quick: 10k sample, no deep models)"
    python -m reviewlens train --sample 10000 --skip-deep
  else
    echo "→ Training every model on 50k reviews (first run only, ~15-25 min on a laptop)"
    python -m reviewlens train
  fi
fi

if [ ! -d frontend/node_modules ]; then
  echo "→ Installing frontend dependencies"
  (cd frontend && npm install --no-fund --no-audit)
fi

if [ "$MODE" = "dev" ]; then
  echo "→ API on http://localhost:8000  ·  UI (hot reload) on http://localhost:5173"
  python -m reviewlens serve --reload &
  API_PID=$!
  trap 'kill $API_PID 2>/dev/null' EXIT
  (cd frontend && npm run dev)
else
  echo "→ Building the dashboard"
  (cd frontend && npm run build >/dev/null)
  echo "→ ReviewLens is running on http://localhost:8000"
  exec python -m reviewlens serve
fi
