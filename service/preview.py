"""Loopback-only preview of the browser-storage edition."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import mimetypes

ROOT = Path(__file__).resolve().parents[1]


class Preview(BaseHTTPRequestHandler):
    def do_GET(self):
        path = unquote(urlsplit(self.path).path).lstrip("/") or "index.html"
        file = (ROOT / path).resolve()
        public = file == ROOT / "index.html" or (
            file.parent == ROOT and file.suffix in {".css", ".js"}
        ) or file.is_relative_to(ROOT / "vendor")
        if not public or not file.is_file():
            self.send_error(404)
            return
        data = file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript" if file.suffix in (".js",".mjs") else mimetypes.guess_type(file.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    print("http://127.0.0.1:18774/")
    ThreadingHTTPServer(("127.0.0.1", 18774), Preview).serve_forever()
