#!/usr/bin/env python3
"""Outlier, a local web app. Run:  python3 server.py   then open http://localhost:4173"""
import json, re, sys, threading, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

import pipeline as p

PORT = 4173
WEB = Path(__file__).resolve().parent / "web"
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".svg": "image/svg+xml"}
ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,80}$")
LIVE = {}                      # run id -> list of events, kept in memory while the app is open
LOCK = threading.Condition()


def start(run_id):
    """Run the pipeline in the background. One at a time, so costs stay predictable."""
    with LOCK:
        if any(ev and ev[-1]["type"] not in ("done", "failed") for ev in LIVE.values()):
            raise p.PipelineError("A run is already going. Let it finish first.")
        LIVE[run_id] = [{"type": "queued"}]

    def emit(kind, **data):
        with LOCK:
            LIVE[run_id].append(dict(data, type=kind))
            LOCK.notify_all()

    def work():
        try:
            p.execute(p.RUNS / run_id, emit)
        except p.PipelineError as e:
            emit("failed", text=str(e), can_resume=(p.RUNS / run_id / "videos.json").exists())
        except Exception as e:  # keep the page informed whatever happens
            print("Unexpected:", repr(e), file=sys.stderr)
            emit("failed", text=f"Something broke: {type(e).__name__}. Details are in the terminal.",
                 can_resume=(p.RUNS / run_id / "videos.json").exists())
    threading.Thread(target=work, daemon=True).start()


def new_run(body):
    niche, brand = str(body.get("niche", "")).strip()[:80], str(body.get("brand", "")).strip()[:1200]
    if len(niche) < 2:
        raise p.PipelineError("Type a niche to search for.")
    if len(brand) < 20:
        raise p.PipelineError("Describe your brand in a sentence or two, so the scripts are about you.")
    videos, winners = min(40, max(10, int(body.get("videos", 24)))), min(6, max(1, int(body.get("winners", 4))))
    price, left = p.estimate(videos, winners, 15), p.budget()["left"]
    if price > left:
        raise p.PipelineError(f"This run needs about ${price:.2f}, and Apify has ${left:.2f} left this month.")
    cfg = {"niche": niche, "brand": brand, "videos": videos, "winners": winners, "comments": 15,
           "cap": round(min(price * 1.5, left), 3)}
    slug = re.sub(r"[^a-z0-9]+", "-", niche.lower()).strip("-")[:40] or "run"
    run_id = f"{slug}-{time.strftime('%m%d-%H%M%S')}"
    (p.RUNS / run_id).mkdir(parents=True)
    p.save(p.RUNS / run_id / "config.json", cfg)
    start(run_id)
    return run_id


def whole_run(run_id):
    r = p.RUNS / run_id
    ranked = p.load(r / "ranked.json") or {}
    videos = p.load(r / "videos.json") or []
    for v in videos:
        v.pop("transcript", None)
    scripts = {v: s for v in ranked.get("winners", []) for s in [p.load(r / "scripts" / f"{v}.json")] if s}
    return {"id": run_id, "config": p.load(r / "config.json"), "videos": videos, "ranked": ranked,
            "comments": p.load(r / "comments.json") or {}, "scripts": scripts, "summary": p.load(r / "summary.json")}


def list_runs():
    out = []
    for r in p.RUNS.glob("*/summary.json"):
        cfg, s = p.load(r.parent / "config.json"), p.load(r)
        out.append({"id": r.parent.name, "niche": cfg["niche"], "finished": s["finished"], "cost": s["cost"],
                    "scripts": s["scripts"]})
    return sorted(out, key=lambda x: x["finished"], reverse=True)


class App(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def send(self, body, status=200, kind="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(data)

    def local(self):
        """Only pages served by this app may use it, because a run spends real credit."""
        hosts = {f"localhost:{self.server.server_port}", f"127.0.0.1:{self.server.server_port}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in hosts and (origin is None or urlparse(origin).netloc in hosts)

    def file(self, path, root):
        path = path.resolve()
        if root.resolve() in path.parents and path.is_file() and path.suffix in TYPES:
            return self.send(path.read_bytes(), kind=TYPES[path.suffix])
        self.send({"error": "Not found"}, 404)

    def do_GET(self):
        if not self.local():
            return self.send({"error": "Local use only"}, 403)
        path = urlparse(self.path).path
        parts = path.strip("/").split("/")
        try:
            if path == "/":
                return self.file(WEB / "index.html", WEB)
            if path in ("/style.css", "/app.js"):
                return self.file(WEB / path[1:], WEB)
            if parts[0] == "fonts" and len(parts) == 2:
                return self.file(WEB / "fonts" / parts[1], WEB)
            if path == "/api/budget":
                return self.send(p.budget())
            if path == "/api/runs":
                active = [k for k, ev in LIVE.items() if ev[-1]["type"] not in ("done", "failed")]
                return self.send({"runs": list_runs(), "active": active[0] if active else None})
            if len(parts) == 3 and ID.match(parts[2]) and (p.RUNS / parts[2]).is_dir():
                if parts[:2] == ["api", "run"]:
                    return self.send(whole_run(parts[2]))
                if parts[:2] == ["api", "events"]:
                    return self.stream(parts[2])
            if len(parts) == 3 and parts[0] == "cover" and ID.match(parts[1]) and re.match(r"^\d+\.jpg$", parts[2]):
                return self.file(p.RUNS / parts[1] / "covers" / parts[2], p.RUNS)
            self.send({"error": "Not found"}, 404)
        except p.PipelineError as e:
            self.send({"error": str(e)}, 502)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def stream(self, run_id):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        sent = int(self.headers.get("Last-Event-ID") or 0)
        while True:
            with LOCK:
                if len(LIVE.get(run_id, [])) <= sent:
                    LOCK.wait(15)
                batch = LIVE.get(run_id, [])[sent:]
            for ev in batch:
                sent += 1
                self.wfile.write(f"id: {sent}\ndata: {json.dumps(ev, ensure_ascii=False)}\n\n".encode())
            if not batch:
                self.wfile.write(b": still here\n\n")
            self.wfile.flush()
            if (batch and batch[-1]["type"] in ("done", "failed")) or run_id not in LIVE:
                self.close_connection = True
                return

    def do_POST(self):
        if not self.local() or "application/json" not in (self.headers.get("Content-Type") or ""):
            self.close_connection = True      # the body was not read, so this connection cannot be reused
            return self.send({"error": "Local use only"}, 403)
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 20000)) or "{}")
            parts = urlparse(self.path).path.strip("/").split("/")
            if parts == ["api", "run"]:
                return self.send({"id": new_run(body)})
            if parts[:2] == ["api", "resume"] and len(parts) == 3 and ID.match(parts[2]) and (p.RUNS / parts[2]).is_dir():
                start(parts[2])
                return self.send({"id": parts[2]})
            self.send({"error": "Not found"}, 404)
        except p.PipelineError as e:
            self.send({"error": str(e)}, 400)
        except (ValueError, TypeError):
            self.send({"error": "That request did not make sense."}, 400)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else PORT
    srv = ThreadingHTTPServer(("127.0.0.1", port), App)
    srv.daemon_threads = True
    print(f"Outlier is open at http://localhost:{port}   (Ctrl+C to stop)")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.6, webbrowser.open, [f"http://localhost:{port}"]).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
