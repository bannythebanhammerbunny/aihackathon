"""Local server for the project (replaces the Live Server extension).

    pip install flask
    python server.py

Then open http://localhost:8080  (admin page: http://localhost:8080/admin/engine_test.html)
"""
import hashlib
import mimetypes
import os
import random
from datetime import date, datetime, timezone
from pathlib import Path

from flask import Flask, abort, jsonify, redirect, request, send_from_directory

HOST = "127.0.0.1"   # "0.0.0.0" would let other devices on your network connect too
PORT = 8080
ROOT = Path(__file__).resolve().parent

# Windows can map .js to text/plain, which breaks <script type="module">.
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("audio/mpeg", ".mp3")
mimetypes.add_type("audio/wav", ".wav")
mimetypes.add_type("audio/ogg", ".ogg")

# Files that are never served (dotfiles like .git and __pycache__ are blocked too).
HIDDEN_FILES = {"server.py", "requirements.txt"}

# Daily challenge config
EPOCH_DATE = date(2026, 12, 16)  # Day #1
DAILY_SALT = os.environ.get("DAILY_SALT", "dev-local-salt-change-me")
DIFFICULTIES = ("easy", "normal", "hard", "lunatic")

# One entry per logical spell. Designated pairs count as one entry spanning Easy–Lunatic.
SPELL_POOL = [
    # --- Rumia (confirmed from source files) ---
    {"bossId": "rumia", "patternId": "moonlight_ray", "difficulties": ("hard", "lunatic")},
    {"bossId": "rumia", "patternId": "night_bird",    "difficulties": DIFFICULTIES},
    {"bossId": "rumia", "patternId": "demarcation",   "difficulties": DIFFICULTIES},

    # --- Cirno (paired parent ID confirmed; non-paired IDs & Easy behavior unverified) ---
    {"bossId": "cirno", "patternId": "icicle_hail",      "difficulties": DIFFICULTIES},
    {"bossId": "cirno", "patternId": "perfect_freeze",   "difficulties": DIFFICULTIES},
    {"bossId": "cirno", "patternId": "diamond_blizzard", "difficulties": ("normal", "hard", "lunatic")},

    # --- Meiling (paired parent IDs confirmed; non-paired IDs & Easy behavior unverified) ---
    {"bossId": "meiling", "patternId": "sweetflower_selaginella", "difficulties": DIFFICULTIES},
    {"bossId": "meiling", "patternId": "rainbow_wind_chime",      "difficulties": DIFFICULTIES},
    {"bossId": "meiling", "patternId": "dream_vine",              "difficulties": ("normal", "hard", "lunatic")},
    {"bossId": "meiling", "patternId": "rain_dance",              "difficulties": DIFFICULTIES},
    {"bossId": "meiling", "patternId": "colorful_typhoon",        "difficulties": ("hard", "lunatic")},
]

app = Flask(__name__, static_folder=None)


def is_hidden(rel: Path) -> bool:
    return rel.name in HIDDEN_FILES or any(
        part.startswith(".") or part == "__pycache__" for part in rel.parts
    )


def pick_daily(day: date) -> dict:
    if not SPELL_POOL:
        raise RuntimeError("SPELL_POOL is empty")

    # Use SHA-256 instead of Python's hash() so the seed stays stable across restarts.
    date_str = day.isoformat()
    digest = hashlib.sha256(f"{DAILY_SALT}:{date_str}".encode("utf-8")).digest()
    rng = random.Random(int.from_bytes(digest, "big"))

    primary = rng.choice(SPELL_POOL)
    missing = [d for d in DIFFICULTIES if d not in primary["difficulties"]]

    secondary = None
    if "easy" in missing:
        # Prefer a backup spell covering every missing difficulty (always includes Easy).
        fallback_pool = [
            s for s in SPELL_POOL
            if all(d in s["difficulties"] for d in missing)
        ] or [s for s in SPELL_POOL if "easy" in s["difficulties"]]

        if not fallback_pool:
            raise RuntimeError("SPELL_POOL has no Easy-compatible spell for fallback")
        secondary = rng.choice(fallback_pool)

    def serialize(entry):
        return {
            "bossId": entry["bossId"],
            "patternId": entry["patternId"],
            "difficulties": list(entry["difficulties"]),
        }

    next_day = date.fromordinal(day.toordinal() + 1)
    return {
        "date": date_str,
        "dayNumber": (day - EPOCH_DATE).days + 1,
        "resetsAt": f"{next_day.isoformat()}T00:00:00Z",
        "primary": serialize(primary),
        "secondary": serialize(secondary) if secondary else None,
    }


@app.route("/api/daily")
def api_daily():
    raw_date = request.args.get("date", "").strip()
    if raw_date:
        try:
            if len(raw_date) != 10 or raw_date[4] != "-" or raw_date[7] != "-":
                raise ValueError
            target_day = date.fromisoformat(raw_date)
            if target_day >= date.max:
                raise ValueError
        except ValueError:
            return jsonify({"error": "Invalid date; expected YYYY-MM-DD"}), 400
    else:
        target_day = datetime.now(timezone.utc).date()
    return jsonify(pick_daily(target_day))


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
    print(f"  home:  http://localhost:{PORT}/")
    print(f"  game:  http://localhost:{PORT}/game.html")
    print(f"  api:   http://localhost:{PORT}/api/daily")
    print(f"  admin: http://localhost:{PORT}/admin/engine_test.html")
    app.run(host=HOST, port=PORT)