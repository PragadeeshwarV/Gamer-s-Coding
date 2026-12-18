# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['D:/visual-coding-platform/desktop/backend_entry.py'],
    pathex=['D:/visual-coding-platform/backend'],
    binaries=[],
    datas=[('D:/visual-coding-platform/backend/app/services/win_ocr.ps1', 'app/services')],
    hiddenimports=['uvicorn.logging', 'uvicorn.loops.auto', 'uvicorn.protocols.http.auto', 'uvicorn.protocols.websockets.auto', 'uvicorn.lifespan.on', 'google.genai', 'fitz', 'pymupdf', 'docx', 'bcrypt', '_cffi_backend'],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['pandas', 'scipy', 'matplotlib', 'numpy', 'pyarrow', 'boto3', 'botocore', 'tkinter', 'torch', 'playwright', 'IPython', 'pytest'],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name='gamers-coding-backend',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name='gamers-coding-backend',
)
