#!/usr/bin/env python3
"""콜드링크 프로토타입 빌드 — src/ 조각을 단일 index.html 로 합칩니다."""
from pathlib import Path

BASE = Path(__file__).resolve().parent
OUT = BASE.parent / "index.html"

TEMPLATE = """<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>콜드링크 — 식품 B2B 발주·출고</title>
<meta name="description" content="식품 B2B 납품 운영 데모 — 발주·출고, 소비기한, 마진·표시사항.">
<meta name="theme-color" content="#FFFFFF">
<meta name="color-scheme" content="light">
<link rel="preconnect" href="https://cdn.jsdelivr.net">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<style>
__STYLE__
</style>
</head>
<body>
__BODY__
<script>
__SCRIPT__
</script>
</body>
</html>
"""


def main() -> None:
    style = (BASE / "style.css").read_text(encoding="utf-8")
    body = (BASE / "body.html").read_text(encoding="utf-8")
    script = (BASE / "app.js").read_text(encoding="utf-8")
    html = (
        TEMPLATE.replace("__STYLE__", style)
        .replace("__BODY__", body)
        .replace("__SCRIPT__", script)
    )
    OUT.write_text(html, encoding="utf-8")
    print(f"built {OUT} ({len(html.encode('utf-8')):,} bytes)")


if __name__ == "__main__":
    main()
