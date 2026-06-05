"""Local dev server that disables caching, so edits always load fresh.

Plain `python -m http.server` lets the browser heuristically cache JS modules, which
causes stale/mixed module versions during development. This sends no-store on every
response. Usage:  python tools/devserver.py [port]   (default 5510)

This is a DEV-ONLY helper — production (GitHub Pages) caching is fine and desired.
"""
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5510
ROOT = os.path.join(os.path.dirname(__file__), "..")


class NoCacheHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


# ThreadingHTTPServer: the page pulls ~20 modules in parallel; a single-threaded
# server deadlocks on keep-alive connections.
ThreadingHTTPServer.allow_reuse_address = True
with ThreadingHTTPServer(("", PORT), NoCacheHandler) as httpd:
    print(f"no-cache dev server on http://localhost:{PORT}")
    httpd.serve_forever()
