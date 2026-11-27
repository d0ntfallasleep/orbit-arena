"""Запуск із кореня репозиторію: python3 tools/rss.py (macOS або Linux)."""
import csv
import http.client
import os
from pathlib import Path
import subprocess
import tempfile
import time

with tempfile.TemporaryDirectory() as tmp:
    row = b'{"t":1,"type":"chat","text":"RSS sample"}\n'
    block = row * (1024 * 1024 // len(row))
    with open(Path(tmp) / "sample.ndjson", "wb") as out:
        for _ in range(201):
            out.write(block)
    proc = subprocess.Popen(["node", "server/main.js"], env={**os.environ, "PORT":"4387", "LOG_DIR":tmp})
    try:
        for _ in range(80):
            if proc.poll() is not None:
                raise RuntimeError("Server exited")
            try:
                c = http.client.HTTPConnection("127.0.0.1", 4387, timeout=2)
                c.request("GET", "/health")
                c.getresponse().read()
                c.close()
                break
            except OSError:
                time.sleep(.1)
        c = http.client.HTTPConnection("127.0.0.1", 4387)
        c.request("GET", "/api/replays/sample")
        response = c.getresponse()
        assert response.status == 200
        start = time.monotonic()
        received = 0
        samples = []
        while True:
            chunk = response.read(256 * 1024)
            if not chunk:
                break
            received += len(chunk)
            elapsed = time.monotonic() - start
            if not samples or elapsed >= samples[-1][0] + 0.95:
                kib = int(subprocess.check_output(["ps","-o","rss=","-p",str(proc.pid)]))
                samples.append((round(elapsed,2), round(kib/1024,2)))
            time.sleep(max(0, received / (4 * 1024**2) - elapsed))
        assert received == (Path(tmp) / "sample.ndjson").stat().st_size
        with open("docs/rss.csv","w",newline="") as f:
            w=csv.writer(f);w.writerow(["seconds","rss_mib"]);w.writerows(samples)
        print(received, "bytes;", len(samples), "samples")
    finally:
        proc.terminate()
        proc.wait(timeout=5)
