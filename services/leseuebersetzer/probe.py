"""Commission an offline worker from a separate read-only client using synthetic passages."""
import http.client
import json
import os
from pathlib import Path
import socket
import time


class ReaderSocket(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(os.environ.get("TRANSLATOR_SOCKET", "/run/klarwerk-translation/socket/reader.sock"))


def request(path, data=None, token=None, extra=None):
    client = ReaderSocket("localhost", timeout=40)
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    headers.update(extra or {})
    try:
        client.request("GET" if data is None else "POST", path,
                       body=json.dumps(data).encode() if data is not None else None, headers=headers)
        response = client.getresponse()
        return response.status, response.getheader("Cache-Control"), json.load(response)
    finally:
        client.close()


if __name__ == "__main__":
    token = Path(os.environ.get("KLARWERK_LESEUEBERSETZER_TOKEN_FILE",
                                "/run/klarwerk-translation/service.token")).read_text().strip()
    codes = ("en", "de", "nl")
    sentences = ("Guest Wi-Fi must not provide access to the internal staff network.",
                 "Das Gastnetz darf keinen Zugriff auf das interne Netz der Mitarbeitenden erlauben.",
                 "Het gastnetwerk mag geen toegang geven tot het interne personeelsnetwerk.")
    on_negative = {"en": ("not", "no access"), "de": ("nicht", "kein"), "nl": ("geen", "niet")}
    systems = {"en": ("guest", "visitor"), "de": ("gast", "gäste", "besucher"), "nl": ("gast", "bezoek")}
    sample = {"q": sentences[0], "source": "auto", "target": "de", "format": "text"}
    assert request("/health")[0] == 200
    assert request("/translate", sample)[0] == 401
    assert request("/translate", sample, "unrelated" * 6)[0] == 401
    assert request("/translate", sample, token, {"Origin": "https://example.invalid"})[0] == 403
    assert request("/translate", dict(sample, q="x" * 2001), token)[0] == 422
    assert request("/translate", dict(sample, target="fr"), token)[0] == 422
    durations = []
    for source, passage in zip(codes, sentences):
        for target in codes:
            start = time.monotonic()
            status, cache, out = request("/translate", dict(sample, q=passage, target=target), token)
            translated = out.get("translatedText", "")
            assert status == 200 and cache == "no-store" and translated, (source, target, status)
            assert "▁" not in translated
            assert any(word in translated.lower() for word in on_negative[target]), (source, target, "negation")
            assert any(word in translated.lower() for word in systems[target]), (source, target, "subject", translated)
            if source == target:
                assert translated == passage
            durations.append(round(time.monotonic() - start, 3))
    technical = sentences[0] + "\n\n`KLARWERK_FLAG` 42\n\nSELECT current_database();\nhttps://example.invalid/evidence"
    out = request("/translate", dict(sample, q=technical), token)[2]["translatedText"]
    for token_text in ("`KLARWERK_FLAG`", "42", "SELECT current_database();", "https://example.invalid/evidence"):
        assert token_text in out
    print(json.dumps({"health": True, "serviceAuthentication": True, "deniedInvalid": True,
                      "deniedBrowserOrigin": True, "boundedInput": True, "roundTrips": len(durations),
                      "negationAndSubject": True, "technicalLiterals": True,
                      "secondsPerPassage": durations}))
