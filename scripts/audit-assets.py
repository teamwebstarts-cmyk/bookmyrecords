"""Verify assets/ paths referenced in HTML pages (src, href, url())."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PATTERN = re.compile(
    r"""(?:src|href)=["'](/assets/[^"'#?]+)|url\((?:["'])?(/assets/[^"'#?)]+)"""
)


def refs_in(html_path: Path) -> set[str]:
    text = html_path.read_text(encoding="utf-8", errors="ignore")
    found: set[str] = set()
    for m in PATTERN.finditer(text):
        found.add(m.group(1) or m.group(2))
    return found


def page_files() -> list[Path]:
    """Public markup lives in pages/, with index.html kept at the root."""
    home = ROOT / "index.html"
    pages = sorted((ROOT / "pages").glob("*.html")) if (ROOT / "pages").is_dir() else []
    return ([home] if home.is_file() else []) + pages


def main() -> int:
    pages = page_files()
    if not pages:
        print("No HTML pages found (looked in . and pages/).")
        return 1
    failed = False
    for page in pages:
        refs = sorted(refs_in(page))
        missing = [r for r in refs if not (ROOT / r.lstrip("/")).is_file()]
        print(f"\n{page.name}: {len(refs)} refs, {len(missing)} missing")
        for r in refs:
            mark = "MISSING" if r in missing else "ok"
            print(f"  [{mark}] {r}")
        if missing:
            failed = True
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
