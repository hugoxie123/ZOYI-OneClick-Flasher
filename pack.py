#!/usr/bin/env python3
"""
ZOYI-OneClick-Flasher Source Packager (Python 3 stdlib only)
Generates dist/ZOYI-OneClick-Flasher-source.zip containing clean source, launchers, tests, and docs,
strictly excluding build artifacts, screenshots, caches, and any binary payloads.
"""

from __future__ import annotations

import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT_ZIP = ROOT / "dist" / "ZOYI-OneClick-Flasher-source.zip"

INCLUDE_FILES = [
    "catalog.json",
    "server.py",
    "build.py",
    "pack.py",
    "LICENSE",
    "CONTRIBUTING.md",
    "README.md",
    "一键启动_Windows.bat",
    "一键启动_Mac.command",
    "src/index.html",
    "src/styles.css",
    "src/svg-panels.js",
    "src/flasher-engine.js",
    "src/app.js",
    "tools/audit.py",
    "tests/test_server.py",
    "tests/test_browser.cjs",
    "tests/test_live_pages.cjs",
]

FORBIDDEN_EXTS = {".ztk", ".zrto", ".osc", ".uf2", ".hex", ".bin"}


def pack() -> None:
    OUT_ZIP.parent.mkdir(parents=True, exist_ok=True)
    added = 0
    with zipfile.ZipFile(OUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in INCLUDE_FILES:
            p = ROOT / rel
            if not p.exists():
                continue
            if p.suffix.lower() in FORBIDDEN_EXTS:
                raise RuntimeError(f"Refusing to pack forbidden binary: {rel}")
            arcname = f"ZOYI-OneClick-Flasher/{rel}"
            zf.write(p, arcname=arcname)
            added += 1
    print(f"PACKED {added} files -> {OUT_ZIP} ({OUT_ZIP.stat().st_size:,} bytes)")


if __name__ == "__main__":
    pack()
