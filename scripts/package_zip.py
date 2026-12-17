import os
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
zip_path = root / "gamers-coding-studio.zip"
exclude_dirs = {"node_modules", "__pycache__", ".pytest_cache", "dist", ".venv", ".git"}
exclude_ext = {".pyc", ".db", ".zip"}
exclude_names = {".env"}

if zip_path.exists():
    zip_path.unlink()

count = 0
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in exclude_dirs]
        for fn in filenames:
            if fn in exclude_names or (fn.startswith(".env.") and fn != ".env.example"):
                continue
            fp = Path(dirpath) / fn
            if fp.suffix in exclude_ext:
                continue
            zf.write(fp, fp.relative_to(root))
            count += 1

print(f"Packaged {count} files -> {zip_path} ({zip_path.stat().st_size} bytes)")
