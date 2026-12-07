"""CLI: python -m reviewlens {train,serve,download}."""

from __future__ import annotations

import argparse


def main() -> None:
    p = argparse.ArgumentParser(prog="reviewlens")
    sub = p.add_subparsers(dest="cmd", required=True)
    t = sub.add_parser("train", help="build the corpus and train every model")
    t.add_argument("--sample", type=int, default=None, help="use a balanced sample of N reviews")
    t.add_argument("--skip-deep", action="store_true", help="skip the Keras models")
    t.add_argument("--only", nargs="*", help="run only these steps")
    s = sub.add_parser("serve", help="start the API + dashboard")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8000)
    s.add_argument("--reload", action="store_true")
    sub.add_parser("download", help="download the IMDB dataset and NLTK data")
    a = p.parse_args()

    if a.cmd == "train":
        from .pipeline import run

        run(sample=a.sample, skip_deep=a.skip_deep, only=a.only)
    elif a.cmd == "serve":
        import uvicorn

        from .assets import ensure

        ensure()  # hosted deployments: fetch the models if the image was built without them

        uvicorn.run("reviewlens.api:app", host=a.host, port=a.port, reload=a.reload)
    elif a.cmd == "download":
        from .collect import download_imdb
        from .preprocess import ensure_nltk

        ensure_nltk()
        print(download_imdb())


if __name__ == "__main__":
    main()
