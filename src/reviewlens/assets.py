"""Trained models and the review corpus for hosted deployments.

They are too big for git (~180 MB), so scripts/publish_assets.py uploads them once to a free Hugging Face
*dataset* repository, and the container downloads them at build time (or, failing that, at start-up).
"""

from __future__ import annotations

import os

from . import config

FILES = ["models/*", "data/processed/reviewlens.db"]


def present() -> bool:
    return (config.MODELS_DIR / "manifest.json").exists() and config.DB_PATH.exists()


def ensure(repo: str | None = None) -> bool:
    """Download the assets from a Hugging Face dataset repo unless they are already here."""
    repo = repo or os.environ.get("REVIEWLENS_ASSETS_REPO", "")
    if present() or not repo:
        return present()
    from huggingface_hub import snapshot_download

    print(f"Downloading models and corpus from huggingface.co/datasets/{repo} …", flush=True)
    snapshot_download(repo_id=repo, repo_type="dataset", local_dir=config.ROOT, allow_patterns=FILES,
                      token=os.environ.get("HF_TOKEN") or None)
    return present()
