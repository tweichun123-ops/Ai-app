"""Build the Expo Web demo, then serve the app and API on loopback only."""
from contextlib import nullcontext
from functools import partial
from local_ai import local_ai
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import shutil
from urllib.parse import urlsplit
import subprocess
import sys
from threading import Thread

ROOT = Path(__file__).resolve().parents[1]
MOBILE = ROOT / "mobile"
sys.path.insert(0, str(ROOT / "backend"))
from demo_server import JsonHandler
import push


class PreviewHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        # Old shared links retain the visible path and query in the browser.
        if re.fullmatch(r"/invite/NX[A-Z0-9]{4,10}/?", urlsplit(self.path).path, re.I):
            self.path = "/index.html"
        return super().send_head()


def main():
    npm = shutil.which("npm")
    if not npm:
        sys.exit("Install Node.js with npm before starting the preview.")
    os.environ.update(
        EXPO_PUBLIC_API_URL="http://127.0.0.1:8000",
        NEXIS_WEB_ORIGINS="http://127.0.0.1:8081,http://localhost:8081",
        NEXIS_DEMO_OTP="1",
        EXPO_NO_TELEMETRY="1",
    )
    os.environ.setdefault("NEXIS_WEB_URL", "http://127.0.0.1:8081")
    required = ("expo", "expo-secure-store", "expo-speech", "expo-speech-recognition", "expo-notifications", "expo-asset")
    if "--install" in sys.argv or any(not (MOBILE / "node_modules" / dep).is_dir() for dep in required):
        subprocess.run([npm, "ci", "--no-audit", "--no-fund"], cwd=MOBILE, check=True)
    subprocess.run([npm, "run", "export:web", "--", "--max-workers", "3"], cwd=MOBILE, check=True)
    static = partial(PreviewHandler, directory=str(MOBILE / "dist"))
    model = local_ai(npm) if "--local-ai" in sys.argv else nullcontext()
    with model, ThreadingHTTPServer(("127.0.0.1", 8000), JsonHandler) as api, \
            ThreadingHTTPServer(("127.0.0.1", 8081), static) as web:
        worker = push.start_worker()
        Thread(target=api.serve_forever, daemon=True).start()
        print("Open http://127.0.0.1:8081/ — demo codes appear here. Ctrl+C to stop.", flush=True)
        try:
            web.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            worker.set()
            api.shutdown()


if __name__ == "__main__":
    main()
