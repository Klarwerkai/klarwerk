"""Build-time only. Pin the four offline Argos assets and extract only runtime files."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
from urllib.request import Request, urlopen
from zipfile import ZipFile


def install(model, target, cache):
    name = f"translate-{model['from']}_{model['to']}-{model['version']}"
    package = cache / f"{model['from']}-{model['to']}.argosmodel"
    if not package.exists():
        url = f"https://argos-net.com/v1/{name}.argosmodel"
        request = Request(url, headers={"User-Agent": "Klarwerk-Offline-Reader/1.0"})
        with urlopen(request, timeout=60) as response, tempfile.NamedTemporaryFile(dir=cache) as output:
            shutil.copyfileobj(response, output)
            output.flush()
            shutil.copyfile(output.name, package)
    digest = hashlib.sha256()
    with package.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != model["sha256"]:
        raise ValueError(f"{name}: archive checksum mismatch")
    destination = target / f"{model['from']}-{model['to']}"
    with ZipFile(package) as archive:
        for leaf in ("model/config.json", "model/model.bin", "model/shared_vocabulary.json",
                     "sentencepiece.model", "README.md", "metadata.json"):
            path = destination / leaf
            path.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(f"{name}/{leaf}") as source, path.open("wb") as output:
                shutil.copyfileobj(source, output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path)
    parser.add_argument("--cache", type=Path)
    args = parser.parse_args()
    models = json.loads(Path(__file__).with_name("models.json").read_text())
    with tempfile.TemporaryDirectory() as temp:
        cache = args.cache or Path(temp)
        cache.mkdir(parents=True, exist_ok=True)
        for model in models:
            install(model, args.target, cache)
