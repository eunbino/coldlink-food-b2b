#!/usr/bin/env python3
"""콜드링크 프로토타입 빌드 — src/ 조각을 단일 index.html 로 합칩니다."""
from pathlib import Path

BASE = Path(__file__).resolve().parent
OUT = BASE.parent / "index.html"

TEMPLATE = """<!DOCTYPE html>
<html lang="ko" data-wide>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>콜드링크 · 이카운트 위에 얹는 식품 B2B AI 브릿지</title>
<meta name="description" content="이카운트·사방넷 교체 없이 었는 쿠팡·마켓컬리 발주서 변환·소비기한 회송 방어·아침 카톡 보고·식약처 표시사항 AI 검수 브릿지 프로토타입.">
<meta name="theme-color" content="#0A1A2A">
<meta name="color-scheme" content="light dark">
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
    fontface = (BASE / "fontface.css").read_text(encoding="utf-8")
    style = (BASE / "style.css").read_text(encoding="utf-8")
    body = (BASE / "body.html").read_text(encoding="utf-8")
    script = (BASE / "app.js").read_text(encoding="utf-8")
    html = (
        TEMPLATE.replace("__STYLE__", fontface + style)
        .replace("__BODY__", body)
        .replace("__SCRIPT__", script)
    )
    OUT.write_text(html, encoding="utf-8")
    print(f"built {OUT} ({len(html.encode('utf-8')):,} bytes)")


if __name__ == "__main__":
    main()
