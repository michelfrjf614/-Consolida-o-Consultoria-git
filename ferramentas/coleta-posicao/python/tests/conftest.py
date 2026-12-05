import functools
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]
PYTHON = Path(__file__).resolve().parents[1]


class _Silencioso(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@pytest.fixture(scope="session")
def portal():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Silencioso, directory=str(RAIZ / "teste" / "portal-ficticio")))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()


@pytest.fixture
def config(portal, tmp_path):
    cfg = json.loads((RAIZ / "config.exemplo.json").read_text(encoding="utf-8"))
    cfg["url_login"] = f"{portal}/login.html"
    cfg["tempo_limite_ms"] = 8000
    caminho = tmp_path / "config.json"
    caminho.write_text(json.dumps(cfg), encoding="utf-8")
    return caminho


@pytest.fixture
def ambiente():
    env = {k: v for k, v in os.environ.items() if not k.startswith(("PORTAL_", "COLETA_", "WEB_"))}
    if "CHROMIUM_PATH" not in env and Path("/opt/pw-browsers/chromium").exists():
        env["CHROMIUM_PATH"] = "/opt/pw-browsers/chromium"
    return env
