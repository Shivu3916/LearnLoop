import http.server
import json
import os
import urllib.error
import urllib.request
from pathlib import Path

PORT = int(os.environ.get("PORT", 8000))
ROOT_DIR = Path(__file__).resolve().parent


def load_env_key() -> str:
    """Read GROQ_API_KEY from environment or .env file."""
    if os.environ.get("GROQ_API_KEY"):
        return os.environ["GROQ_API_KEY"].strip()
    env_path = ROOT_DIR / ".env"
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("GROQ_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


class LearnLoopHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def do_GET(self):
        # Never expose .env over HTTP
        if self.path.split("?")[0] in ("/.env", "/.env.example"):
            if self.path.split("?")[0] == "/.env":
                self.send_error(403, "Forbidden")
                return
        super().do_GET()

    def do_POST(self):
        if self.path != "/api/groq":
            self.send_error(404, "Not Found")
            return

        api_key = load_env_key()
        if not api_key:
            self._send_json(500, {"error": {"message": "GROQ_API_KEY is not set in .env"}})
            return

        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)

        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=body,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "LearnLoop/1.0",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                resp_body = resp.read()
                self.send_response(resp.status)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(resp_body)
        except urllib.error.HTTPError as e:
            err_body = e.read()
            self.send_response(e.code)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(err_body)
        except Exception as e:
            self._send_json(500, {"error": {"message": str(e)}})

    def _send_json(self, status: int, payload: dict):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    print(f"LearnLoop server running at http://localhost:{PORT}")
    print("Press Ctrl+C to stop.")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), LearnLoopHandler).serve_forever()
