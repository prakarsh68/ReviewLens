"""Deploy ReviewLens to a free Hugging Face Space (Docker, 16 GB RAM).

    pip install huggingface_hub
    hf auth login                                   # paste a token with "Write" access
    python scripts/deploy_space.py YOUR-USERNAME/reviewlens

Uploads the code, your trained models (models/) and the review corpus (data/processed/reviewlens.db), then
stores TMDB_API_KEY and OMDB_API_KEY from your .env as private Space secrets (never as files). The Space builds
the Dockerfile and goes live at https://YOUR-USERNAME-reviewlens.hf.space a few minutes later.
Run it again after every change to redeploy. --dry-run lists what would be uploaded.
"""

from __future__ import annotations

import argparse
import fnmatch
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ALLOW = ["Dockerfile", ".dockerignore", "requirements.txt", "pyproject.toml", "src/**", "frontend/**",
         "models/**", "data/processed/reviewlens.db"]
IGNORE = ["**/__pycache__/**", "**/*.pyc", "frontend/node_modules/**", "frontend/dist/**", "**/*.tsbuildinfo",
          "models/.gitkeep"]
SECRETS = ["TMDB_API_KEY", "OMDB_API_KEY"]

SPACE_CARD = """---
title: ReviewLens
emoji: 🎬
colorFrom: yellow
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
short_description: What do people really think of a movie?
---

# ReviewLens

Search any movie and read the verdict, not the reviews: an overall score, a score for each aspect (acting, story,
music, visuals…), where critics and audiences disagree, and a spoiler-free summary.

Built for the NLP & Text Mining course. Source code: {source}
"""


def files_to_upload() -> list[Path]:
    out = []
    for p in sorted(ROOT.rglob("*")):
        rel = p.relative_to(ROOT).as_posix()
        if p.is_file() and any(fnmatch.fnmatch(rel, a) for a in ALLOW) and not any(fnmatch.fnmatch(rel, i) for i in IGNORE):
            out.append(p)
    return out


def read_env() -> dict[str, str]:
    env = {}
    path = ROOT / ".env"
    if path.exists():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return {k: os.environ.get(k) or env.get(k, "") for k in SECRETS}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("space", help="YOUR-USERNAME/space-name, e.g. jane/reviewlens")
    ap.add_argument("--private", action="store_true", help="only you can open the Space")
    ap.add_argument("--no-secrets", action="store_true", help="do not copy the API keys from .env")
    ap.add_argument("--source", default="https://github.com/prakarsh68/ReviewLens", help="link shown on the Space page")
    ap.add_argument("--dry-run", action="store_true", help="list what would be uploaded and stop")
    a = ap.parse_args()

    if "/" not in a.space:
        sys.exit("Give the Space as USERNAME/NAME, e.g. jane/reviewlens")
    missing = [p for p in ("models/manifest.json", "data/processed/reviewlens.db", "frontend/package-lock.json")
               if not (ROOT / p).exists()]
    if missing:
        sys.exit(f"Missing {', '.join(missing)}. Train first with ./run.sh or .\\run.ps1, then run this again.")

    files = files_to_upload()
    size = sum(f.stat().st_size for f in files) / 1e6
    keys = {} if a.no_secrets else {k: v for k, v in read_env().items() if v}
    print(f"{len(files)} files, {size:.0f} MB -> https://huggingface.co/spaces/{a.space}")
    print("Secrets:", ", ".join(keys) or "none (live movie search will fall back to Wikipedia)")
    if a.dry_run:
        for f in files:
            if f.stat().st_size > 1e6 or not f.relative_to(ROOT).as_posix().startswith(("src/", "frontend/")):
                print(f"  {f.relative_to(ROOT).as_posix():<45} {f.stat().st_size / 1e6:8.1f} MB")
        print(f"  … plus {sum(1 for f in files if f.stat().st_size <= 1e6)} small source files")
        return

    try:
        from huggingface_hub import HfApi
    except ImportError:
        sys.exit("Install the Hugging Face client first:  pip install huggingface_hub")

    api = HfApi()
    try:
        user = api.whoami()["name"]
    except Exception:
        sys.exit("Not logged in. Run:  hf auth login   (use a token with Write access)")
    print(f"Logged in as {user}.")

    api.create_repo(a.space, repo_type="space", space_sdk="docker", private=a.private, exist_ok=True)
    print("Uploading (the first time takes a few minutes: the models and corpus are about 400 MB)…")
    api.upload_folder(
        repo_id=a.space, repo_type="space", folder_path=ROOT,
        allow_patterns=ALLOW, ignore_patterns=IGNORE, delete_patterns=["src/**", "frontend/**"],
        commit_message="Deploy ReviewLens",
    )
    api.upload_file(repo_id=a.space, repo_type="space", path_or_fileobj=SPACE_CARD.format(source=a.source).encode(),
                    path_in_repo="README.md", commit_message="Space card")
    for k, v in keys.items():
        api.add_space_secret(a.space, k, v)
    owner, name = a.space.split("/", 1)
    print(f"\nDone. The Space is building now (about 10 minutes the first time):\n"
          f"  build logs  https://huggingface.co/spaces/{a.space}\n"
          f"  your app    https://{owner.lower()}-{name.lower().replace('_', '-').replace('.', '-')}.hf.space")


if __name__ == "__main__":
    main()
