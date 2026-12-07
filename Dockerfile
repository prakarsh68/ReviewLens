# ReviewLens in one container: the React app is built, then served by FastAPI.
# The trained models (models/) and the review corpus (data/processed/reviewlens.db) are copied in as they are:
# train once on your machine with run.sh / run.ps1, then build or deploy (see "Deploy" in the README).
# API keys are never baked in: pass TMDB_API_KEY / OMDB_API_KEY as environment variables or host secrets.

FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
RUN useradd -m -u 1000 user
ENV HOME=/home/user PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 REVIEWLENS_ROOT=/app
WORKDIR /app

COPY requirements.txt ./
RUN grep -vE "^(pytest|ruff)" requirements.txt > /tmp/req.txt && pip install -r /tmp/req.txt
COPY pyproject.toml ./
COPY src ./src
RUN pip install --no-deps .

COPY --from=web /web/dist ./frontend/dist
COPY models ./models
COPY data/processed/reviewlens.db ./data/processed/reviewlens.db
RUN mkdir -p data/raw && chown -R user:user /app

USER user
RUN python -c "from reviewlens.preprocess import ensure_nltk; ensure_nltk()"

# Hugging Face Spaces expects 7860; Render, Railway and others set $PORT.
EXPOSE 7860
CMD ["sh", "-c", "exec python -m reviewlens serve --host 0.0.0.0 --port ${PORT:-7860}"]
