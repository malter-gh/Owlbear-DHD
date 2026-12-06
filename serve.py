"""Lokaler Server für die Extension: python3 serve.py (Port 5173)."""
import argparse
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_PORT = 5173
ORIGIN = "https://www.owlbear.rodeo"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        self.cors_enabled = kwargs.pop("cors_enabled", False)
        super().__init__(*args, **kwargs)

    def end_headers(self):
        if self.cors_enabled:
            self.send_header("Access-Control-Allow-Origin", ORIGIN)
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        if self.cors_enabled:
            self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Serve the Owlbear Rodeo extension locally.")
    parser.add_argument("--directory", help="Directory to serve, relative to the extension folder")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="Local HTTP port (default: 5173)")
    args = parser.parse_args()

    extension_directory = os.path.dirname(os.path.abspath(__file__))
    directory = os.path.abspath(os.path.join(extension_directory, args.directory or "."))
    cors_enabled = args.directory is not None or args.port == DEFAULT_PORT
    server = ThreadingHTTPServer(
        ("localhost", args.port),
        partial(Handler, directory=directory, cors_enabled=cors_enabled),
    )
    manifest_path = "/manifest.json"
    print(f"Manifest: http://localhost:{args.port}{manifest_path}")
    server.serve_forever()
