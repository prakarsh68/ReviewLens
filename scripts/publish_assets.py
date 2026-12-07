"""Upload your trained models and review corpus to a free Hugging Face dataset repository.

Hosted deployments (Render, see render.yaml) download them from there, because they are too big for git.

    pip install huggingface_hub
    hf auth login                                        # a token with "Write" access
    python scripts/publish_assets.py YOUR-USERNAME/reviewlens-assets

Only what the website needs is uploaded (~180 MB): the classic models, the topic models, the search index and a
slimmed copy of the corpus (cleaned text only; your cached live searches are left out). The two Keras models and
the Word2Vec vectors stay on your machine. Run it again after retraining. --dry-run lists the files and stops.
"""

from __future__ import annotations

import argparse
import shutil
import sqlite3
import sys
import tempfile
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP = {".gitkeep", "cnn_lstm.keras", "lstm.keras", "w2v_cbow.model", "w2v_skipgram.model"}


def slim_corpus(src: Path, dst: Path) -> None:
    """Copy of the corpus without the raw review text (the site only reads the cleaned text) or live caches."""
    shutil.copyfile(src, dst)
    with closing(sqlite3.connect(dst)) as con:
        con.execute("UPDATE reviews SET text = ''")
        con.execute("DROP TABLE IF EXISTS live_cache")
        con.execute("DROP TABLE IF EXISTS live_reviews")
        con.commit()
        con.execute("VACUUM")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("repo", help="YOUR-USERNAME/reviewlens-assets")
    ap.add_argument("--private", action="store_true", help="private repo (the host then needs an HF_TOKEN variable)")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    if "/" not in a.repo:
        sys.exit("Give the repository as USERNAME/NAME, e.g. jane/reviewlens-assets")
    models, db = ROOT / "models", ROOT / "data" / "processed" / "reviewlens.db"
    if not (models / "manifest.json").exists() or not db.exists():
        sys.exit("No trained models yet. Train first with ./run.sh or .\\run.ps1, then run this again.")

    with tempfile.TemporaryDirectory() as tmp:
        stage = Path(tmp)
        (stage / "models").mkdir()
        (stage / "data" / "processed").mkdir(parents=True)
        for f in sorted(models.iterdir()):
            if f.is_file() and f.name not in SKIP:
                shutil.copyfile(f, stage / "models" / f.name)
        print("Slimming the corpus…")
        slim_corpus(db, stage / "data" / "processed" / "reviewlens.db")
        (stage / "README.md").write_text(
            "---\nlicense: other\npretty_name: ReviewLens models\n---\n\n"
            "Trained models and the cleaned IMDB review corpus used by the ReviewLens website. "
            "The reviews come from the Large Movie Review Dataset (Maas et al., 2011).\n", encoding="utf-8")

        files = [f for f in stage.rglob("*") if f.is_file()]
        total = sum(f.stat().st_size for f in files) / 1e6
        for f in files:
            print(f"  {f.relative_to(stage).as_posix():<38} {f.stat().st_size / 1e6:7.1f} MB")
        print(f"{len(files)} files, {total:.0f} MB -> https://huggingface.co/datasets/{a.repo}")
        if a.dry_run:
            return

        try:
            from huggingface_hub import HfApi
        except ImportError:
            sys.exit("Install the Hugging Face client first:  pip install huggingface_hub")
        api = HfApi()
        try:
            print("Logged in as", api.whoami()["name"])
        except Exception:
            sys.exit("Not logged in. Run:  hf auth login   (use a token with Write access)")
        api.create_repo(a.repo, repo_type="dataset", private=a.private, exist_ok=True)
        print("Uploading… (a few minutes the first time)")
        api.upload_folder(repo_id=a.repo, repo_type="dataset", folder_path=stage, delete_patterns=["models/*"],
                          commit_message="Update ReviewLens models")
    print(f"\nDone. In Render, set REVIEWLENS_ASSETS_REPO = {a.repo}  (render.yaml already does if it matches).")


if __name__ == "__main__":
    main()
