"""Internal neural reader for en/de/nl. Models are provisioned before runtime."""
import json
import hmac
import os
from pathlib import Path
import re
from threading import Lock

import ctranslate2
from lingua import Language, LanguageDetectorBuilder
import sentencepiece
from waitress import serve


LANGUAGES = {"de": Language.GERMAN, "en": Language.ENGLISH, "nl": Language.DUTCH}
PAIRS = (("de", "en"), ("en", "de"), ("nl", "en"), ("en", "nl"))
PRESERVE = re.compile(
    r"(\x60{3}[\s\S]*?(?:\x60{3}|\Z)|\x60[^\x60\n]+\x60|https?://[^\s<>]+|"
    r"(?<!\w)/(?:[\w.~:-]+/?)+|(?<!\w)--[\w-]+|\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b|"
    r"\b[a-fA-F0-9]{8,64}\b|\b\d+(?:[.,:/-]\d+)*\b|(?<=[.!?])[^\S\n]+(?=[A-ZÀ-Þ])|\n+)"
)
RETAIN_LINE = re.compile(
    r"^\s*(?:[$#]\s|(?:curl|sudo|docker|node|npm|npx|pg_restore|pg_dump|psql|bash|"
    r"SELECT|CREATE|ALTER|INSERT|UPDATE|DELETE|FROM|COPY|RUN)\s|[A-Z_]{2,}=)"
)


class Unavailable(Exception):
    pass


class Reader:
    def __init__(self, models):
        self.models = models
        for source, target in PAIRS:
            path = models / f"{source}-{target}"
            if not (path / "sentencepiece.model").is_file() or not (path / "model/model.bin").is_file():
                raise RuntimeError(f"Missing provisioned model {source}-{target}")
        self.detector = LanguageDetectorBuilder.from_languages(
            *LANGUAGES.values(), Language.FRENCH, Language.SPANISH, Language.ITALIAN
        ).with_low_accuracy_mode().build()
        self.pair = None
        self.translator = None
        self.tokenizer = None
        self.lock = Lock()

    def model(self, source, target):
        if self.pair != (source, target):
            if self.translator is not None:
                self.translator.unload_model()
            self.pair = None
            self.translator = self.tokenizer = None
            root = self.models / f"{source}-{target}"
            self.tokenizer = sentencepiece.SentencePieceProcessor(model_file=str(root / "sentencepiece.model"))
            self.translator = ctranslate2.Translator(str(root / "model"), device="cpu", compute_type="int8",
                                                    inter_threads=1, intra_threads=1)
            self.pair = (source, target)

    def convert(self, texts, source, target):
        self.model(source, target)
        # Both packages confuse the networking term "Gast" with a host machine.
        # Expand the source compound before tokenisation, keeping its normative context.
        terms = {"en": (r"\bguest Wi[\s\-‑]?Fi\b", "wireless network for guests"),
                 "de": (r"\bGastnetz(?:werk)?\b", "Netzwerk für Gäste"),
                 "nl": (r"\bgastnetwerk\b", "netwerk voor gasten")}
        if source in terms:
            term, expansion = terms[source]
            texts = [re.sub(term, expansion, text, flags=re.IGNORECASE) for text in texts]
        tokens = [self.tokenizer.encode(part, out_type=str) for part in texts]
        chunks = []
        owners = []
        for i, sequence in enumerate(tokens):
            for start in range(0, len(sequence), 220):
                chunks.append(sequence[start:start + 220])
                owners.append(i)
        result = [[] for _ in texts]
        for i, translation in zip(owners, self.translator.translate_batch(
            chunks, beam_size=2, replace_unknowns=True, max_batch_size=4, max_input_length=256, max_decoding_length=350
        )):
            hypothesis = self.tokenizer.decode(translation.hypotheses[0]).replace("▁", " ").strip()
            if not hypothesis:
                raise Unavailable()
            result[i].append(hypothesis)
        return [" ".join(parts) for parts in result]

    def read(self, text, source, target):
        lines = []
        for line in text.splitlines(keepends=True):
            if RETAIN_LINE.match(line):
                lines.append((True, line))
            else:
                lines.append((False, line))
        # Protect fenced code, inline identifiers, URLs and numbers across the whole page.
        parts = PRESERVE.split(text)
        spans = []
        positions = []
        offset = 0
        protected_lines = []
        for protected, line in lines:
            if protected:
                protected_lines.append((offset, offset + len(line)))
            offset += len(line)
        offset = 0
        for i, part in enumerate(parts):
            start = offset
            offset += len(part)
            if (i % 2 or not any(c.isalpha() for c in part)
                    or any(lo <= start < hi for lo, hi in protected_lines)):
                continue
            spans.append(part.strip())
            positions.append(i)
        if not spans:
            return text
        if len(spans) > 120:
            raise ValueError("page_too_complex")
        if not self.lock.acquire(blocking=False):
            raise Unavailable()
        try:
            if source == "auto":
                joined = " ".join(spans)
                detected = self.detector.detect_language_of(joined)
                source = next((code for code, language in LANGUAGES.items() if language == detected), None)
                if source is None:
                    raise ValueError("unsupported_source")
            if source == target:
                return text
            for src, dst in ([(source, target)] if (source, target) in PAIRS else [(source, "en"), ("en", target)]):
                spans = self.convert(spans, src, dst)
            for i, translation in zip(positions, spans):
                original = parts[i]
                parts[i] = original[:len(original) - len(original.lstrip())] + translation + original[len(original.rstrip()):]
            return "".join(parts)
        finally:
            self.lock.release()


