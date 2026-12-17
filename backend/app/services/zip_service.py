from __future__ import annotations

import io
import zipfile
from pathlib import Path
from typing import Dict, List, Set, Tuple

IGNORED_SEGMENTS = {
    "node_modules",
    ".git",
    "dist",
    "build",
    "__pycache__",
    ".venv",
    "venv",
    ".next",
    ".pytest_cache",
}


def extract_zip_source_files(
    raw_bytes: bytes,
    allowed_text_extensions: Set[str],
    max_files: int = 100,
    max_uncompressed_bytes: int = 6 * 1024 * 1024,
) -> Tuple[List[Dict[str, str]], List[str]]:
    """
    Safely extract source/document text files from an uploaded ZIP archive.
    Guards against Zip-Slip path traversal and zip bombs.
    """
    extracted: List[Dict[str, str]] = []
    skipped: List[str] = []
    total_uncompressed = 0

    try:
        zf = zipfile.ZipFile(io.BytesIO(raw_bytes))
    except zipfile.BadZipFile as exc:
        raise ValueError("The uploaded file is not a valid ZIP archive.") from exc

    with zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            clean_path = info.filename.replace("\\", "/").lstrip("/")
            parts = [p for p in clean_path.split("/") if p]
            if not parts or ".." in parts:
                skipped.append(info.filename)
                continue
            if any(seg in IGNORED_SEGMENTS for seg in parts):
                continue

            ext = Path(clean_path).suffix.lower()
            if ext not in allowed_text_extensions:
                skipped.append(clean_path)
                continue

            if len(extracted) >= max_files:
                skipped.append(clean_path)
                continue

            if info.file_size > 512 * 1024:
                skipped.append(clean_path)
                continue

            total_uncompressed += info.file_size
            if total_uncompressed > max_uncompressed_bytes:
                raise ValueError("ZIP archive uncompressed contents exceed the 6 MB limit.")

            raw_member = zf.read(info)
            try:
                text = raw_member.decode("utf-8")
            except UnicodeDecodeError:
                text = raw_member.decode("latin-1", errors="replace")

            extracted.append({"path": clean_path, "content": text})

    return extracted, skipped
