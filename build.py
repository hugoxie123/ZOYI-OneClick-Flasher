#!/usr/bin/env python3
"""
ZOYI-OneClick-Flasher Builder (Python 3 stdlib only)
Produces:
1. dist/site/ (clean static web site)
2. docs/ (GitHub Pages pure static deployment directory with .nojekyll & relative paths)
3. dist/ZOYI一键刷机中心_离线单文件版.html (standalone single-file offline app)
Also verifies zero proprietary closed-source binaries exist in source tree and
zero root-absolute asset paths exist in docs/index.html.
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DIST = ROOT / "dist"
SITE_DIR = DIST / "site"
DOCS_DIR = ROOT / "docs"
SINGLE_FILE = DIST / "ZOYI一键刷机中心_离线单文件版.html"

STATIC_FILES = ("index.html", "styles.css", "svg-panels.js", "flasher-engine.js", "app.js")
FORBIDDEN_EXTS = {".ztk", ".zrto", ".osc", ".uf2", ".hex", ".elf"}


def verify_no_proprietary_binaries() -> None:
    bad: list[str] = []
    for p in ROOT.rglob("*"):
        if not p.is_file():
            continue
        rel = p.relative_to(ROOT)
        if rel.parts[0] in ("tests", ".git"):
            continue
        if p.suffix.lower() in FORBIDDEN_EXTS:
            bad.append(str(rel))
    if bad:
        raise RuntimeError(f"Compliance violation: forbidden firmware binary files found: {bad}")


def validate_catalog(catalog: dict) -> None:
    models = catalog.get("models", [])
    if len(models) != 17:
        raise RuntimeError(f"Expected exactly 17 models in catalog.json, found {len(models)}")
    ids = [m["id"] for m in models]
    if len(set(ids)) != 17:
        raise RuntimeError("Duplicate model IDs found in catalog.json")
    eco = catalog.get("ecosystem", [])
    if len(eco) != 4:
        raise RuntimeError(f"Expected 4 ecosystem entries in catalog.json, found {len(eco)}")
    for m in models:
        for t in m.get("tracks", []):
            if "downloadUrl" not in t:
                raise RuntimeError(f"Missing downloadUrl slot in {m['id']} track {t.get('id')}")


def verify_relative_assets(html: str, label: str) -> None:
    bad = re.findall(r"""(?:href|src)=["']/(?!/)[^"']*["']""", html)
    if bad:
        raise RuntimeError(f"Root-absolute asset reference(s) found in {label}: {bad}")


def replace_once(text: str, targets: tuple[str, ...], replacement: str, label: str) -> str:
    for tgt in targets:
        if tgt in text:
            return text.replace(tgt, replacement, 1)
    raise RuntimeError(f"Placeholder/asset tag not found for {label}: tried {targets}")


def build() -> None:
    verify_no_proprietary_binaries()

    catalog_raw = (ROOT / "catalog.json").read_text(encoding="utf-8")
    catalog = json.loads(catalog_raw)
    validate_catalog(catalog)

    # 1. Clean & populate dist/site/ and docs/
    for out_dir in (SITE_DIR, DOCS_DIR):
        if out_dir.exists():
            shutil.rmtree(out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        for name in STATIC_FILES:
            shutil.copy2(SRC / name, out_dir / name)
        shutil.copy2(ROOT / "catalog.json", out_dir / "catalog.json")

    (DOCS_DIR / ".nojekyll").write_text("", encoding="utf-8")

    docs_html = (DOCS_DIR / "index.html").read_text(encoding="utf-8")
    verify_relative_assets(docs_html, "docs/index.html")

    # 2. Build standalone single-file HTML
    html = (SRC / "index.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")
    svg_js = (SRC / "svg-panels.js").read_text(encoding="utf-8")
    engine_js = (SRC / "flasher-engine.js").read_text(encoding="utf-8")
    app_js = (SRC / "app.js").read_text(encoding="utf-8")

    safe_catalog = json.dumps(catalog, ensure_ascii=False).replace("</", "<\\/")

    standalone = html
    standalone = replace_once(
        standalone,
        ('<link rel="stylesheet" href="./styles.css">', '<link rel="stylesheet" href="styles.css">'),
        f"<style>\n{css}\n</style>",
        "styles.css",
    )
    standalone = replace_once(
        standalone,
        ("<!--__INLINE_CATALOG__-->",),
        f"<script>window.__ZOYI_CATALOG__ = {safe_catalog};</script>",
        "inline catalog",
    )
    standalone = replace_once(
        standalone,
        ('<script src="./svg-panels.js"></script>', '<script src="svg-panels.js"></script>'),
        f"<script>\n{svg_js}\n</script>",
        "svg-panels.js",
    )
    standalone = replace_once(
        standalone,
        ('<script src="./flasher-engine.js"></script>', '<script src="flasher-engine.js"></script>'),
        f"<script>\n{engine_js}\n</script>",
        "flasher-engine.js",
    )
    standalone = replace_once(
        standalone,
        ('<script src="./app.js"></script>', '<script src="app.js"></script>'),
        f"<script>\n{app_js}\n</script>",
        "app.js",
    )

    DIST.mkdir(parents=True, exist_ok=True)
    SINGLE_FILE.write_text(standalone, encoding="utf-8")
    print(f"BUILT site -> {SITE_DIR}")
    print(f"BUILT docs -> {DOCS_DIR} (with .nojekyll, relative assets verified)")
    print(f"BUILT single-file -> {SINGLE_FILE} ({SINGLE_FILE.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
