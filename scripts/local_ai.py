"""Optional keyless localhost inference for the preview. No weights in Git."""
from contextlib import contextmanager
from hashlib import file_digest
import os
from pathlib import Path
import platform
import secrets
import shutil
import socket
import subprocess
import tarfile
import tempfile
import time
from urllib.request import ProxyHandler, build_opener
import zipfile

# Pinned Qwen3-0.6B Q4_K_M GGUF and llama.cpp b11541 artifacts.
MODEL = "ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a"
BUILDS = {
    "ubuntu-x64": "36ca310be4405acb7ba59b32dbdce32bb9cd7b1ef95358997b7eaed2c6f0188b",
    "ubuntu-arm64": "fcd44afd8ecdd2068d0c8505c0f96fa32014b4814d0dc74947a471deddcb9998",
    "win-cpu-x64": "cdc0535d11038bb337dfba3c15682050eaa9c07aedd0f915b4c09e8a8e8c0a5c",
    "win-cpu-arm64": "8f112d39c0bde44451ae5878709fdf2196e8d680cb8cb9354ca5332337f0942b",
    "macos-arm64": "226929037cfcb956f50ae1d54bac13d3d9446d8d819c439580e1e2c00197da5e",
    "macos-x64": "f74c3e79f68e9d0099bd2adc45c72208ec9748cd39e4098eeef7e49011445565",
}


def verify(path, expected):
    with path.open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != expected:
            raise SystemExit(f"Unexpected content in {path.name}. Local AI will not start.")


def assets(npm, cache, run):
    system = {"Linux": "ubuntu", "Windows": "win-cpu", "Darwin": "macos"}.get(platform.system())
    arch = {"amd64": "x64", "x86_64": "x64", "arm64": "arm64", "aarch64": "arm64"}.get(platform.machine().lower())
    build = f"{system}-{arch}"
    if build not in BUILDS:
        raise SystemExit("Unsupported local AI platform. Use plain preview or configure a model endpoint.")
    cache.mkdir(parents=True, exist_ok=True)
    model = cache / "qwen3-0.6b-q4.gguf"
    suffix = "zip" if system == "win-cpu" else "tar.gz"
    archive = cache / f"llama-b11541-bin-{build}.{suffix}"
    if not model.exists() or not archive.exists():
        print("Installing optional local model and runtime. First download is about 500 MB.", flush=True)
        subprocess.run([npm, "install", "--ignore-scripts", "--no-fund", "--no-audit", "--no-save",
                        "--prefix", str(cache), "tripilot-model-qwen@0.1.0-alpha.1"], cwd=cache, check=True)
        packages = cache / "node_modules"
        tmp = cache / "model.tmp"
        with tmp.open("wb") as output:
            for i in range(1, 6):
                with (packages / f"tripilot-model-qwen-part-{i}/artifacts/weights.part").open("rb") as part:
                    shutil.copyfileobj(part, output)
        verify(tmp, MODEL)
        tmp.replace(model)
        source = packages / "tripilot-runtime" / "artifacts" / archive.name
        verify(source, BUILDS[build])
        shutil.copyfile(source, archive)
    verify(model, MODEL)
    verify(archive, BUILDS[build])
    if suffix == "zip":
        with zipfile.ZipFile(archive) as z:
            z.extractall(run)
    else:
        with tarfile.open(archive) as tar:
            tar.extractall(run, filter="data")
    binary = next(run.rglob("llama-server.exe" if suffix == "zip" else "llama-server"))
    return binary, model


@contextmanager
def local_ai(npm):
    cache = Path(__file__).resolve().parents[1] / "backend" / ".data" / "ai"
    with tempfile.TemporaryDirectory() as directory:
        binary, model = assets(npm, cache, Path(directory))
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        base = f"http://127.0.0.1:{port}"
        key = secrets.token_urlsafe(32)
        proc = subprocess.Popen([str(binary), "-m", str(model), "--host", "127.0.0.1", "--port", str(port),
                                 "--reasoning", "off", "-c", "8192", "-np", "1", "-t", "4",
                                 "--no-webui", "--no-slots", "--api-key", key, "--log-disable"], cwd=binary.parent)
        try:
            client = build_opener(ProxyHandler({}))
            for _ in range(120):
                if proc.poll() is not None:
                    raise SystemExit("Local model failed to start.")
                try:
                    with client.open(base + "/health", timeout=1) as response:
                        if response.status == 200:
                            break
                except OSError:
                    pass
                time.sleep(0.5)
            else:
                raise SystemExit("Local model did not become ready.")
            os.environ.update(NEXIS_LOCAL_AI="1", NEXIS_CHAT_MODEL="qwen3-0.6b",
                              NEXIS_CHAT_URL=base + "/v1/chat/completions", NEXIS_CHAT_KEY=key)
            print("Local Qwen3 model ready.", flush=True)
            yield
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=8)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
