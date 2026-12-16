"""Local server for the project (replaces the Live Server extension).

    pip install flask
    python server.py

Then open http://localhost:8080  (admin page: http://localhost:8080/admin/)
"""
import mimetypes
from pathlib import Path

from flask import Flask, abort, redirect, request, send_from_directory

HOST = "127.0.0.1"   # "0.0.0.0" would let other devices on your network connect too
PORT = 8080
ROOT = Path(__file__).resolve().parent

# Windows can map .js to text/plain, which breaks <script type="module">.
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")

# Files that are never served (dotfiles like .git and __pycache__ are blocked too).
HIDDEN_FILES = {"server.py", "requirements.txt"}

app = Flask(__name__, static_folder=None)


def is_hidden(rel: Path) -> bool:
    return rel.name in HIDDEN_FILES or any(
        part.startswith(".") or part == "__pycache__" for part in rel.parts
    )


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve(path):
    rel = Path(path)
    if is_hidden(rel):
        abort(404)

    target = (ROOT / rel).resolve()
    if target != ROOT and ROOT not in target.parents:   # never leave the project folder
        abort(404)

    if target.is_dir():
        if path and not path.endswith("/"):
            return redirect(request.path + "/")          # so relative links keep working
        target = target / "index.html"
        rel = target.relative_to(ROOT)

    if not target.is_file():
        abort(404)
    return send_from_directory(ROOT, rel.as_posix())


@app.after_request
def no_cache(resp):
    # While developing, always re-fetch so edited .js files show up on reload.
    resp.headers["Cache-Control"] = "no-store"
    return resp


if __name__ == "__main__":
    print(f"Serving {ROOT}")
    print(f"  game:  http://localhost:{PORT}/")
    print(f"  admin: http://localhost:{PORT}/admin/")
    app.run(host=HOST, port=PORT)
