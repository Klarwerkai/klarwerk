"""Health on the configured Unix socket or local TCP listener."""
import http.client
import json
import os
import socket


class LocalSocket(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(os.environ["TRANSLATOR_SOCKET"])


if __name__ == "__main__":
    if os.environ.get("TRANSLATOR_SOCKET"):
        client = LocalSocket("localhost", timeout=2)
    else:
        client = http.client.HTTPConnection("127.0.0.1", int(os.environ.get("TRANSLATOR_PORT", "5000")), timeout=2)
    try:
        client.request("GET", "/health")
        response = client.getresponse()
        ready = response.status == 200 and json.load(response).get("status") == "ok"
    finally:
        client.close()
    raise SystemExit(0 if ready else 1)
