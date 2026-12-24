from __future__ import annotations

import io
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Dict, Optional

from PIL import Image, ImageOps

SERVICE_DIR = Path(__file__).resolve().parent
WIN_OCR_SCRIPT = SERVICE_DIR / "win_ocr.ps1"

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"}
DOCUMENT_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}


def _run_windows_ocr(image_path: Path) -> str:
    if os.name != "nt" or not WIN_OCR_SCRIPT.exists():
        return ""
    ps_bin = shutil.which("powershell") or shutil.which("pwsh")
    if not ps_bin:
        return ""
    try:
        proc = subprocess.run(
            [ps_bin, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(WIN_OCR_SCRIPT), "-ImagePath", str(image_path)],
            capture_output=True,
            text=True,
            timeout=20,
            encoding="utf-8",
            errors="replace",
        )
    except (subprocess.TimeoutExpired, OSError):
        return ""
    if proc.returncode == 0:
        return proc.stdout.strip()
    return ""


def _run_tesseract_ocr(image_path: Path) -> str:
    tess = shutil.which("tesseract")
    if not tess:
        return ""
    try:
        proc = subprocess.run(
            [tess, str(image_path), "stdout", "--psm", "6"],
            capture_output=True,
            text=True,
            timeout=15,
            encoding="utf-8",
            errors="replace",
        )
    except (subprocess.TimeoutExpired, OSError):
        return ""
    if proc.returncode == 0:
        return proc.stdout.strip()
    return ""


def _assess_text_clarity(extracted: str) -> bool:
    """Return True when extracted text is too empty or noisy to safely interpret as a coding question."""
    cleaned = (extracted or "").strip()
    if len(cleaned) < 15:
        return True
    alpha_count = sum(1 for ch in cleaned if ch.isalpha())
    word_count = len([w for w in cleaned.split() if any(c.isalpha() for c in w)])
    return alpha_count < 12 or word_count < 3


def extract_text_from_image(raw_bytes: bytes, filename: str) -> Dict[str, Any]:
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.load()
    except Exception as exc:
        raise ValueError(f"Could not open image '{filename}': {exc}") from exc

    width, height = img.size
    rgb = ImageOps.exif_transpose(img).convert("RGB")
    # Dark-mode screenshots (white text on dark IDE/LeetCode UI) OCR far better when inverted
    gray_sample = rgb.convert("L")
    # Compute average luminance without calling the deprecated getdata().
    # np.mean on the pixel array is faster and warning-free.
    import numpy as _np
    avg_luma = float(_np.array(gray_sample).mean())
    if avg_luma < 110:
        rgb = ImageOps.invert(rgb)

    # Upscale small screenshots for noticeably better OCR accuracy
    if rgb.width < 1100:
        scale = 2
        rgb = rgb.resize((rgb.width * scale, rgb.height * scale), Image.Resampling.LANCZOS)

    extracted = ""
    engine_used = "none"

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_png = Path(tmpdir) / "ocr_input.png"
        rgb.save(tmp_png, format="PNG")

        if os.name == "nt":
            extracted = _run_windows_ocr(tmp_png)
            if extracted:
                engine_used = "windows-ocr"
        if not extracted:
            extracted = _run_tesseract_ocr(tmp_png)
            if extracted:
                engine_used = "tesseract"

    is_unclear = _assess_text_clarity(extracted)
    warning: Optional[str] = None
    if not extracted:
        warning = (
            "This screenshot is unclear or no readable text was detected automatically. "
            "Please upload a clearer, tightly cropped screenshot or paste the question text below."
        )
    elif is_unclear:
        warning = (
            "Only a small or unclear fragment of text could be read from this image. "
            "Please upload a sharper screenshot or review and complete the question text before continuing."
        )

    return {
        "filename": filename,
        "sourceType": "image",
        "width": width,
        "height": height,
        "engine": engine_used,
        "extractedText": extracted,
        "isUnclear": is_unclear,
        "warning": warning,
    }


def extract_text_from_pdf(raw_bytes: bytes, filename: str) -> Dict[str, Any]:
    text_parts = []
    page_count = 0
    engine_used = "pypdf"

    try:
        import pymupdf

        engine_used = "pymupdf"
        with pymupdf.open(stream=raw_bytes, filetype="pdf") as doc:
            page_count = len(doc)
            for page in doc:
                txt = page.get_text("text").strip()
                if txt:
                    text_parts.append(txt)
    except Exception:
        engine_used = "pypdf"
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(raw_bytes))
            page_count = len(reader.pages)
            for page in reader.pages:
                txt = (page.extract_text() or "").strip()
                if txt:
                    text_parts.append(txt)
        except Exception as exc:
            raise ValueError(f"Could not extract text from PDF '{filename}': {exc}") from exc

    extracted = "\n\n".join(text_parts).strip()
    warning = None
    if not extracted:
        warning = "This PDF appears to be scanned or image-only with no embedded text layer."
    return {
        "filename": filename,
        "sourceType": "pdf",
        "pageCount": page_count,
        "engine": engine_used,
        "extractedText": extracted,
        "warning": warning,
    }


def extract_text_from_docx(raw_bytes: bytes, filename: str) -> Dict[str, Any]:
    try:
        import docx

        doc = docx.Document(io.BytesIO(raw_bytes))
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        extracted = "\n".join(paragraphs)
        return {
            "filename": filename,
            "sourceType": "docx",
            "engine": "python-docx",
            "extractedText": extracted,
            "warning": None if extracted else "Document had no readable paragraphs.",
        }
    except Exception as exc:
        raise ValueError(f"Could not read Word document '{filename}': {exc}") from exc


def extract_uploaded_document(raw_bytes: bytes, filename: str) -> Dict[str, Any]:
    ext = Path(filename).suffix.lower()
    if ext in IMAGE_EXTENSIONS:
        return extract_text_from_image(raw_bytes, filename)
    if ext == ".pdf":
        return extract_text_from_pdf(raw_bytes, filename)
    if ext == ".docx":
        return extract_text_from_docx(raw_bytes, filename)
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1", errors="replace")
    return {
        "filename": filename,
        "sourceType": "text",
        "engine": "utf-8",
        "extractedText": text.strip(),
        "warning": None if text.strip() else "Uploaded file was empty.",
    }
