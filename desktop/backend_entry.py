from __future__ import annotations

import os
import runpy
import sys
from pathlib import Path

# When frozen with PyInstaller --noconsole on Windows (runw.exe), stdout/stderr are None.
# Provide safe sinks before importing libraries (e.g., uvicorn) that inspect stream attributes.
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8")


def _run_engine_script_mode() -> bool:
    if len(sys.argv) >= 3 and sys.argv[1] == "--engine-script":
        script_path = sys.argv[2]
        sys.argv = [script_path, *sys.argv[3:]]
        runpy.run_path(script_path, run_name="__main__")
        return True
    return False


if __name__ == "__main__":
    if not _run_engine_script_mode():
        if getattr(sys, "frozen", False):
            bundle_dir = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
            sys.path.insert(0, str(bundle_dir))
        else:
            res_root = Path(__file__).resolve().parents[1]
            sys.path.insert(0, str(res_root / "backend"))

        import uvicorn
        from app.main import app  # noqa: E402

        port = int(os.getenv("GAMERS_CODING_PORT", "18420"))
        host = os.getenv("GAMERS_CODING_HOST", "127.0.0.1")
        uvicorn.run(app, host=host, port=port, log_config=None)
