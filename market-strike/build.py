#!/usr/bin/env python3
"""Inline the MARKET STRIKE sources into one self-contained index.html."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
JS_FILES = ["questions.js", "engine.js", "ui-core.js", "ui-app.js"]

def main():
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")
    js = "\n".join((SRC / f).read_text(encoding="utf-8") for f in JS_FILES)
    if "</script" in js.lower():
        raise SystemExit("JS sources must not contain a closing script tag")
    out = template.replace("/*@@CSS@@*/", css).replace("/*@@JS@@*/", js)
    (ROOT / "index.html").write_text(out, encoding="utf-8")
    print(f"index.html written: {len(out):,} bytes")

if __name__ == "__main__":
    main()
