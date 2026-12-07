"""Hosted deployments fetch the models from a Hugging Face dataset when the image has none."""

import sys
import types

from reviewlens import assets, config


def _point_at(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "ROOT", tmp_path)
    monkeypatch.setattr(config, "MODELS_DIR", tmp_path / "models")
    monkeypatch.setattr(config, "DB_PATH", tmp_path / "data" / "processed" / "reviewlens.db")


def test_downloads_only_when_missing(tmp_path, monkeypatch):
    _point_at(tmp_path, monkeypatch)
    calls = []

    def fake_snapshot_download(repo_id, repo_type, local_dir, allow_patterns, token):
        calls.append((repo_id, repo_type, allow_patterns))
        (local_dir / "models").mkdir(parents=True)
        (local_dir / "models" / "manifest.json").write_text("{}")
        (local_dir / "data" / "processed").mkdir(parents=True)
        (local_dir / "data" / "processed" / "reviewlens.db").write_bytes(b"")

    monkeypatch.setitem(sys.modules, "huggingface_hub", types.SimpleNamespace(snapshot_download=fake_snapshot_download))
    assert assets.ensure("") is False  # nothing configured: nothing fetched
    assert assets.ensure("me/reviewlens-assets") is True
    assert calls == [("me/reviewlens-assets", "dataset", assets.FILES)]
    assert assets.ensure("me/reviewlens-assets") is True and len(calls) == 1  # already there


def test_repo_can_come_from_the_environment(tmp_path, monkeypatch):
    _point_at(tmp_path, monkeypatch)
    monkeypatch.setenv("REVIEWLENS_ASSETS_REPO", "")
    assert assets.ensure() is False
