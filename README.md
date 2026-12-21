# ColdLink — food B2B orders and outbound

[Korean](README.ko.md)

Live demo: <https://eunbino.github.io/coldlink-food-b2b/> — one HTML file that
runs in the browser with no install or login.

ColdLink loads Coupang Rocket Fresh and Market Kurly purchase orders and shows
what to ship today — centre, item, lot, quantity, amount and shelf-life
status — in one table, then exports the iCount (이카운트) bulk-sales CSV.
Every shop name, number and order is sample data; screen dates and D-day are
computed from today's date.

| Desktop 1440×900 | Mobile 390×844 |
|:---:|:---:|
| ![Orders desktop](preview-desktop.png) | <img src="preview-mobile.png" width="270" alt="Orders mobile"> |

Per-tab screenshots are in [docs/screenshots](docs/screenshots).

## Three tabs

The header holds only the `콜드링크` logo, three tabs (`발주·출고` · `소비기한` ·
`마진·표시사항`) and a `발주서 불러오기` button. Background `#FFFFFF`, 1px
`#E5E7EB` rules, body `#111827`, a single accent `#166534` for primary
buttons. Type is Pretendard Variable (jsDelivr CDN).

### 1. Orders / outbound (default)

- Three summary numbers: orders, expected delivery amount, return-risk lots
- Outbound table: centre · item · lot · quantity · amount · expiry
  - Lot picked FIFO among shippable stock (nearest expiry first)
  - Expiry status: shippable / near expiry (within 3 days) / return risk
- Top-right actions
  - **Download iCount CSV** — 8-column format for iCount [Sales → Bulk sales registration]
  - **Picking list** — per-centre picking table modal (print · download CSV)
- `샘플 발주서` links switch between Coupang and Kurly samples
- `발주서 불러오기` auto-detects the columns of an uploaded CSV (Coupang or Kurly format)

### 2. Shelf life

- Summary: shippable · near expiry · return-risk lot counts
- Lot table: lot · item · received · expiry · remaining % · Coupang 50% ·
  Kurly 60/70% · status · replacement lot
  - Remaining % = (expiry − received) ÷ total shelf life
  - Channel rules: Coupang 50%, Kurly chilled 60% / frozen-ambient 70%
- Return-risk lots show a fresher replacement lot of the same SKU and a
  `대체 출고` action
- `LOT 추가` registers a new lot (stored in the browser)

### 3. Margin and label

- Left: per-SKU margin sheet — edit price, cost, freight, incentive, coupon
  and wastage % to recompute contribution margin live
- Right: Korean product-label preview plus a checklist of ingredients and
  label items; switching the item updates the label and allergen, ingredient
  order, storage and nutrition checks

## Files

```
coldlink-food-b2b/
├── index.html                  # built single file (deploy/demo)
├── README.md
├── preview-desktop.png         # 1440×900
├── preview-mobile.png          # 390×844 (DPR 2)
├── docs/screenshots/           # three per-tab captures
└── src/                        # editable sources
    ├── style.css
    ├── body.html
    ├── app.js
    └── build.py                # python3 src/build.py → index.html
```

## Edit and rebuild

`index.html` works when opened directly. After editing `src/`, rebuild:

```bash
python3 src/build.py
```

No external JS libraries; Pretendard is the only CDN asset.

MIT License · [Issues](https://github.com/eunbino/coldlink-food-b2b/issues) · Contact: bidscope.kr@gmail.com
