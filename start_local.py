from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = ROOT_DIR / "backend"
BACKEND_SCRIPT = BACKEND_DIR / "start_local.py"


def get_backend_python() -> Path:
    if os.name == "nt":
        return BACKEND_DIR / "venv" / "Scripts" / "python.exe"
    return BACKEND_DIR / "venv" / "bin" / "python"


def main() -> int:
    backend_python = get_backend_python()

    if not BACKEND_SCRIPT.exists():
        print(f"Missing backend launcher: {BACKEND_SCRIPT}", file=sys.stderr)
        return 1

    if not backend_python.exists():
        print("Backend virtual environment was not found.", file=sys.stderr)
        print("Run this once from the project root:", file=sys.stderr)
        print("  cd backend", file=sys.stderr)
        print("  python -m venv venv", file=sys.stderr)
        print("  .\\venv\\Scripts\\activate", file=sys.stderr)
        print("  pip install -r requirements-local.txt", file=sys.stderr)
        return 1

    print("Starting backend on http://127.0.0.1:8000", flush=True)
    return subprocess.call(
        [str(backend_python), BACKEND_SCRIPT.name],
        cwd=str(BACKEND_DIR),
    )


if __name__ == "__main__":
    raise SystemExit(main())