class TranslationAPI:
    def __init__(self, reader, token_file):
        self.reader = reader
        token = token_file.read_text(encoding="ascii").strip()
        if not re.fullmatch(r"[!-~]{32,512}", token):
            raise RuntimeError("Invalid service credential")
        self.bearer = ("Bearer " + token).encode("ascii")

    def __call__(self, env, start_response):
        def reply(status, value):
            payload = json.dumps(value, ensure_ascii=False).encode("utf-8")
            start_response(status, [("Content-Type", "application/json; charset=utf-8"),
                                    ("Cache-Control", "no-store"), ("Content-Length", str(len(payload)))])
            return [payload]
        # All document requests come from the authenticated product API, never a browser origin.
        if env.get("HTTP_ORIGIN"):
            return reply("403 Forbidden", {"error": "server_only"})
        method = env.get("REQUEST_METHOD")
        path = env.get("PATH_INFO")
        if method == "GET" and path == "/health":
            return reply("200 OK", {"status": "ok", "languages": sorted(LANGUAGES)})
        if path != "/translate":
            return reply("404 Not Found", {"error": "not_found"})
        if method != "POST":
            return reply("405 Method Not Allowed", {"error": "post_required"})
        if not hmac.compare_digest(env.get("HTTP_AUTHORIZATION", "").encode("utf-8"), self.bearer):
            return reply("401 Unauthorized", {"error": "authentication_required"})
        if env.get("CONTENT_TYPE", "").split(";")[0].strip().lower() != "application/json":
            return reply("415 Unsupported Media Type", {"error": "json_required"})
        try:
            size = int(env.get("CONTENT_LENGTH") or "0")
            if not 1 <= size <= 16384:
                return reply("413 Payload Too Large", {"error": "body_size"})
            req = json.loads(env["wsgi.input"].read(size).decode("utf-8"))
            if not isinstance(req, dict):
                raise ValueError()
            text, source, target = req.get("q"), req.get("source"), req.get("target")
            if (not isinstance(text, str) or not text.strip() or len(text) > 2000
                    or source not in (*LANGUAGES, "auto") or target not in tuple(LANGUAGES)
                    or req.get("format") != "text"):
                raise ValueError()
            translated = self.reader.read(text, source, target)
        except (ValueError, UnicodeError, TypeError):
            return reply("422 Unprocessable Entity", {"error": "unsupported_input"})
        except (Unavailable, RuntimeError):
            return reply("503 Service Unavailable", {"error": "translation_unavailable"})
        return reply("200 OK", {"translatedText": translated})


if __name__ == "__main__":
    models = Path(os.environ.get("TRANSLATOR_MODELS", Path(__file__).with_name("models")))
    key_path = Path(os.environ.get("KLARWERK_LESEUEBERSETZER_TOKEN_FILE", "/run/secrets/klarwerk_leseuebersetzung"))
    api = TranslationAPI(Reader(models), key_path)
    unix_socket = os.environ.get("TRANSLATOR_SOCKET")
    listener = ({"unix_socket": unix_socket, "unix_socket_perms": "660"} if unix_socket else
                {"host": os.environ.get("TRANSLATOR_BIND", "127.0.0.1"),
                 "port": int(os.environ.get("TRANSLATOR_PORT", "5000"))})
    serve(api, **listener, threads=3,
          max_request_body_size=16384, connection_limit=12, channel_timeout=40, expose_tracebacks=False)
