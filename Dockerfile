# ReviewLens in one container: the React app is built, then served by FastAPI.
#
# Models and corpus: if models/ and data/processed/reviewlens.db are in the build folder (your machine) they are
# copied in. Otherwise (a host building from GitHub, e.g. Render) they are downloaded from the Hugging Face
# dataset named by REVIEWLENS_ASSETS_REPO (see scripts/publish_assets.py).
# DEEP_MODELS=0 (default) leaves TensorFlow out: the site then fits in 512 MB of RAM. Use 1 on bigger hosts.
# API keys are never baked in: set TMDB_API_KEY / OMDB_API_KEY as environment variables on the host.

FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
ARG DEEP_MODELS=0
ARG REVIEWLENS_ASSETS_REPO=""
RUN useradd -m -u 1000 user
ENV HOME=/home/user PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 \
    REVIEWLENS_ROOT=/app REVIEWLENS_DEEP_MODELS=${DEEP_MODELS} \
    REVIEWLENS_LEMMA_TABLE=/app/data/lemmas.json.gz MALLOC_ARENA_MAX=2
WORKDIR /app

COPY requirements.txt ./
RUN grep -vE "^(pytest|ruff)" requirements.txt | { [ "$DEEP_MODELS" = "1" ] && cat || grep -v tensorflow; } > /tmp/req.txt \
    && pip install -r /tmp/req.txt huggingface_hub
COPY pyproject.toml ./
COPY src ./src
RUN pip install --no-deps .

COPY --from=web /web/dist ./frontend/dist
COPY models ./models
COPY data/processed ./data/processed
RUN mkdir -p data/raw && chown -R user:user /app

USER user
RUN python -c "from reviewlens.preprocess import ensure_nltk, export_lemma_table as e; ensure_nltk(); e('/app/data/lemmas.json.gz')" \
    && python -c "from reviewlens.assets import ensure; ensure('${REVIEWLENS_ASSETS_REPO}')"

# Hugging Face and others expect 7860 by default; Render, Railway and others set $PORT.
EXPOSE 7860
CMD ["sh", "-c", "exec python -m reviewlens serve --host 0.0.0.0 --port ${PORT:-7860}"]
