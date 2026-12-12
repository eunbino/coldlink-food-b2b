/* ============================================================
   콜드링크 (ColdLink) · 식품 B2B 납품 운영 OS — 프로토타입 로직
   외부 라이브러리 0 · 단일 HTML
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 0. 유틸 ---------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var fmt = function (n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); };
  var won = function (n) { return '₩' + fmt(n); };
  var fx1 = function (n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var ico = function (name, extra) {
    return '<svg class="ico ' + (extra || '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  };

  /* ---------- 1. 날짜 ---------- */
  var NOW = new Date();
  var TODAY = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parseISO(s) {
    var m = /^(\d{4})\D(\d{1,2})\D(\d{1,2})$/.exec(String(s || '').trim());
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]); d.setHours(0, 0, 0, 0); return d;
  }
  function diffDays(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }
  function md(d) { return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function mdw(d) { return (d.getMonth() + 1) + '.' + String(d.getDate()).padStart(2, '0'); }
  function dday(d) { var n = diffDays(TODAY, d); return n === 0 ? 'D-0' : (n > 0 ? 'D-' + n : 'D+' + Math.abs(n)); }

  /* ---------- 2. 카탈로그 ---------- */
  var CATALOG = [
    { code: 'SKU-GY-200', name: '그릭요거트 플레인 200g', temp: '냉장', box: 12, pallet: 60, monthQty: 3200 },
    { code: 'SKU-SB-800', name: '한우 사골 곰탕 800g', temp: '냉동', box: 8, pallet: 48, monthQty: 1800 },
    { code: 'SKU-CB-100', name: '닭가슴살 스테이크 100g', temp: '냉장', box: 20, pallet: 72, monthQty: 4100 },
    { code: 'SKU-CK-40', name: '수제 단백질 쿠키 40g', temp: '상온', box: 24, pallet: 80, monthQty: 2600 },
    { code: 'SKU-MD-600', name: '냉동 만두 600g', temp: '냉동', box: 10, pallet: 50, monthQty: 1500 }
  ];
  var MARGIN_DEFAULT = {
    'SKU-GY-200': { price: 1850, cost: 1180, logi: 210, growth: 3, coupon: 1.5, scrap: 2.5 },
    'SKU-SB-800': { price: 3900, cost: 2650, logi: 380, growth: 4, coupon: 2, scrap: 3.5 },
    'SKU-CB-100': { price: 1450, cost: 980, logi: 160, growth: 5, coupon: 3, scrap: 4 },
    'SKU-CK-40': { price: 1300, cost: 640, logi: 120, growth: 8, coupon: 6, scrap: 4 },
    'SKU-MD-600': { price: 3200, cost: 2150, logi: 300, growth: 3, coupon: 2, scrap: 3 }
  };
  var MARGIN_FIELDS = [
    { k: 'price', label: '납품 단가', unit: '원', step: 10 },
    { k: 'cost', label: '원가', unit: '원', step: 10 },
    { k: 'logi', label: '물류·입고비', unit: '원', step: 10 },
    { k: 'growth', label: '성장장려금', unit: '%', step: 0.5 },
    { k: 'coupon', label: '쿠폰 분담', unit: '%', step: 0.5 },
    { k: 'scrap', label: '폐기·반품충당', unit: '%', step: 0.5 }
  ];
  var CENTER_TIME = { '김포': '09:00', '용인': '11:30', '평택': '14:00', '대구': '16:00', '부산': '08:30', '곤지암': '07:30' };

  function skuByCode(code) {
    for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].code === code) return CATALOG[i];
    return null;
  }

  /* ---------- 3. 상태 ---------- */
  var state = {
    view: 'dash',
    channel: 'coupang',
    order: null,
    groups: [],
    flat: [],
    labelIdx: 0,
    margin: {},
    userLots: [],
    lmIdx: 0,
    ttang: {},
    aiState: 'idle',
    aiFixApplied: false
  };
  CATALOG.forEach(function (s) {
    var d = MARGIN_DEFAULT[s.code];
    state.margin[s.code] = { price: d.price, cost: d.cost, logi: d.logi, growth: d.growth, coupon: d.coupon, scrap: d.scrap };
  });

  /* ---------- 4. 저장 (선택) ---------- */
  var LS_MARGIN = 'coldlink.margin.v1', LS_LOTS = 'coldlink.lots.v1';
  function loadSaved() {
    try {
      var m = JSON.parse(localStorage.getItem(LS_MARGIN) || 'null');
      if (m && typeof m === 'object') {
        CATALOG.forEach(function (s) {
          var v = m[s.code]; if (!v || typeof v !== 'object') return;
          MARGIN_FIELDS.forEach(function (f) { if (isFinite(Number(v[f.k]))) state.margin[s.code][f.k] = Number(v[f.k]); });
        });
      }
    } catch (e) { /* 저장값 없음 */ }
    try {
      var l = JSON.parse(localStorage.getItem(LS_LOTS) || 'null');
      if (Array.isArray(l)) {
        state.userLots = l.filter(function (x) {
          return x && x.lot && x.sku && parseISO(x.made) && parseISO(x.inbound) && Number(x.shelfLife) > 0;
        }).map(function (x) {
          return { id: x.id || ('u' + Math.random().toString(36).slice(2, 8)), lot: x.lot, sku: x.sku, made: x.made, shelfLife: Number(x.shelfLife), stock: Number(x.stock) || 0, inbound: x.inbound, user: true };
        });
      }
    } catch (e2) { /* 저장값 없음 */ }
  }
  function saveMargin() { try { localStorage.setItem(LS_MARGIN, JSON.stringify(state.margin)); } catch (e) { } }
  function saveLots() { try { localStorage.setItem(LS_LOTS, JSON.stringify(state.userLots)); } catch (e) { } }

  /* ---------- 5. 발주서 샘플 ---------- */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(rows) { return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n') + '\n'; }

  var SAMPLE_DEF = {
    coupang: {
      label: '쿠팡 로켓프레시',
      file: '쿠팡_로켓프레시_발주서.csv',
      headers: ['발주번호', '물류센터', '상품코드', '상품명', '발주수량', '입고요청일'],
      rows: [
        ['CP-20261212-001', '김포센터', 'SKU-GY-200', '그릭요거트 플레인 200g', 240, 2],
        ['CP-20261212-001', '김포센터', 'SKU-SB-800', '한우 사골 곰탕 800g', 96, 2],
        ['CP-20261212-002', '김포센터', 'SKU-CB-100', '닭가슴살 스테이크 100g', 400, 2],
        ['CP-20261212-003', '용인센터', 'SKU-GY-200', '그릭요거트 플레인 200g', 120, 3],
        ['CP-20261212-003', '용인센터', 'SKU-MD-600', '냉동 만두 600g', 150, 3],
        ['CP-20261212-004', '용인센터', 'SKU-CB-100', '닭가슴살 스테이크 100g', 260, 3],
        ['CP-20261212-005', '평택센터', 'SKU-SB-800', '한우 사골 곰탕 800g', 240, 2],
        ['CP-20261212-006', '평택센터', 'SKU-GY-200', '그릭요거트 플레인 200g', 180, 2],
        ['CP-20261212-006', '평택센터', 'SKU-CK-40', '수제 단백질 쿠키 40g', 480, 4]
      ]
    },
    kurly: {
      label: '마켓컬리',
      file: '마켓컬리_발주서.csv',
      headers: ['주문번호', '납품처', '품번', '품명', '수량', '납품희망일', '온도구분'],
      rows: [
        ['KR-771201', '김포FC', 'GY-200', '그릭요거트 플레인 200g', 96, 3, '냉장'],
        ['KR-771201', '김포FC', 'SB-800', '한우 사골 곰탕 800g', 80, 3, '냉동'],
        ['KR-771204', '평택FC', 'CB-100', '닭가슴살 스테이크 100g', 240, 4, '냉장'],
        ['KR-771204', '평택FC', 'CK-40', '수제 단백질 쿠키 40g', 240, 4, '상온'],
        ['KR-771206', '대구FC', 'GY-200', '그릭요거트 플레인 200g', 120, 5, '냉장'],
        ['KR-771206', '대구FC', 'MD-600', '냉동 만두 600g', 100, 5, '냉동'],
        ['KR-771209', '용인FC', 'SB-800', '한우 사골 곰탕 800g', 160, 4, '냉동']
      ]
    }
  };
  function sampleCSV(channel) {
    var def = SAMPLE_DEF[channel];
    var dateIdx = 0;
    def.headers.forEach(function (h, i) { if (h === '입고요청일' || h === '납품희망일') dateIdx = i; });
    var rows = [def.headers];
    def.rows.forEach(function (r) {
      var out = r.slice();
      out[dateIdx] = iso(addDays(TODAY, Number(r[dateIdx]) || 0));
      rows.push(out);
    });
    return toCSV(rows);
  }

  function skuPrice(code) { var m = state.margin[code]; return m ? Number(m.price) || 0 : 0; }
  function skuCost(code) { var m = state.margin[code]; return m ? Number(m.cost) || 0 : 0; }

  /* ---------- 6. CSV 파싱 ---------- */
  var FIELDS = {
    orderNo: { label: '주문번호', alias: ['발주번호', '주문번호', '오더번호', '발주서번호', '주문id'] },
    center: { label: '물류센터', alias: ['물류센터', '센터', '센터명', '납품처', '납품센터', '배송처', '센터코드'] },
    code: { label: '상품코드', alias: ['상품코드', '품번', '품목코드', 'sku', '상품코드번호', '코드'] },
    name: { label: '상품명', alias: ['상품명', '품명', '상품', '품목명'] },
    qty: { label: '수량', alias: ['발주수량', '수량', '주문수량', '납품수량', '수량(개)'] },
    date: { label: '입고일', alias: ['입고요청일', '납품희망일', '입고일', '입고일자', '납품일', '요청일'] },
    temp: { label: '온도', alias: ['온도구분', '보관온도', '온도', '보관'] }
  };
  var FIELD_KEYS = Object.keys(FIELDS);

  function normHeader(h) { return String(h || '').toLowerCase().replace(/[\s()\[\]{}_·.\-]/g, ''); }
  function normTxt(s) { return String(s || '').toLowerCase().replace(/[\s()\[\]{}·,_\-]/g, ''); }

  function parseCSV(text) {
    var clean = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var first = clean.split('\n', 1)[0] || '';
    var delim = (first.split('\t').length > first.split(',').length) ? '\t' : ',';
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < clean.length; i++) {
      var c = clean[i];
      if (q) {
        if (c === '"') { if (clean[i + 1] === '"') { cur += '"'; i++; } else { q = false; } }
        else cur += c;
      } else if (c === '"') { q = true; }
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }

  function mapHeaders(headers) {
    var map = {}, used = {}, chips = [];
    headers.forEach(function (h, idx) {
      var nh = normHeader(h), field = null;
      for (var k = 0; k < FIELD_KEYS.length; k++) {
        var key = FIELD_KEYS[k];
        if (used[key]) continue;
        var hit = FIELDS[key].alias.some(function (a) { return normHeader(a) === nh; });
        if (hit) { field = key; break; }
      }
      if (!field) {
        for (var j = 0; j < FIELD_KEYS.length; j++) {
          var k2 = FIELD_KEYS[j];
          if (used[k2]) continue;
          if (FIELDS[k2].alias.some(function (a) { return nh.indexOf(normHeader(a)) >= 0 || normHeader(a).indexOf(nh) >= 0; })) { field = k2; break; }
        }
      }
      if (field) { map[field] = idx; used[field] = true; }
      chips.push({ header: String(h).trim(), field: field });
    });
    return { map: map, chips: chips };
  }

  function detectChannel(name, headers) {
    var s = String(name || '').toLowerCase();
    if (s.indexOf('컬리') >= 0 || s.indexOf('kurly') >= 0) return 'kurly';
    if (s.indexOf('쿠팡') >= 0 || s.indexOf('coupang') >= 0) return 'coupang';
    var h = (headers || []).join('|');
    if (/납품처|품번|납품희망일|컬리/.test(h)) return 'kurly';
    if (/물류센터|발주번호|입고요청일|상품코드|센터코드|쿠팡/.test(h)) return 'coupang';
    return state.channel;
  }

  function normCenter(raw, tempText) {
    var s = String(raw || '');
    var keys = Object.keys(CENTER_TIME);
    for (var i = 0; i < keys.length; i++) if (s.indexOf(keys[i]) >= 0) return keys[i];
    var m = /([가-힣A-Za-z]{2,6})\s*(센터|FC|물류|DC)/i.exec(s);
    if (m) return m[1].toUpperCase();
    if (s) return s.replace(/(센터|FC|물류|DC)/gi, '').trim() || '기타';
    return tempText ? '기타' : '기타';
  }

  function matchSku(code, name) {
    var c = normTxt(code).replace(/^sku/, '');
    var i;
    if (c) {
      for (i = 0; i < CATALOG.length; i++) {
        if (normTxt(CATALOG[i].code).replace(/^sku/, '') === c) return CATALOG[i];
      }
      for (i = 0; i < CATALOG.length; i++) {
        if (normTxt(CATALOG[i].code).replace(/^sku/, '').indexOf(c) >= 0) return CATALOG[i];
      }
    }
    var n = normTxt(name);
    if (n) {
      for (i = 0; i < CATALOG.length; i++) if (normTxt(CATALOG[i].name) === n) return CATALOG[i];
      for (i = 0; i < CATALOG.length; i++) if (normTxt(CATALOG[i].name).indexOf(n) >= 0 || n.indexOf(normTxt(CATALOG[i].name)) >= 0) return CATALOG[i];
    }
    return null;
  }

  function loadCSV(text, fileName, forceChannel) {
    var rows = parseCSV(text);
    if (rows.length < 2) { toast('인식된 발주 행이 없습니다 — 첫 줄이 헤더인지 확인해 주세요'); return false; }
    var mm = mapHeaders(rows[0]);
    var map = mm.map;
    if (map.qty == null) { toast('수량 열을 찾지 못했습니다 — 헤더에 "수량"이 있는지 확인해 주세요'); return false; }

    var lines = [], skipped = 0;
    for (var r = 1; r < rows.length; r++) {
      var get = function (f) { var idx = map[f]; return idx == null ? '' : String(rows[r][idx] == null ? '' : rows[r][idx]).trim(); };
      var qtyRaw = get('qty').replace(/[^0-9.\-]/g, '');
      var qty = Number(qtyRaw);
      if (!isFinite(qty) || qty <= 0) { skipped++; continue; }
      var name = get('name'), code = get('code');
      var sku = matchSku(code, name);
      var center = normCenter(get('center'), get('temp'));
      lines.push({
        orderNo: get('orderNo') || '—',
        centerRaw: get('center'),
        center: center,
        code: code || (sku ? sku.code : '—'),
        name: name || (sku ? sku.name : '미등록 상품'),
        qty: Math.round(qty),
        date: get('date'),
        temp: get('temp') || (sku ? sku.temp : '—'),
        sku: sku
      });
    }
    if (!lines.length) { toast('유효한 발주 행이 없습니다'); return false; }

    var channel = forceChannel || detectChannel(fileName, rows[0]);
    state.channel = channel;
    state.order = { channel: channel, fileName: fileName || (SAMPLE_DEF[channel].label + ' 샘플'), lines: lines, chips: mm.chips, skipped: skipped };
    state.labelIdx = 0;
    renderOrders();
    renderDash();
    return true;
  }

  function loadSample(channel) {
    var def = SAMPLE_DEF[channel];
    loadCSV(sampleCSV(channel), def.file, channel);
    $$('#channelSeg .seg-btn').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-sample') === channel); });
  }

  /* ---------- 7. 그룹화 ---------- */
  function groupOrders(lines) {
    var map = {}, order = [];
    lines.forEach(function (l) {
      if (!map[l.center]) { map[l.center] = { center: l.center, lines: [], totalQty: 0, totalAmount: 0, totalBoxes: 0, pallets: 0, dates: {} }; order.push(l.center); }
      var g = map[l.center];
      var key = l.sku ? l.sku.code : ('?' + l.name);
      var line = null;
      for (var i = 0; i < g.lines.length; i++) if (g.lines[i].key === key) { line = g.lines[i]; break; }
      if (!line) {
        line = {
          key: key, sku: l.sku, code: l.code, name: l.name, temp: l.temp, qty: 0, amount: 0,
          box: l.sku ? l.sku.box : 1, palletCap: l.sku ? l.sku.pallet : 1, orderNo: l.orderNo
        };
        g.lines.push(line);
      }
      line.qty += l.qty;
      line.amount += l.sku ? skuPrice(l.sku.code) * l.qty : 0;
      g.dates[l.date] = true;
    });
    order.forEach(function (c) {
      var g = map[c];
      g.lines.forEach(function (l) {
        if (l.sku) {
          l.boxes = Math.ceil(l.qty / l.box);
          l.loose = l.qty % l.box;
          l.pallets = Math.ceil(l.boxes / l.palletCap);
        } else {
          l.boxes = 0; l.loose = 0; l.pallets = 0;
        }
        g.totalQty += l.qty; g.totalAmount += l.amount; g.totalBoxes += l.boxes; g.pallets += l.pallets;
      });
      var ds = Object.keys(g.dates).filter(Boolean).sort();
      g.date = ds.length ? ds[0] : iso(addDays(TODAY, 2));
      g.time = CENTER_TIME[g.center] || '—';
      g.statusIdx = 0;
    });
    var arr = order.map(function (c) { return map[c]; });
    arr.sort(function (a, b) { return (a.center > b.center ? 1 : -1); });
    var known = Object.keys(CENTER_TIME);
    arr.sort(function (a, b) {
      var ia = known.indexOf(a.center), ib = known.indexOf(b.center);
      if (ia < 0) ia = 99; if (ib < 0) ib = 99;
      return ia - ib;
    });
    ["김포", "용인", "평택", "대구"].forEach(function (c, i) { if (map[c]) map[c].statusIdx = i; });
    return arr;
  }

  /* ---------- 8. 소비기한 ---------- */
  var SEED_LOTS = [
    { id: 's1', lot: 'LOT-1201', sku: 'SKU-SB-800', made: -95, shelfLife: 180, stock: 60, inbound: 3 },
    { id: 's2', lot: 'LOT-1198', sku: 'SKU-GY-200', made: -8, shelfLife: 21, stock: 38, inbound: 0 },
    { id: 's3', lot: 'LOT-1188', sku: 'SKU-CB-100', made: -9, shelfLife: 14, stock: 32, inbound: 1 },
    { id: 's4', lot: 'LOT-1177', sku: 'SKU-CK-40', made: -30, shelfLife: 180, stock: 75, inbound: 5 },
    { id: 's5', lot: 'LOT-1164', sku: 'SKU-MD-600', made: -130, shelfLife: 270, stock: 40, inbound: 4 },
    /* 대체 출고 후보 — 위험 LOT와 같은 SKU의 신선 재고 */
    { id: 's6', lot: 'LOT-1208', sku: 'SKU-SB-800', made: -31, shelfLife: 180, stock: 48, inbound: 1 },
    { id: 's7', lot: 'LOT-1207', sku: 'SKU-CB-100', made: -1, shelfLife: 14, stock: 36, inbound: 2 },
    { id: 's8', lot: 'LOT-1210', sku: 'SKU-MD-600', made: -65, shelfLife: 270, stock: 30, inbound: 2 }
  ];
  function seedLots() {
    return SEED_LOTS.map(function (l) {
      return {
        id: l.id, lot: l.lot, sku: l.sku,
        made: iso(addDays(TODAY, l.made)), shelfLife: l.shelfLife, stock: l.stock,
        inbound: iso(addDays(TODAY, l.inbound))
      };
    });
  }
  var SEEDS = seedLots();
  function allLots() { return SEEDS.concat(state.userLots); }

  function channelRule(sku, ch) {
    if (ch === 'coupang') return 50;
    return sku && sku.temp === '냉장' ? 60 : 70;
  }

  function lotMetrics(lot) {
    var sku = skuByCode(lot.sku);
    if (!sku) return null;
    var made = parseISO(lot.made), inbound = parseISO(lot.inbound);
    if (!made || !inbound) return null;
    var total = Math.max(1, Number(lot.shelfLife) || 1);
    var used = diffChars(made, inbound);
    var left = total - used;
    var rate = Math.max(0, Math.min(100, left / total * 100));
    var chans = ['coupang', 'kurly'].map(function (ch) {
      var th = channelRule(sku, ch);
      var ok = rate >= th;
      var days = Math.floor((rate - th) * total / 100 + 1e-9);
      if (days < 0) days = 0;
      var deadline = addDays(inbound, days);
      var leftToday = diffDays(TODAY, deadline);
      var status = !ok ? 'risk' : (leftToday <= 3 ? 'warn' : 'ok');
      return { ch: ch, th: th, ok: ok, days: days, deadline: deadline, leftToday: leftToday, status: status };
    });
    var worst = 'ok';
    chans.forEach(function (c) { if (c.status === 'risk') worst = 'risk'; else if (c.status === 'warn' && worst !== 'risk') worst = 'warn'; });
    return {
      sku: sku, made: made, inbound: inbound, total: total, used: used, left: left,
      rate: rate, chans: chans, worst: worst, expiry: addDays(made, total)
    };
  }
  function diffChars(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }

  function lotLoss(lot, sku) {
    var boxCost = skuCost(sku.code) * sku.box;
    var returnLoss = Math.round((lot.stock * (boxCost + 4500)) / 1000) * 1000;
    var ttangLoss = Math.round((lot.stock * boxCost * 0.55) / 1000) * 1000;
    return { returnLoss: returnLoss, ttangLoss: ttangLoss, save: returnLoss - ttangLoss };
  }

  /* 같은 SKU의 더 신선한 재고 → 대체 출고 후보 */
  function substituteLot(lot) {
    var base = lotMetrics(lot);
    if (!base) return null;
    var best = null;
    allLots().forEach(function (l) {
      if (l.id === lot.id || l.sku !== lot.sku) return;
      var m = lotMetrics(l);
      if (!m || m.worst === 'risk') return;
      if (m.rate <= base.rate) return;
      if (!best || m.rate > best.m.rate) best = { lot: l, m: m };
    });
    return best;
  }

  /* 출고 적요에 적을 LOT — 출고 가능한 LOT 중 소비기한 임박 순(FIFO) */
  function pickShipLot(code) {
    var cands = allLots().filter(function (l) { return l.sku === code; })
      .map(function (l) { var m = lotMetrics(l); return m ? { lot: l, m: m } : null; })
      .filter(Boolean);
    var ok = cands.filter(function (x) { return x.m.worst !== 'risk'; });
    var pool = ok.length ? ok : cands;
    pool.sort(function (a, b) { return a.m.expiry - b.m.expiry; });
    return pool.length ? pool[0].lot : null;
  }

  function ttangPlan(lot) {
    var m = lotMetrics(lot); if (!m) return null;
    var sku = m.sku;
    var boxCost = skuCost(sku.code) * sku.box;
    var cost = lot.stock * boxCost;
    var recover = Math.round((cost * 0.45) / 1000) * 1000;
    var ttangLoss = cost - recover;
    var dumpLoss = Math.round((cost + lot.stock * 800) / 1000) * 1000;
    var ret = lotLoss(lot, sku);
    var alt = substituteLot(lot);
    var cover = alt ? Math.min(alt.lot.stock, lot.stock) : 0;
    var saved = alt ? Math.round((ret.returnLoss * cover / lot.stock) / 1000) * 1000 : 0;
    var rest = lot.stock - cover;
    var restCost = rest * boxCost;
    var restRecover = Math.round((restCost * 0.45) / 1000) * 1000;
    return {
      m: m, sku: sku, boxCost: boxCost, cost: cost, recover: recover, ttangLoss: ttangLoss,
      dumpLoss: dumpLoss, ret: ret, alt: alt, cover: cover, saved: saved, rest: rest,
      restLoss: restCost - restRecover,
      planLoss: restCost - restRecover
    };
  }

  function riskLots() {
    var out = [];
    allLots().forEach(function (l) {
      var m = lotMetrics(l); if (!m) return;
      if (m.worst === 'risk' || m.worst === 'warn') out.push({ lot: l, m: m, loss: lotLoss(l, m.sku).returnLoss });
    });
    out.sort(function (a, b) {
      if (a.m.worst !== b.m.worst) return a.m.worst === 'risk' ? -1 : 1;
      return b.loss - a.loss;
    });
    return out;
  }

  /* ---------- 9. 마진 ---------- */
  function skuMargin(code) {
    var m = state.margin[code];
    var ded = (Number(m.growth) + Number(m.coupon) + Number(m.scrap)) / 100 * Number(m.price);
    var cm = Number(m.price) - Number(m.cost) - Number(m.logi) - ded;
    var rate = Number(m.price) > 0 ? (cm / Number(m.price) * 100) : 0;
    return { cm: Math.round(cm), cmRaw: cm, rate: rate };
  }
  function marginStats() {
    var rev = 0, cm = 0, low = 0, neg = 0;
    CATALOG.forEach(function (s) {
      var r = skuMargin(s.code), q = s.monthQty;
      rev += Number(state.margin[s.code].price) * q;
      cm += r.cmRaw * q;
      if (r.rate < 0) neg++; else if (r.rate < 10) low++;
    });
    return { avg: rev > 0 ? cm / rev * 100 : 0, cm: cm, rev: rev, low: low, neg: neg };
  }

  /* ---------- 10. 토스트 / 탭 ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  var VIEW_TITLE = { dash: '오늘의 대시보드', orders: '발주·피킹', shelf: '소비기한 컷오프', margin: '마진·정산' };
  function switchView(name) {
    if (!VIEW_TITLE[name]) return;
    state.view = name;
    $$('.view').forEach(function (v) { v.classList.toggle('is-active', v.id === 'view-' + name); });
    $$('.navlink, .tab').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-go') === name); });
    var crumb = $('#crumb');
    if (crumb) crumb.textContent = VIEW_TITLE[name];
    window.scrollTo(0, 0);
  }

  /* ---------- 11. 다운로드 ---------- */
  function download(filename, text, mime) {
    try {
      var blob = new Blob(['\uFEFF' + text], { type: mime || 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = filename; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1200);
      return true;
    } catch (e) { toast('다운로드를 시작하지 못했습니다'); return false; }
  }

  /* ---------- 12. 발주 뷰 ---------- */
  function renderSourceMeta() {
    var el = $('#sourceMeta'); if (!el) return;
    var o = state.order;
    if (!o) { el.innerHTML = '<span class="chip">발주서 없음</span>'; return; }
    var centers = state.groups.length;
    var chName = SAMPLE_DEF[o.channel].label;
    el.innerHTML = '<span class="chip ' + (o.channel === 'coupang' ? 'chip-risk' : 'chip-cold') + '">' + chName + '</span>' +
      '<span><b>' + o.lines.length + '행</b> · ' + centers + '개 센터</span>' +
      '<span class="mono" style="color:var(--faint);font-size:10px">' + esc(o.fileName) + '</span>';
  }

  function renderMapping() {
    var el = $('#mapping'); if (!el) return;
    var o = state.order;
    if (!o || !o.chips) { el.innerHTML = ''; return; }
    var chips = o.chips.map(function (c) {
      if (!c.field) return '<span class="map-chip un">' + esc(c.header) + ' <span class="arrow">·</span> 무시</span>';
      return '<span class="map-chip">' + esc(c.header) + '<span class="arrow">→</span><span class="to">' + FIELDS[c.field].label + '</span></span>';
    }).join('');
    var mapped = o.chips.filter(function (c) { return c.field; }).length;
    var unknown = o.lines.filter(function (l) { return !l.sku; }).length;
    var note = '컬럼 ' + mapped + '개 자동 매핑' + (o.skipped ? ' · 수량 없는 ' + o.skipped + '행 제외' : '') +
      (unknown ? ' · <b style="color:var(--amber)">미등록 SKU ' + unknown + '건</b>' : ' · 모든 SKU 카탈로그 일치');
    el.innerHTML = chips + '<span class="map-note">' + note + '</span>';
  }

  function renderOrderKpis() {
    var el = $('#orderKpis'); if (!el) return;
    var pieces = 0, boxes = 0, amount = 0, lines = 0;
    state.groups.forEach(function (g) {
      pieces += g.totalQty; boxes += g.totalBoxes; amount += g.totalAmount; lines += g.lines.length;
    });
    el.innerHTML =
      '<div class="mini-kpi"><p class="l">발주 라인</p><p class="v">' + lines + '<span>건</span></p></div>' +
      '<div class="mini-kpi"><p class="l">총 수량</p><p class="v">' + fmt(pieces) + '<span>개</span></p></div>' +
      '<div class="mini-kpi"><p class="l">박스 환산</p><p class="v">' + boxes + '<span>박스</span></p></div>' +
      '<div class="mini-kpi"><p class="l">납품 예정액</p><p class="v">' + fmt(amount) + '<span>원</span></p></div>';
  }

  function tempChip(t) {
    var cls = t === '냉장' || t === '냉동' ? 'chip-cold' : (t === '상온' ? 'chip-warn' : '');
    return '<span class="chip ' + cls + '" style="padding:1px 6px;font-size:9.5px">' + esc(t || '—') + '</span>';
  }

  function renderPicking() {
    var el = $('#pickingBody'); if (!el) return;
    if (!state.groups.length) { el.innerHTML = '<p class="form-hint">발주서를 불러오면 피킹 리스트가 생성됩니다.</p>'; return; }
    var html = '<div class="pl pl-head"><span>상품</span><span style="text-align:right">발주</span><span style="text-align:right">박스 환산</span><span style="text-align:right">파렛트</span><span style="text-align:right">납품액</span></div>';
    state.groups.forEach(function (g) {
      html += '<div class="center-block">' +
        '<div class="cb-head"><div class="cb-title"><span class="name">' + esc(g.center) + '센터</span>' +
        '<span class="meta">' + mdw(parseISO(g.date) || TODAY) + ' 입고 · ' + g.time + ' 상차</span></div>' +
        '<div class="cb-total"><span>' + g.lines.length + '개 SKU</span><span><b>' + g.totalBoxes + '</b>박스</span><span><b>' + g.pallets + '</b>파렛트</span></div></div>';
      html += '<div class="pl">';
      g.lines.forEach(function (l) {
        html += '<div class="pl-row">' +
          '<div class="pl-name"><p class="p">' + esc(l.name) + '</p><p class="s">' + tempChip(l.temp) +
          '<span class="mono">' + esc(l.code) + '</span>' + (l.sku ? '<span class="pl-box">' + l.boxes + '박스' + (l.loose ? ' +' + l.loose : '') + '</span>' : '<span class="unknown">미등록</span>') + '</p></div>' +
          '<div class="pl-qty">' + fmt(l.qty) + '<span>개</span></div>' +
          '<div class="pl-cell">' + (l.sku ? '<b>' + l.boxes + '</b>박스' + (l.loose ? ' +' + l.loose : '') : '<span class="unknown">확인 필요</span>') + '</div>' +
          '<div class="pl-cell">' + (l.sku ? '<b>' + l.pallets + '</b>' : '<span class="unknown">—</span>') + '</div>' +
          '<div class="pl-cell">' + (l.sku ? '<b>' + fmt(l.amount) + '</b>원' : '<span class="unknown">—</span>') + '</div>' +
          '</div>';
      });
      html += '</div>';
      html += '<div class="pl-sum"><span>낱개 <b>' + fmt(g.totalQty) + '</b></span><span>박스 <b>' + g.totalBoxes + '</b></span><span>파렛트 <b>' + g.pallets + '</b></span><span>납품액 <b>' + won(g.totalAmount) + '</b></span></div>';
      html += '</div>';
    });
    el.innerHTML = html;
  }

  function barcodeSVG(seed) {
    var h = 7, i;
    for (i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 9973;
    var out = '', x = 0;
    for (i = 0; i < 52; i++) {
      h = (h * 1103515245 + 12345) % 2147483648;
      var w = (h % 3 === 0) ? 2 : 1;
      if (h % 2 === 0) out += '<rect x="' + x + '" y="0" width="' + w + '" height="30"/>';
      x += w + (h % 4 === 0 ? 2 : 1);
    }
    return '<svg viewBox="0 0 ' + x + ' 30" preserveAspectRatio="none" aria-hidden="true" style="fill:#0C1A24">' + out + '</svg>';
  }

  function earliestLot(code) {
    var arr = allLots().filter(function (l) { return l.sku === code; })
      .map(function (l) { var m = lotMetrics(l); return m ? { l: l, m: m } : null; })
      .filter(Boolean)
      .sort(function (a, b) { return a.m.expiry - b.m.expiry; });
    return arr.length ? arr[0] : null;
  }

  function labelMarkup(center, line, kind) {
    var found = earliestLot(line.code);
    var expiry = found ? found.m.expiry : addDays(TODAY, 120);
    var lotCode = found ? found.l.lot : 'AUTO';
    var sku = line.sku || skuByCode(line.code);
    var keep = sku ? (sku.temp === '냉동' ? '냉동 -18℃ 이하 보관' : (sku.temp === '냉장' ? '냉장 0~10℃ 보관' : '실온 보관')) : '보관 기준 확인';
    var isPallet = kind === 'pallet';
    var top = isPallet ? '<span class="t">PALLET</span>' : '<span class="t">BOX</span>';
    var qtyCell = isPallet
      ? '<div><p class="k">구성</p><p class="v">1파렛트 ' + (line.palletCap || 1) + '박스</p></div>'
      : '<div><p class="k">수량</p><p class="v">' + fmt(line.qty) + '개</p></div>';
    var qtyCell2 = isPallet
      ? '<div><p class="k">이번 출고</p><p class="v">' + line.boxes + '박스</p></div>'
      : '<div><p class="k">입수</p><p class="v">1박스 ' + (line.box || 1) + '입</p></div>';
    return '<article class="lbl">' +
      '<div class="lbl-top"><span>' + esc(center) + '센터</span>' + top + '</div>' +
      '<div class="lbl-name">' + esc(line.name) + '</div>' +
      '<div class="lbl-grid">' + qtyCell + qtyCell2 +
      '<div><p class="k">LOT</p><p class="v mono">' + esc(lotCode) + '</p></div>' +
      '<div><p class="k">소비기한</p><p class="v mono">' + iso(expiry) + '</p></div>' +
      '</div>' +
      '<div class="lbl-bc">' + barcodeSVG(line.code) + '<div class="cs">' + esc(line.code) + '<br>' + esc(line.orderNo || '') + '</div></div>' +
      '<div class="lbl-foot">한우물푸드 · ' + esc(keep) + ' · ' + (sku ? sku.temp : '') + '</div>' +
      '</article>';
  }

  function renderLabels() {
    var sel = $('#labelPick'), stage = $('#labelStage'), hint = $('#labelHint');
    if (!sel || !stage) return;
    var flat = state.flat;
    if (!flat.length) { sel.innerHTML = ''; stage.innerHTML = '<p class="form-hint">' + (state.groups.length ? '등록된 SKU가 없어 라벨을 만들 수 없습니다. 카탈로그에 상품을 먼저 등록해 주세요.' : '발주서를 불러오면 라벨이 생성됩니다.') + '</p>'; return; }
    if (state.labelIdx >= flat.length) state.labelIdx = 0;
    sel.innerHTML = flat.map(function (x, i) {
      return '<option value="' + i + '"' + (i === state.labelIdx ? ' selected' : '') + '>' + esc(x.center) + ' · ' + esc(x.name) + ' · ' + x.boxes + '박스</option>';
    }).join('');
    var cur = flat[state.labelIdx];
    stage.innerHTML = labelMarkup(cur.center, cur, 'box') + labelMarkup(cur.center, cur, 'pallet');
    if (hint) hint.textContent = '총 ' + flat.length + '개 라인 · 100×70mm 규격';
  }

  function refreshFlat() {
    state.flat = [];
    state.groups.forEach(function (g) {
      g.lines.forEach(function (l) {
        if (!l.sku) return;
        state.flat.push({ center: g.center, name: l.name, code: l.code, sku: l.sku, qty: l.qty, boxes: l.boxes, palletCap: l.palletCap, box: l.box, orderNo: l.orderNo, temp: l.temp });
      });
    });
  }

  function renderOrders() {
    state.groups = state.order ? groupOrders(state.order.lines) : [];
    refreshFlat();
    renderSourceMeta();
    renderMapping();
    renderOrderKpis();
    renderPicking();
    renderLabels();
    renderErpBridge();
    $$('#channelSeg .seg-btn').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-sample') === state.channel); });
  }

  /* ---------- 13. 피킹 CSV ---------- */
  function pickingCSV() {
    var rows = [['발주채널', '물류센터', '입고요청일', '상품코드', '상품명', '보관온도', '발주수량', '박스입수', '박스수', '파렛트', '납품금액']];
    state.groups.forEach(function (g) {
      g.lines.forEach(function (l) {
        rows.push([
          SAMPLE_DEF[state.channel].label, g.center + '센터', g.date, l.code, l.name, l.temp,
          l.qty, l.box, l.boxes, l.pallets, l.amount
        ]);
      });
    });
    return toCSV(rows);
  }

  /* ---------- 13-2. 이카운트 ERP 업로드 브릿지 ---------- */
  var ERP_HEADER = ['일자', '거래처코드', '거래처명', '품목코드', '품목명', '수량', '단가', '적요(센터·LOT)'];
  var ERP_CENTER_SEQ = { '김포': 1, '용인': 2, '평택': 3, '대구': 4, '부산': 5, '곤지암': 6 };

  function erpCustomer(channel, center) {
    var seq = ERP_CENTER_SEQ[center] || 9;
    var pre = channel === 'kurly' ? 'KR' : 'CP';
    return {
      code: pre + '-' + String(101 + seq * 10),
      name: SAMPLE_DEF[channel].label + ' ' + center + (channel === 'kurly' ? 'FC' : '센터')
    };
  }

  function erpRows() {
    var rows = [ERP_HEADER.slice()];
    state.groups.forEach(function (g) {
      var cust = erpCustomer(state.channel, g.center);
      g.lines.forEach(function (l) {
        var lot = pickShipLot(l.sku ? l.sku.code : l.code);
        rows.push([
          g.date, cust.code, cust.name, (l.sku ? l.sku.code : l.code), l.name, l.qty,
          l.sku ? skuPrice(l.sku.code) : 0,
          g.center + '센터 · ' + (lot ? lot.lot : 'LOT 미지정')
        ]);
      });
    });
    return rows;
  }
  function erpCSV() { return toCSV(erpRows()); }
  function erpFileName() {
    return '이카운트_판매일괄등록_' + state.channel + '_' + iso(TODAY) + '.csv';
  }

  function renderErpBridge() {
    var flow = $('#erpFlow'), table = $('#erpTable'), hint = $('#erpRowHint'), badge = $('#erpBadge');
    var n = Math.max(0, state.groups.reduce(function (a, g) { return a + g.lines.length; }, 0));
    if (flow) {
      flow.innerHTML =
        '<span class="erp-step"><span class="n">1</span>' + esc(SAMPLE_DEF[state.channel].label) + ' 발주서</span>' +
        '<span class="erp-arrow">' + ico('arrow') + '</span>' +
        '<span class="erp-step"><span class="n">2</span>센터·SKU 피킹 ' + n + '행</span>' +
        '<span class="erp-arrow">' + ico('arrow') + '</span>' +
        '<span class="erp-step on"><span class="n">3</span>이카운트 판매일괄등록</span>' +
        '<span class="erp-step"><span class="n">4</span>업로드 후 전표 자동 생성</span>';
    }
    if (hint) hint.textContent = '8컬럼 · ' + n + '행';
    if (badge) { badge.textContent = n ? '변환 완료' : '대기'; badge.className = 'badge ' + (n ? 'badge-ok' : ''); }
    if (!table) return;
    if (!n) {
      table.innerHTML = '<tbody><tr><td class="mono">발주서를 불러오면 이카운트 업로드용 행이 생성됩니다.</td></tr></tbody>';
      return;
    }
    var rows = erpRows();
    var body = rows.slice(1, 5).map(function (r) {
      return '<tr>' +
        '<td class="mono">' + esc(r[0]) + '</td>' +
        '<td class="mono">' + esc(r[1]) + '</td>' +
        '<td class="cust key">' + esc(r[2]) + '</td>' +
        '<td class="mono">' + esc(r[3]) + '</td>' +
        '<td class="cust">' + esc(r[4]) + '</td>' +
        '<td class="num">' + fmt(r[5]) + '</td>' +
        '<td class="num">' + fmt(r[6]) + '</td>' +
        '<td class="mono">' + esc(r[7]) + '</td>' +
        '</tr>';
    }).join('');
    table.innerHTML = '<thead><tr>' + ERP_HEADER.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead>' +
      '<tbody>' + body + '</tbody>';
    var note = $('#erpNote');
    if (note) note.innerHTML = '이카운트 [판매 → 판매일괄등록] ' + ERP_HEADER.length + '컬럼 양식으로 변환했습니다 · 총 <b>' + n + '행</b>' +
      ' (미리보기 ' + Math.min(4, n) + '행) · 적요에 센터·LOT를 적어 두어 ERP 전표에서 바로 추적됩니다. 실제 업로드 전 거래처·품목 코드는 ERP 마스터 코드로 자동 치환됩니다.';
  }

  /* ---------- 13-3. 아침 카톡 자동 보고 ---------- */
  function centerForSku(code) {
    var best = null;
    state.groups.forEach(function (g) {
      g.lines.forEach(function (l) {
        if (l.code !== code) return;
        if (!best || l.qty > best.qty) best = { center: g.center, qty: l.qty };
      });
    });
    return best ? best.center : '';
  }

  function renderKakao() {
    var el = $('#kakaoBody'); if (!el) return;
    var rl = riskLots();
    var head = rl.filter(function (x) { return x.m.worst === 'risk'; })[0];
    var boxes = 0, amount = 0, erpN = 0;
    state.groups.forEach(function (g) { boxes += g.totalBoxes; amount += g.totalAmount; erpN += g.lines.length; });
    var lossSum = 0;
    rl.forEach(function (x) { if (x.m.worst === 'risk') lossSum += x.loss; });

    var main;
    if (head) {
      var alt = substituteLot(head.lot);
      var center = centerForSku(head.m.sku.code) || '평택';
      main = '<span class="danger">' + esc(center) + '센터 ' + esc(head.m.sku.name) + ' ' + esc(head.lot.lot) +
        '(' + Math.round(head.m.rate) + '%) 회송 위험</span> → ' +
        (alt
          ? '대체 출고 <span class="good">' + esc(alt.lot.lot) + '(' + Math.round(alt.m.rate) + '%)</span> 권장'
          : '대체 LOT 없음 — 땡처리 검토') +
        ' + 이카운트 업로드 파일 준비 완료';
    } else {
      main = '<span class="good">오늘 회송 위험 0건</span> — 전 LOT 출고 가능 + 이카운트 업로드 파일 준비 완료';
    }

    el.innerHTML =
      '<div class="kk-msg">' +
      '<p class="kk-title"><span class="tag">알림톡</span>오늘의 납품 브리핑 · ' + (TODAY.getMonth() + 1) + '.' + String(TODAY.getDate()).padStart(2, '0') + ' (' + DOW[TODAY.getDay()] + ')</p>' +
      '<p class="kk-main">' + main + '</p>' +
      '<div class="kk-list">' +
      '<span>납품 <b>' + state.groups.length + '</b>센터 · <b>' + boxes + '</b>박스 · <b>' + fmt(amount) + '</b>원</span>' +
      '<span>회송 위험 <b>' + rl.filter(function (x) { return x.m.worst === 'risk'; }).length + '</b>LOT · 예상 손실 <b>' + fmt(lossSum) + '</b>원</span>' +
      '<span>이카운트 판매일괄등록 <b>' + erpN + '</b>행 · 피킹 리스트 · 라벨 준비</span>' +
      '</div>' +
      '</div>';
  }

  /* ---------- 14. 대시보드 ---------- */
  function renderDash() {
    var pieces = 0, boxes = 0, amount = 0, lines = 0;
    state.groups.forEach(function (g) { pieces += g.totalQty; boxes += g.totalBoxes; amount += g.totalAmount; lines += g.lines.length; });
    var rl = riskLots();
    var riskCount = rl.filter(function (x) { return x.m.worst === 'risk'; }).length;
    var warnCount = rl.filter(function (x) { return x.m.worst === 'warn'; }).length;
    var couFail = 0, kurFail = 0, lossSum = 0;
    rl.forEach(function (x) {
      if (!x.m.chans[0].ok) couFail++;
      if (!x.m.chans[1].ok) kurFail++;
      if (x.m.worst === 'risk') lossSum += x.loss;
    });
    var st = marginStats();

    var sub = $('#dashSub');
    if (sub) {
      sub.innerHTML = '<b>' + state.groups.length + '개 센터</b> ' + boxes + '박스 출고 · 회송 위험 <b class="rose">' + riskCount + ' LOT</b>' +
        (riskCount ? ' · 예상 손실 <b>' + won(lossSum) + '</b>' : ' · 예상 손실 없음') +
        ' · 순마진 <b>' + fx1(st.avg) + '%</b>';
    }
    var badge = $('#alertBadge');
    if (badge) badge.textContent = '회송 ' + riskCount + (warnCount ? ' · 임박 ' + warnCount : '');
    var bell = $('#bellDot');
    if (bell) bell.style.display = (riskCount > 0) ? 'block' : 'none';

    var kp = $('#dashKpis');
    if (kp) {
      kp.innerHTML =
        '<article class="kpi" style="--bar:#0A1A2A"><div class="kpi-top"><span class="kpi-label">총 발주 박스</span><span class="kpi-ico">' + ico('box') + '</span></div>' +
        '<p class="kpi-value">' + boxes + '<span class="unit">박스</span></p>' +
        '<p class="kpi-foot"><span class="delta">' + lines + '개 라인</span>' + fmt(pieces) + '개 낱개</p></article>' +

        '<article class="kpi" style="--bar:#0E9B7E"><div class="kpi-top"><span class="kpi-label">납품 예정액</span><span class="kpi-ico">' + ico('won') + '</span></div>' +
        '<p class="kpi-value"><span class="pre">₩</span>' + fmt(amount) + '</p>' +
        '<p class="kpi-foot">이번 주 확정 발주 기준</p></article>' +

        '<article class="kpi ' + (riskCount ? 'is-risk' : '') + '" style="--bar:#D62C52"><div class="kpi-top"><span class="kpi-label">회송 위험 LOT</span><span class="kpi-ico">' + ico('alert') + '</span></div>' +
        '<p class="kpi-value">' + riskCount + '<span class="unit">건</span></p>' +
        '<p class="kpi-foot">쿠팡 ' + couFail + ' · 컬리 ' + kurFail + (warnCount ? ' · 임박 ' + warnCount : '') + '</p></article>' +

        '<article class="kpi" style="--bar:#0B7A63"><div class="kpi-top"><span class="kpi-label">이번 달 평균 순마진율</span><span class="kpi-ico">' + ico('chart') + '</span></div>' +
        '<p class="kpi-value">' + fx1(st.avg) + '<span class="unit">%</span></p>' +
        '<p class="kpi-foot"><span class="delta ' + (st.avg >= 13.1 ? 'up' : 'down') + '">' + (st.avg >= 13.1 ? '▲' : '▼') + ' ' + fx1(Math.abs(st.avg - 13.1)) + '%p</span>지난달 대비 · 저마진 ' + (st.low + st.neg) + ' SKU</p></article>';
    }

    var al = $('#alertList');
    if (al) {
      if (!rl.length) {
        al.innerHTML = '<div class="alert" style="border-color:var(--teal-line);background:var(--teal-bg)">' +
          '<span class="alert-ico" style="background:#fff;color:var(--teal)">' + ico('check') + '</span>' +
          '<div class="alert-body"><p class="alert-title">오늘 출고 가능한 LOT만 남았습니다.</p>' +
          '<p class="alert-meta">회송 위험 0건 · 전 LOT 출고 마감 여유 확보</p></div></div>';
      } else {
        al.innerHTML = rl.slice(0, 2).map(function (x) {
          var m = x.m, lot = x.lot;
          var fail = !m.chans[0].ok && !m.chans[1].ok ? '쿠팡·컬리 기준' : (!m.chans[0].ok ? '쿠팡 50% 기준' : '컬리 ' + m.chans[1].th + '% 기준');
          var title = esc(m.sku.name) + ' <span class="lot">' + esc(lot.lot) + '</span> 잔여 소비기한 ' + Math.round(m.rate) + '% — ' + fail + ' 미달로 ' + (m.worst === 'risk' ? '회송 위험!' : '출고 임박');
          var meta = '입고 ' + mdw(m.inbound) + ' · 재고 ' + lot.stock + '박스 · ' +
            (m.worst === 'risk' ? '예상 손실 <b>' + won(x.loss) + '</b>' : '출고 마감 <b>' + dday(m.chans[0].ok ? m.chans[1].deadline : m.chans[0].deadline) + '</b>');
          return '<div class="alert"><span class="alert-ico">' + ico('alert') + '</span>' +
            '<div class="alert-body"><p class="alert-title">' + title + '</p><p class="alert-meta">' + meta + '</p></div>' +
            '<div class="alert-go"><button class="btn btn-line btn-sm" type="button" data-go="shelf">소비기한에서 보기' + ico('arrow') + '</button></div></div>';
        }).join('');
      }
    }

    renderCenters();
    renderDashLabelList();
    renderLabelMiniBadge();
    renderKakao();
  }

  var CENTER_STATUS = [
    { label: '출고 완료', cls: 'badge-ok', bar: '', pct: 100, note: '1호차 상차 완료' },
    { label: '피킹 중', cls: 'badge-warn', bar: 'warn', pct: 66, note: '피킹 66% 진행' },
    { label: '상차 대기', cls: 'badge', bar: 'wait', pct: 34, note: '14:00 상차 예정' },
    { label: '편성 완료', cls: 'badge', bar: 'wait', pct: 12, note: '16:00 상차 예정' }
  ];

  function renderCenters() {
    var box = $('#centerList'); if (!box) return;
    var hint = $('#centerHint');
    if (hint) hint.textContent = state.groups.length + '개 센터 · ' + state.groups.reduce(function (a, g) { return a + g.lines.length; }, 0) + '개 라인';
    if (!state.groups.length) { box.innerHTML = '<p class="form-hint">발주서를 불러오면 센터별 출고 현황이 표시됩니다.</p>'; return; }
    box.innerHTML = state.groups.map(function (g) {
      var st = CENTER_STATUS[g.statusIdx] || CENTER_STATUS[3];
      return '<div class="center-row">' +
        '<div class="center-main"><span class="center-time">' + g.time + '</span>' +
        '<span style="min-width:0"><span class="center-name">' + esc(g.center) + '센터</span>' +
        '<span class="center-sub" style="display:block">' + g.lines.length + '개 SKU · ' + fmt(g.totalQty) + '개 · ' + g.totalBoxes + '박스</span></span></div>' +
        '<div class="center-right"><span class="center-amt">' + won(g.totalAmount) + '</span><span class="badge ' + st.cls + '">' + st.label + '</span></div>' +
        '<div class="progress ' + st.bar + '"><i style="width:' + st.pct + '%"></i></div>' +
        '<div class="center-foot"><span>' + g.pallets + '파렛트</span><span>' + st.note + '</span></div>' +
        '</div>';
    }).join('');
  }

  /* ---------- 15. 표시사항 ---------- */
  var LABELS = {
    'SKU-GY-200': { status: 'done', type: '유가공품', amount: '200g', materials: '원유(국산) 85%, 설탕, 유산균', allergy: '우유 함유', keep: '냉장 0~10℃', expiry: '제조일로부터 21일' },
    'SKU-SB-800': { status: 'done', type: '식육추출가공품', amount: '800g', materials: '한우 사골(국산) 62%, 정제수, 무, 대파', allergy: '쇠고기 함유', keep: '냉동 -18℃ 이하', expiry: '제조일로부터 180일' },
    'SKU-CB-100': { status: 'check', type: '즉석조리식품', amount: '100g', materials: '닭가슴살(국산) 92%, 정제수, 천일염', allergy: '닭고기 함유', keep: '냉장 0~10℃', expiry: '제조일로부터 14일' },
    'SKU-CK-40': { status: 'check', type: '과자류', amount: '40g', materials: '아몬드, 단백질분말(대두), 버터, 설탕', allergy: '우유, 대두, 호두 함유', keep: '실온 1~35℃', expiry: '제조일로부터 180일' },
    'SKU-MD-600': { status: 'done', type: '만두류', amount: '600g', materials: '밀가루(미국산), 돼지고기(국산), 부추, 양파', allergy: '밀, 돼지고기 함유', keep: '냉동 -18℃ 이하', expiry: '제조일로부터 270일' }
  };
  var LM_ORDER = ['SKU-GY-200', 'SKU-SB-800', 'SKU-CB-100', 'SKU-CK-40', 'SKU-MD-600'];
  var LM_PICK = ['SKU-CB-100', 'SKU-GY-200', 'SKU-SB-800', 'SKU-CK-40'];

  function lmBadgeText() {
    var need = LM_ORDER.filter(function (c) { return LABELS[c].status !== 'done'; }).length;
    return { need: need, text: need ? '확인 필요 ' + need + '건' : '전 SKU 완료' };
  }
  function renderLabelMiniBadge() {
    var b = lmBadgeText();
    var el = $('#lmBadge'); if (el) { el.textContent = (LM_ORDER.length - b.need) + ' / ' + LM_ORDER.length + ' 완료'; el.className = 'badge ' + (b.need ? 'badge-warn' : 'badge-ok'); }
    var w = $('#lmWarn'); if (w) { w.textContent = b.text; w.className = 'badge ' + (b.need ? 'badge-warn' : 'badge-ok'); }
  }

  function renderDashLabelList() {
    var el = $('#dashLabelList'); if (!el) return;
    el.innerHTML = LM_ORDER.slice(0, 4).map(function (code) {
      var s = skuByCode(code), l = LABELS[code], done = l.status === 'done';
      return '<div class="label-mini"><div style="min-width:0"><p class="name">' + esc(s.name) + '</p>' +
        '<p class="code">' + code + '</p></div>' +
        '<span class="badge ' + (done ? 'badge-ok' : 'badge-warn') + '">' + (done ? '표시 완료' : '확인 필요') + '</span></div>';
    }).join('');
  }

  function foodLabelMarkup(code) {
    var s = skuByCode(code), l = LABELS[code];
    return '<div class="foodlabel"><h4>한글표시사항</h4>' +
      '<div class="fl-row"><span class="k">제품명</span><span class="v">' + esc(s.name) + '</span></div>' +
      '<div class="fl-row"><span class="k">식품유형</span><span class="v">' + esc(l.type) + '</span></div>' +
      '<div class="fl-row"><span class="k">내용량</span><span class="v">' + esc(l.amount) + '</span></div>' +
      '<div class="fl-row"><span class="k">원재료명</span><span class="v">' + esc(l.materials) + '</span></div>' +
      '<div class="fl-allergy">알레르기 유발물질: ' + esc(l.allergy) + '</div>' +
      '<div class="fl-row" style="margin-top:4px"><span class="k">보관방법</span><span class="v">' + esc(l.keep) + '</span></div>' +
      '<div class="fl-row"><span class="k">소비기한</span><span class="v">' + esc(l.expiry) + '</span></div>' +
      '<div class="fl-foot">영업소: 한우물푸드 · 경기도 평택시 · 053-000-0000<br>부정·불량식품 신고: 국번없이 1399</div>' +
      '</div>';
  }

  function renderLabelModule() {
    var list = $('#lmList');
    if (list) {
      list.innerHTML = LM_ORDER.map(function (code) {
        var s = skuByCode(code), l = LABELS[code], done = l.status === 'done';
        return '<div class="lm-item"><span class="nm">' + esc(s.name) + '</span>' +
          '<span class="code mono" style="color:var(--faint);font-size:9.5px">' + code + '</span>' +
          '<span class="badge ' + (done ? 'badge-ok' : 'badge-warn') + '">' + (done ? '표시 완료' : '원재료 확인') + '</span></div>';
      }).join('');
    }
    var pick = $('#lmPick');
    if (pick) {
      pick.innerHTML = LM_PICK.map(function (c, i) {
        return '<option value="' + i + '"' + (i === state.lmIdx ? ' selected' : '') + '>' + esc(skuByCode(c).name) + '</option>';
      }).join('');
    }
    var prev = $('#lmPreview');
    if (prev) prev.innerHTML = foodLabelMarkup(LM_PICK[state.lmIdx] || LM_PICK[0]);
    renderLabelMiniBadge();
  }

  /* ---------- 16. 소비기한 뷰 ---------- */
  function renderShelfSummary() {
    var el = $('#shelfSummary'); if (!el) return;
    var counts = { ok: 0, warn: 0, risk: 0 }, loss = 0, soonest = null, total = 0;
    allLots().forEach(function (l) {
      var m = lotMetrics(l); if (!m) return;
      total++;
      counts[m.worst]++;
      if (m.worst === 'risk') loss += lotLoss(l, m.sku).returnLoss;
      m.chans.forEach(function (c) {
        if (!c.ok) return;
        if (!soonest || c.deadline < soonest.date) soonest = { date: c.deadline, ch: c.ch, lot: l.lot };
      });
    });
    el.innerHTML =
      '<div class="sstat ok"><p class="l">출고 가능</p><p class="v">' + counts.ok + '<span>LOT</span></p><p class="m">기준 충족</p></div>' +
      '<div class="sstat warn"><p class="l">출고 임박</p><p class="v">' + counts.warn + '<span>LOT</span></p><p class="m">' + (soonest ? '최근 마감 ' + dday(soonest.date) : '마감 임박 없음') + '</p></div>' +
      '<div class="sstat risk"><p class="l">회송 위험</p><p class="v">' + counts.risk + '<span>LOT</span></p><p class="m">' + (counts.risk ? '입고 기준 미달' : '미달 없음') + '</p></div>' +
      '<div class="sstat ' + (loss ? 'risk' : 'ok') + '"><p class="l">예상 회송 손실</p><p class="v">' + (loss ? fmt(loss) : '0') + '<span>원</span></p><p class="m">회송 확정 시 기준</p></div>';

    var crit = $('#critDate');
    if (crit) crit.textContent = iso(TODAY) + ' (' + DOW[TODAY.getDay()] + ') 기준';
  }

  function lotCard(lot) {
    var m = lotMetrics(lot); if (!m) return '';
    var sku = m.sku;
    var loss = lotLoss(lot, sku);
    var cls = 's-' + m.worst;
    var head = '<div class="lot-head"><div class="lot-id"><span class="lot-code">' + esc(lot.lot) + '</span>' +
      '<span class="chip ' + (sku.temp === '상온' ? 'chip-warn' : 'chip-cold') + '">' + esc(sku.temp) + '</span></div>' +
      '<span class="badge ' + (m.worst === 'risk' ? 'badge-risk' : m.worst === 'warn' ? 'badge-warn' : 'badge-ok') + '">' +
      (m.worst === 'risk' ? '회송 위험' : m.worst === 'warn' ? '출고 임박' : '출고 가능') + '</span></div>';

    var chRows = m.chans.map(function (c) {
      var label = c.ch === 'coupang' ? '쿠팡' : '컬리';
      var statusText = c.status === 'risk' ? '입고 불가' : c.status === 'warn' ? '임박 ' + dday(c.deadline) : '가능';
      var fillCls = c.status === 'risk' ? 'risk' : c.status === 'warn' ? 'warn' : '';
      return '<div class="ch-row">' +
        '<span class="ch-name">' + label + ' <span class="th">기준 ' + c.th + '%</span></span>' +
        '<span class="ch-verdict ' + c.status + '">' + statusText + '</span>' +
        '<span class="ch-bar"><span class="fill ' + fillCls + '" style="width:' + m.rate.toFixed(1) + '%;background:' + (c.status === 'risk' ? '#D62C52' : c.status === 'warn' ? '#C07A08' : '#0E9B7E') + '"></span>' +
        '<span class="tick" style="left:' + c.th + '%"></span></span>' +
        '</div>';
    }).join('');

    var verdict;
    if (m.worst === 'risk') {
      var failCou = !m.chans[0].ok, failKur = !m.chans[1].ok;
      var target = failCou && failKur ? '쿠팡·컬리 모두' : (failCou ? '쿠팡' : '컬리');
      verdict = '<div class="verdict"><b>' + target + ' 기준 미달 — 회송 대신 땡처리 전환 권고</b>' +
        '<div class="verdict-row"><span>회송 확정 시 손실 <span class="money">' + won(loss.returnLoss) + '</span></span>' +
        '<span>땡처리 시 <span class="money">' + won(loss.ttangLoss) + '</span> (' + won(loss.save) + ' 절감)</span></div></div>';
    } else if (m.worst === 'warn') {
      var warnChans = m.chans.filter(function (c) { return c.status === 'warn'; });
      warnChans.sort(function (a, b) { return a.deadline - b.deadline; });
      var wc = warnChans[0] || m.chans[0];
      var chName = wc.ch === 'coupang' ? '쿠팡' : '컬리';
      var leftToday = Math.max(0, diffDays(TODAY, wc.deadline));
      var tail = leftToday === 0
        ? '오늘 안에 출고를 확정해야 합니다.'
        : chName + ' 기준 ' + wc.th + '%까지 ' + leftToday + '일 남았습니다. 상차 전 출고 확정이 필요합니다.';
      verdict = '<div class="verdict warn"><b>출고 마감 ' + dday(wc.deadline) + ' (' + md(wc.deadline) + ')</b> — ' + tail + '</div>';
    } else {
      verdict = '<div class="verdict ok"><b>양 채널 모두 입고 가능</b> — 잔여 ' + Math.round(m.rate) + '%, 출고 마감 ' + dday(m.chans[0].deadline) + ' 이상 여유.</div>';
    }

    var altBlock = '';
    if (m.worst === 'risk') {
      var alt = substituteLot(lot);
      if (alt) {
        var cover = Math.min(alt.lot.stock, lot.stock);
        var saved = Math.round((loss.returnLoss * cover / lot.stock) / 1000) * 1000;
        altBlock = '<div class="alt"><p class="alt-head">' + ico('snow') + '대체 출고 추천</p>' +
          '<p class="alt-main"><span class="mono">' + esc(alt.lot.lot) + '</span> · 잔여 ' + Math.round(alt.m.rate) + '% · 가용 ' + alt.lot.stock + '박스</p>' +
          '<p class="alt-meta">위험 재고 ' + lot.stock + '박스 중 <b>' + cover + '박스</b>를 대체 LOT로 돌리면 회송 손실 ' + won(loss.returnLoss) +
          ' → <b>' + won(Math.max(0, loss.returnLoss - saved)) + '</b> (' + won(saved) + ' 절감)</p>' +
          '<div class="alt-actions">' +
          '<button class="alt-jump" type="button" data-jump="lot-' + esc(alt.lot.id) + '">' + ico('arrow') + esc(alt.lot.lot) + ' 카드로</button>' +
          '<button class="btn btn-line btn-sm" type="button" data-ttang="' + esc(lot.id) + '">' + ico('tag') + 'B2B 땡처리 채널 넘기기</button>' +
          '</div></div>';
      } else {
        altBlock = '<div class="alt none"><p class="alt-head">' + ico('alert') + '대체 출고 추천 없음</p>' +
          '<p class="alt-main">동일 SKU의 출고 가능한 LOT이 없습니다</p>' +
          '<p class="alt-meta">생산 계획을 확인하거나, 땡처리 채널로 전환해 폐기 손실을 줄이세요.</p>' +
          '<div class="alt-actions"><button class="btn btn-line btn-sm" type="button" data-ttang="' + esc(lot.id) + '">' + ico('tag') + 'B2B 땡처리 채널 넘기기</button></div></div>';
      }
    }

    var tt = state.ttang[lot.id];
    var ttState = tt
      ? '<div class="ttang-state">' + ico('check') + esc(tt.channel) + ' 넘김 접수 · ' + tt.boxes + '박스 · 회수 예정 <b>' + won(tt.recover) + '</b></div>'
      : '';

    return '<article class="lot ' + cls + (lot.user ? ' is-user' : '') + (tt ? ' is-ttang' : '') + '" id="lot-' + esc(lot.id) + '">' +
      (lot.user ? '<button class="lot-del" type="button" data-del="' + esc(lot.id) + '" aria-label="' + esc(lot.lot) + ' 삭제">' + ico('x') + '</button>' : '') +
      head +
      '<h3>' + esc(sku.name) + '</h3>' +
      '<p class="lot-meta"><span>제조 <b>' + iso(m.made) + '</b></span><span>총 <b>' + m.total + '일</b></span>' +
      '<span>입고 <b>' + iso(m.inbound) + '</b></span><span>재고 <b>' + lot.stock + '박스</b></span>' +
      '<span>소비기한 <b>' + iso(m.expiry) + '</b></span></p>' +
      '<div class="remain"><p class="remain-num ' + m.worst + '">' + Math.round(m.rate) + '<span class="p">%</span></p>' +
      '<div class="remain-side">입고일 기준 잔여<b>' + m.left + '일 / ' + m.total + '일</b></div></div>' +
      '<div class="gauge"><div class="bar"><span class="fill ' + (m.worst === 'risk' ? 'risk' : m.worst === 'warn' ? 'warn' : '') + '" style="width:' + m.rate.toFixed(1) + '%"></span>' +
      '<span class="tick" style="left:50%" title="쿠팡 50%"></span><span class="tick" style="left:' + m.chans[1].th + '%;background:#5F0080" title="컬리 ' + m.chans[1].th + '%"></span></div>' +
      '<div class="scale"><span>0%</span><span>쿠팡 50 · 컬리 ' + m.chans[1].th + '%</span><span>100%</span></div></div>' +
      '<div class="ch">' + chRows + '</div>' + verdict + altBlock + ttState + '</article>';
  }

  function renderShelf() {
    renderShelfSummary();
    var el = $('#lotGrid'); if (!el) return;
    var html = allLots().map(lotCard).join('');
    el.innerHTML = html;
  }

  function fillSkuSelect() {
    var sel = $('#fSku'); if (!sel) return;
    sel.innerHTML = CATALOG.map(function (s) {
      return '<option value="' + s.code + '">' + esc(s.name) + ' · ' + s.temp + '</option>';
    }).join('');
  }

  /* ---------- 17. 마진 뷰 ---------- */
  function renderMarginSummary() {
    var el = $('#marginSummary'); if (!el) return;
    var st = marginStats();
    var bars = CATALOG.map(function (s) {
      var r = skuMargin(s.code);
      var w = Math.max(2, Math.min(100, Math.abs(r.rate) / 30 * 100));
      if (r.rate < 0) w = 4;
      var cls = r.rate < 0 ? 'risk' : r.rate < 10 ? 'warn' : '';
      return '<div class="mbar"><span class="n">' + esc(s.name.replace(/\s?\d+g$/, '')) + '</span>' +
        '<span class="t"><i class="' + cls + '" style="width:' + w.toFixed(1) + '%"></i><b></b></span>' +
        '<span class="p">' + fx1(r.rate) + '%</span></div>';
    }).join('');
    el.innerHTML =
      '<div><p class="eyebrow">채널별 실질 마진</p>' +
      '<div class="msum-big"><p class="msum-num">' + fx1(st.avg) + '<span>%</span></p>' +
      '<p class="msum-sub">가중 평균 순마진율<br>월 매출 <b>' + won(st.rev) + '</b> 기준</p></div>' +
      '<div class="msum-stats">' +
      '<div class="msum-stat"><p class="l">월 공헌이익</p><p class="v">' + won(st.cm) + '</p></div>' +
      '<div class="msum-stat"><p class="l">저마진 SKU</p><p class="v ' + (st.low ? 'rose' : '') + '">' + st.low + '개</p></div>' +
      '<div class="msum-stat"><p class="l">적자 SKU</p><p class="v ' + (st.neg ? 'rose' : '') + '">' + st.neg + '개</p></div>' +
      '</div></div>' +
      '<div class="mbars">' + bars + '</div>';
  }

  function skuCard(s) {
    var m = state.margin[s.code];
    var r = skuMargin(s.code);
    var fields = MARGIN_FIELDS.map(function (f) {
      return '<div class="field"><label>' + f.label + ' <span style="color:var(--faint)">' + f.unit + '</span></label>' +
        '<input type="number" data-f="' + f.k + '" value="' + m[f.k] + '" step="' + f.step + '" min="0" inputmode="decimal" aria-label="' + esc(s.name) + ' ' + f.label + '"></div>';
    }).join('');
    var cls = r.rate < 0 ? ' neg' : (r.rate < 10 ? ' low' : '');
    var alertCls = r.rate < 0 ? ' risk' : (r.rate < 10 ? '' : ' ok');
    var alertMsg = r.rate < 0 ? '적자 — 단가 인상·물류비 재협상 필요' : (r.rate < 10 ? '저마진(10% 미만) — 쿠폰 분담·장려금 축소 검토' : '권장 마진 확보 · 월 기여 ' + won(r.cm * s.monthQty));
    return '<article class="skucard' + cls + '" id="sk-' + s.code + '" data-sku="' + s.code + '">' +
      '<div class="sk-head"><div style="min-width:0"><p class="sk-name">' + esc(s.name) + '</p>' +
      '<p class="sk-code">' + s.code + ' · 1박스 ' + s.box + '입</p></div>' +
      '<span class="chip ' + (s.temp === '상온' ? 'chip-warn' : 'chip-cold') + '">' + s.temp + '</span></div>' +
      '<div class="sk-res"><p class="cm" data-cm>' + won(r.cm) + '<span>/개</span></p>' +
      '<span class="rate' + (r.rate < 0 ? ' risk' : r.rate < 10 ? ' warn' : '') + '" data-rate>' + fx1(r.rate) + '%</span></div>' +
      '<div class="sk-fields">' + fields + '</div>' +
      '<p class="sk-alert' + alertCls + '" data-alert>' + alertMsg + '</p>' +
      '</article>';
  }

  function renderSkuGrid() {
    var el = $('#skuGrid'); if (!el) return;
    el.innerHTML = CATALOG.map(skuCard).join('');
  }

  function updateSkuCard(code) {
    var card = $('#sk-' + code); if (!card) return;
    var r = skuMargin(code);
    var s = skuByCode(code);
    var cm = card.querySelector('[data-cm]');
    if (cm) cm.innerHTML = won(r.cm) + '<span>/개</span>';
    var rate = card.querySelector('[data-rate]');
    if (rate) { rate.textContent = fx1(r.rate) + '%'; rate.className = 'rate' + (r.rate < 0 ? ' risk' : r.rate < 10 ? ' warn' : ''); }
    card.classList.toggle('neg', r.rate < 0);
    card.classList.toggle('low', r.rate >= 0 && r.rate < 10);
    var a = card.querySelector('[data-alert]');
    if (a) {
      a.className = 'sk-alert' + (r.rate < 0 ? ' risk' : r.rate < 10 ? '' : ' ok');
      a.textContent = r.rate < 0 ? '적자 — 단가 인상·물류비 재협상 필요' : (r.rate < 10 ? '저마진(10% 미만) — 쿠폰 분담·장려금 축소 검토' : '권장 마진 확보 · 월 기여 ' + won(r.cm * s.monthQty));
    }
  }

  /* ---------- 18. 인쇄 뷰 ---------- */
  function buildSheets() {
    var gs = state.groups || [];
    if (!gs.length) return '<div class="sheet"><h2>피킹 리스트</h2><p class="sheet-sub">발주서를 먼저 불러와 주세요.</p></div>';
    var day = iso(TODAY);
    var html = '';
    gs.forEach(function (g) {
      var rows = g.lines.map(function (l, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(l.name) + '<br><span style="color:#5C7080;font-size:9.5px">' + l.code + ' · ' + l.temp + '</span></td>' +
          '<td class="r">' + fmt(l.qty) + '</td><td class="r">' + (l.sku ? l.boxes + '박스' + (l.loose ? '+' + l.loose : '') : '확인 필요') + '</td>' +
          '<td class="r">' + (l.sku ? l.pallets : '—') + '</td><td class="r">' + (l.sku ? fmt(l.amount) : '—') + '</td></tr>';
      }).join('');
      html += '<div class="sheet">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap">' +
        '<div><h2>공장 피킹 리스트 · ' + esc(g.center) + '센터</h2>' +
        '<p class="sheet-sub">한우물푸드 · 출고일 ' + day + ' · ' + g.time + ' 상차 · 발주 ' + esc(SAMPLE_DEF[state.channel].label) + '</p></div>' +
        '<p style="font-size:10px;color:#5C7080;font-weight:700">' + fmt(g.totalQty) + '개 / ' + g.totalBoxes + '박스 / ' + g.pallets + '파렛트</p></div>' +
        '<table class="sheet-table"><thead><tr><th>#</th><th>상품</th><th class="r">수량(개)</th><th class="r">박스</th><th class="r">파렛트</th><th class="r">납품액</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<div style="display:flex;justify-content:space-between;margin-top:12px;font-size:9.5px;color:#5C7080"><span>피킹 담당 ________</span><span>출고 확인 ________</span></div>' +
        '</div>';
    });
    var flat = state.flat.slice(0, 4);
    html += '<div class="sheet"><h2>박스 라벨</h2><p class="sheet-sub">100×70mm · 박스 입수·LOT·소비기한 자동 표기</p>' +
      '<div class="sheet-labels">' + flat.map(function (x) { return labelMarkup(x.center, x, 'box'); }).join('') + '</div></div>';
    return html;
  }

  function openPrint() {
    var html = buildSheets();
    var mb = $('#modalBody'), pr = $('#printRoot'), md = $('#printModal');
    if (mb) mb.innerHTML = html;
    if (pr) pr.innerHTML = html;
    if (md) md.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closePrint() {
    var md = $('#printModal');
    if (md) md.classList.remove('open');
    document.body.style.overflow = '';
  }

  /* ---------- 18-2. B2B 땡처리 채널 (시뮬레이션) ---------- */
  var ttangLot = null;

  function openTtang(lotId) {
    var lot = allLots().filter(function (l) { return l.id === lotId; })[0];
    var p = lot ? ttangPlan(lot) : null;
    var mb = $('#ttangBody');
    var md = $('#ttangModal');
    if (!lot || !p || !mb || !md) return;
    ttangLot = lot;
    var altVal = p.alt ? Math.round((p.cover * p.sku.box * skuPrice(p.sku.code)) / 1000) * 1000 : 0;
    var options = '';
    if (p.alt) {
      options += '<div class="tt-opt best"><div class="l">대체 LOT 출고 (' + esc(p.alt.lot.lot) + ' · ' + p.cover + '박스)' +
        '<span>정상 납품가 그대로 — 회송·폐기 없음</span></div>' +
        '<div class="v">' + won(altVal) + '<small>회수 · 손실 0</small></div></div>';
    }
    options += '<div class="tt-opt"><div class="l">B2B 땡처리 채널 넘기기 (' + (p.alt ? '잔여 ' + p.rest + '박스 · ' : '') + '회수율 45%)' +
      '<span>급식·도매 반값몰 · 당일 픽업 · 수수료 포함</span></div>' +
      '<div class="v">' + won(p.alt ? Math.round((p.rest * p.boxCost * 0.45) / 1000) * 1000 : p.recover) +
      '<small>회수 · 손실 ' + won(p.alt ? p.restLoss : p.ttangLoss) + '</small></div></div>';
    options += '<div class="tt-opt dump"><div class="l">즉시 폐기<span>원가 + 폐기 처리비(박스당 800원)</span></div>' +
      '<div class="v">₩0<small>회수 · 손실 ' + won(p.dumpLoss) + '</small></div></div>';
    options += '<div class="tt-opt dump"><div class="l">회송 확정<span>패널티·왕복 운송 4,500원/박스 포함</span></div>' +
      '<div class="v">₩0<small>회수 · 손실 ' + won(p.ret.returnLoss) + '</small></div></div>';

    var planLoss = p.alt ? p.restLoss : p.ttangLoss;
    var defend = p.ret.returnLoss - planLoss;
    var reco = p.alt
      ? '권장: 대체 LOT ' + p.cover + '박스 출고 + 잔여 ' + p.rest + '박스 땡처리 → 순손실 <span class="money">' + won(planLoss) + '</span>' +
        '<br>회송 확정(' + won(p.ret.returnLoss) + ') 대비 <b>' + won(defend) + '</b> 방어'
      : '권장: 대체 LOT이 없어 땡처리 전환이 최소 손실 — 순손실 <span class="money">' + won(planLoss) + '</span>' +
        '<br>회송 확정(' + won(p.ret.returnLoss) + ') 대비 <b>' + won(defend) + '</b> 방어';

    mb.innerHTML =
      '<div class="tt-head"><div style="min-width:0">' +
      '<span class="tt-lot">' + esc(lot.lot) + '</span>' +
      '<p class="tt-name">' + esc(p.sku.name) + '</p>' +
      '<p class="tt-meta"><span>잔여 <b>' + Math.round(p.m.rate) + '%</b></span><span>재고 <b>' + lot.stock + '박스</b></span>' +
      '<span>입고 <b>' + iso(p.m.inbound) + '</b></span><span>소비기한 <b>' + iso(p.m.expiry) + '</b></span></p></div>' +
      '<span class="badge badge-risk">회송 위험</span></div>' +
      '<div class="tt-opts">' + options + '</div>' +
      '<div class="tt-reco">' + reco + '</div>' +
      '<p class="tt-note">시뮬레이션입니다 — 실제 채널 전환은 담당자 확인 후 이카운트에 반품·기타출고 전표로 반영됩니다. 회수율 45%·폐기 처리비 800원/박스는 데모 가정치입니다.</p>';

    md.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeTtang() {
    var md = $('#ttangModal');
    if (md) md.classList.remove('open');
    document.body.style.overflow = '';
    ttangLot = null;
  }

  function confirmTtang() {
    var lot = ttangLot;
    if (!lot) { closeTtang(); return; }
    var p = ttangPlan(lot);
    if (!p) { closeTtang(); return; }
    var boxes = p.alt ? p.rest : lot.stock;
    var recover = p.alt ? Math.round((p.rest * p.boxCost * 0.45) / 1000) * 1000 : p.recover;
    state.ttang[lot.id] = { channel: 'B2B 땡처리 채널', boxes: boxes, recover: recover };
    closeTtang();
    renderShelf();
    renderDash();
    toast(lot.lot + ' · ' + boxes + '박스 땡처리 채널 넘김 접수 · 회수 예정 ' + won(recover));
  }

  /* ---------- 18-3. AI 비정형 스펙서 판독 & 식약처 법규 검수 ---------- */
  var AI_CODE = 'SKU-CB-100';
  var AI_DOC = {
    file: 'OEM_배합표_닭가슴살_v3.pdf',
    meta: '3p · 2026-11-28 · 한우물푸드 OEM',
    ingredients: [
      { ing: '닭가슴살(국산)', pct: 88.0 },
      { ing: '정제수', pct: 6.0 },
      { ing: '대두단백(대두)', pct: 3.0, hot: true },
      { ing: '유청분말(우유)', pct: 2.0, hot: true },
      { ing: '천일염', pct: 1.0 }
    ],
    sodium: { label: 1120, tested: 1380, limit: 20 }
  };

  function renderAiDoc() {
    var el = $('#aiDoc'); if (!el) return;
    el.innerHTML = '<div class="ai-doc-bar">' + ico('file') + esc(AI_DOC.file) +
      '<span class="mono">' + esc(AI_DOC.meta) + '</span></div>' +
      '<div class="ai-doc-body"><p class="hd">배합비 (p.3 표 2 · 원재료명 및 함량)</p>' +
      AI_DOC.ingredients.map(function (r) {
        return '<div class="ai-doc-row' + (r.hot ? ' hot' : '') + '"><span class="ing">' + esc(r.ing) + '</span><span class="pct">' + r.pct.toFixed(1) + '%</span></div>';
      }).join('') +
      '<p class="ai-doc-row" style="border-top:1px dotted var(--line)"><span class="ing" style="color:var(--faint)">나트륨 (시험성적서 2026-11-28)</span><span class="pct">' + fmt(AI_DOC.sodium.tested) + 'mg</span></p>' +
      '</div>';
  }

  function aiSodiumGap() {
    var s = AI_DOC.sodium;
    return Math.round((s.tested - s.label) / s.label * 1000) / 10;
  }

  function aiResultsHTML() {
    var lb = LABELS[AI_CODE];
    var gap = aiSodiumGap();
    var items = [
      {
        sev: state.aiFixApplied ? 'ok' : 'risk', cat: '알레르기',
        t: state.aiFixApplied ? '알레르기 “대두” 표기 — 반영 완료' : '알레르기 유발물질 “대두” 표기 누락 위험',
        d: '배합표 <b>대두단백 3.0%</b> 사용 → 한글표시사항 알레르기 문구는 <b>“' + esc(lb.allergy) + '”</b>뿐입니다.',
        e: '근거: ' + AI_DOC.file + ' p.3 표2 ↔ 표시사항 알레르기 항목',
        fix: state.aiFixApplied ? '반영됨 · “대두” 추가' : '표시사항에 반영'
      },
      {
        sev: state.aiFixApplied ? 'ok' : 'risk', cat: '알레르기',
        t: state.aiFixApplied ? '알레르기 “우유” 표기 — 반영 완료' : '알레르기 유발물질 “우유” 표기 누락 위험',
        d: '유청분말(유가공품) <b>2.0%</b> 투입 — 복합원재료 유래 우유를 알레르기 문구에 적어야 합니다.',
        e: '근거: 배합표 p.3 표2 ↔ 식품등의 표시기준 [별표2] 알레르기 유발물질',
        fix: state.aiFixApplied ? '반영됨 · “우유” 추가' : '표시사항에 반영'
      },
      {
        sev: 'warn', cat: '영양성분',
        t: '나트륨 표시값 오차 범위 초과 (' + (gap > 0 ? '+' : '') + gap + '%)',
        d: '표시 <b>' + fmt(AI_DOC.sodium.label) + 'mg</b> ↔ 시험성적서 <b>' + fmt(AI_DOC.sodium.tested) + 'mg</b> — 허용오차 ±' + AI_DOC.sodium.limit + '%를 넘습니다.',
        e: '근거: 영양성분표 ↔ 시험성적서 2026-11-28 · 표시기준 허용오차 ±20%',
        fix: ''
      },
      {
        sev: 'ok', cat: '표시 순서',
        t: '원재료명 표시 순서 적합',
        d: '함량 내림차순(88 → 6 → 3 → 2 → 1%)이 표시기준과 일치합니다.',
        e: '근거: 배합표 p.3 표2 ↔ 원재료명 표시',
        fix: ''
      }
    ];
    var riskN = items.filter(function (x) { return x.sev === 'risk'; }).length;
    var warnN = items.filter(function (x) { return x.sev === 'warn'; }).length;
    var okN = items.filter(function (x) { return x.sev === 'ok'; }).length;
    if (state.aiFixApplied) riskN = 0;

    var badge = $('#aiBadge');
    if (badge) {
      badge.textContent = riskN ? '리스크 ' + riskN + (warnN ? ' · 주의 ' + warnN : '') : (warnN ? '주의 ' + warnN + '건' : '검수 통과');
      badge.className = 'badge ' + (riskN ? 'badge-risk' : warnN ? 'badge-warn' : 'badge-ok');
    }

    return '<div class="ai-sum">' +
      '<span>배합표 <span class="v">1</span>건 · 표시사항 <span class="v">3</span>항목 대조</span>' +
      '<span class="rose">리스크 <span class="v">' + riskN + '</span></span>' +
      '<span class="amber">주의 <span class="v">' + warnN + '</span></span>' +
      '<span class="teal">통과 <span class="v">' + okN + '</span></span>' +
      '</div>' +
      items.map(function (it, i) {
        return '<div class="ai-item ' + it.sev + '"><div class="ai-item-top"><p class="ai-item-t"><span class="cat">' + it.cat + '</span><br>' + it.t + '</p></div>' +
          '<p class="ai-item-d">' + it.d + '</p><p class="ai-item-e">' + it.e + '</p>' +
          (it.fix ? (state.aiFixApplied && i < 2
            ? '<span class="ai-done">' + ico('check') + it.fix + '</span>'
            : '<button class="ai-fix" type="button" data-ai-fix="1">' + ico('check') + it.fix + '</button>') : '') +
          '</div>';
      }).join('');
  }

  function renderAiIdle() {
    var el = $('#aiResults'); if (!el) return;
    el.innerHTML = '<div class="ai-idle"><b>아직 판독한 스펙서가 없습니다.</b><br>' +
      '왼쪽 <b>샘플 배합표로 판독</b>을 누르면 알레르기 누락·나트륨 오차를 실제로 찾아 보여 줍니다.<br>' +
      '<span style="font-size:10px">이카운트·사방넷에는 없는 검수 — 표시사항 리콜 리스크를 출고 전에 줄입니다.</span></div>';
    var badge = $('#aiBadge');
    if (badge) { badge.textContent = '대기'; badge.className = 'badge'; }
  }

  function runAiScan() {
    var el = $('#aiResults'); if (!el) return;
    var badge = $('#aiBadge'), drop = $('#aiDrop');
    if (badge) { badge.textContent = '판독 중…'; badge.className = 'badge badge-warn'; }
    if (drop) drop.classList.add('is-work');
    el.innerHTML = '<div class="ai-skel"><i></i><i></i><i></i></div>' +
      '<p class="form-hint" id="aiStep">배합표 표 구조 인식 · 원재료명 추출 중…</p>';
    var steps = ['알레르기 유발물질 대조 중…', '영양성분 표시값 오차 계산 중…'];
    var i = 0;
    var tick = function () {
      var st = $('#aiStep');
      if (i < steps.length) {
        if (st) st.textContent = steps[i];
        i++;
        setTimeout(tick, 380);
        return;
      }
      if (drop) drop.classList.remove('is-work');
      el.innerHTML = aiResultsHTML();
      toast('배합표 판독 완료 — 리스크 ' + (state.aiFixApplied ? 0 : 2) + '건 · 주의 1건');
    };
    setTimeout(tick, 420);
  }

  function applyAiFix() {
    if (state.aiFixApplied) return;
    var lb = LABELS[AI_CODE];
    lb.allergy = '닭고기, 대두, 우유 함유';
    lb.materials = '닭가슴살(국산) 88%, 정제수, 대두단백(대두), 유청분말(우유), 천일염';
    state.aiFixApplied = true;
    var idx = LM_PICK.indexOf(AI_CODE);
    if (idx >= 0) state.lmIdx = idx;
    var el = $('#aiResults');
    if (el) el.innerHTML = aiResultsHTML();
    renderLabelModule();
    renderDash();
    toast('한글표시사항에 “대두·우유” 알레르기 문구를 반영했습니다');
  }

  /* ---------- 19. LOT 추가 ---------- */
  function lotFormMessage(text, ok) {
    var el = $('#lotMsg'); if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.className = 'form-msg' + (ok ? ' ok' : '');
  }

  function handleLotSubmit(e) {
    e.preventDefault();
    var skuCode = $('#fSku').value;
    var lotNo = ($('#fLot').value || '').trim().toUpperCase();
    var made = $('#fMade').value;
    var shelf = Number($('#fShelfLife').value);
    var stock = Number($('#fStock').value);
    var inbound = $('#fInbound').value;

    if (!lotNo) return lotFormMessage('LOT 번호를 입력해 주세요.', false);
    if (!parseISO(made)) return lotFormMessage('제조일을 입력해 주세요.', false);
    if (!parseISO(inbound)) return lotFormMessage('입고 예정일을 입력해 주세요.', false);
    if (parseISO(inbound) < parseISO(made)) return lotFormMessage('입고 예정일이 제조일보다 빠릅니다.', false);
    if (!(shelf > 0) || shelf > 1095) return lotFormMessage('총 소비기한은 1~1095일 사이로 입력해 주세요.', false);
    if (!(stock >= 0)) return lotFormMessage('재고 박스를 0 이상으로 입력해 주세요.', false);
    if (allLots().some(function (l) { return l.lot === lotNo; })) return lotFormMessage('이미 등록된 LOT 번호입니다.', false);

    var lot = {
      id: 'u' + Date.now().toString(36),
      lot: lotNo, sku: skuCode, made: made, shelfLife: Math.round(shelf),
      stock: Math.round(stock), inbound: inbound, user: true
    };
    state.userLots.push(lot);
    saveLots();
    renderShelf();
    renderDash();

    var m = lotMetrics(lot);
    var verdict = m.worst === 'risk' ? '쿠팡·컬리 기준 회송 위험' : m.worst === 'warn' ? '출고 임박' : '출고 가능';
    lotFormMessage(lotNo + ' 등록 완료 — 잔여 ' + Math.round(m.rate) + '% · ' + verdict, m.worst === 'ok');
    toast(lotNo + ' 등록 · ' + verdict);

    var card = document.getElementById('lot-' + lot.id);
    if (card) {
      card.classList.add('is-new');
      setTimeout(function () { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
    }
    $('#fLot').value = '';
    $('#fStock').value = '24';
    saveLotDraft();
  }

  function saveLotDraft() { /* 폼 기본값은 세션 동안만 유지 */ }

  /* ---------- 20. 이벤트 ---------- */
  function bind() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      var go = t.closest ? t.closest('[data-go]') : null;
      if (go) { switchView(go.getAttribute('data-go')); return; }
      var sample = t.closest ? t.closest('[data-sample]') : null;
      if (sample) { loadSample(sample.getAttribute('data-sample')); return; }
      var dl = t.closest ? t.closest('[data-dl]') : null;
      if (dl) {
        var ch = dl.getAttribute('data-dl');
        download(SAMPLE_DEF[ch].file, sampleCSV(ch), 'text/csv;charset=utf-8');
        toast(SAMPLE_DEF[ch].label + ' 샘플 CSV를 내려받았습니다');
        return;
      }
      var del = t.closest ? t.closest('[data-del]') : null;
      if (del) {
        var id = del.getAttribute('data-del');
        state.userLots = state.userLots.filter(function (l) { return l.id !== id; });
        saveLots(); renderShelf(); renderDash();
        toast('LOT를 삭제했습니다');
        return;
      }
      var tt = t.closest ? t.closest('[data-ttang]') : null;
      if (tt) { openTtang(tt.getAttribute('data-ttang')); return; }
      var jump = t.closest ? t.closest('[data-jump]') : null;
      if (jump) {
        var target = document.getElementById(jump.getAttribute('data-jump'));
        if (target) {
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
          target.classList.remove('is-flash');
          setTimeout(function () { target.classList.add('is-flash'); }, 30);
        }
        return;
      }
      var fix = t.closest ? t.closest('[data-ai-fix]') : null;
      if (fix) { applyAiFix(); return; }
    });

    var pick = $('#pickFile'), fi = $('#fileInput');
    if (pick && fi) pick.addEventListener('click', function () { fi.click(); });
    if (fi) fi.addEventListener('change', function () {
      if (fi.files && fi.files[0]) handleFile(fi.files[0]);
      fi.value = '';
    });

    var drop = $('#drop');
    if (drop) {
      ['dragenter', 'dragover'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.add('is-over'); });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.remove('is-over'); });
      });
      drop.addEventListener('drop', function (e) {
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handleFile(f);
      });
      drop.addEventListener('click', function (e) {
        if (e.target.closest('button') || e.target.closest('input')) return;
        if (fi) fi.click();
      });
    }

    var pickCsv = $('#btnPickCsv');
    if (pickCsv) pickCsv.addEventListener('click', function () {
      if (!state.groups.length) { toast('먼저 발주서를 불러와 주세요'); return; }
      var name = '피킹리스트_' + state.channel + '_' + iso(TODAY) + '.csv';
      download(name, pickingCSV(), 'text/csv;charset=utf-8');
      toast('피킹 리스트 CSV를 내려받았습니다');
    });

    var erpGo = function () {
      if (!state.groups.length) { toast('먼저 발주서를 불러와 주세요'); return; }
      download(erpFileName(), erpCSV(), 'text/csv;charset=utf-8');
      toast('이카운트 판매일괄등록 ' + ERP_HEADER.length + '컬럼 · ' + (erpRows().length - 1) + '행을 내려받았습니다');
    };
    ['btnErpCsv', 'btnErpCsv2', 'btnErpExcel'].forEach(function (bid) {
      var b = document.getElementById(bid);
      if (b) b.addEventListener('click', erpGo);
    });

    var aiDemo = $('#aiDemo'), aiFile = $('#aiFile'), aiShot = $('#aiShot'), aiDrop = $('#aiDrop');
    if (aiDemo) aiDemo.addEventListener('click', runAiScan);
    if (aiFile) aiFile.addEventListener('click', runAiScan);
    if (aiShot) aiShot.addEventListener('click', runAiScan);
    if (aiDrop) {
      ['dragenter', 'dragover'].forEach(function (ev) {
        aiDrop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); aiDrop.classList.add('is-work'); });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        aiDrop.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); aiDrop.classList.remove('is-work'); });
      });
      aiDrop.addEventListener('drop', function (e) {
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (!f) return;
        toast(f.name + ' 판독을 시작합니다 (데모: 샘플 배합표)');
        runAiScan();
      });
    }

    var ttClose = $('#ttangClose'), ttOk = $('#ttangConfirm'), ttModal = $('#ttangModal');
    if (ttClose) ttClose.addEventListener('click', closeTtang);
    if (ttOk) ttOk.addEventListener('click', confirmTtang);
    if (ttModal) ttModal.addEventListener('click', function (e) { if (e.target === ttModal) closeTtang(); });

    var btnPrint = $('#btnPrint');
    if (btnPrint) btnPrint.addEventListener('click', openPrint);
    var modalClose = $('#modalClose');
    if (modalClose) modalClose.addEventListener('click', closePrint);
    var modalPrint = $('#modalPrint');
    if (modalPrint) modalPrint.addEventListener('click', function () { window.print(); });
    var modal = $('#printModal');
    if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) closePrint(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (modal && modal.classList.contains('open')) closePrint();
      if (ttModal && ttModal.classList.contains('open')) closeTtang();
    });

    var lp = $('#labelPick');
    if (lp) lp.addEventListener('change', function () {
      state.labelIdx = Number(lp.value) || 0;
      renderLabels();
    });

    var lmp = $('#lmPick');
    if (lmp) lmp.addEventListener('change', function () {
      state.lmIdx = Number(lmp.value) || 0;
      var prev = $('#lmPreview');
      if (prev) prev.innerHTML = foodLabelMarkup(LM_PICK[state.lmIdx] || LM_PICK[0]);
    });

    var grid = $('#skuGrid');
    if (grid) grid.addEventListener('input', function (e) {
      var inp = e.target.closest ? e.target.closest('input[data-f]') : null;
      if (!inp) return;
      var card = inp.closest('.skucard'); if (!card) return;
      var code = card.getAttribute('data-sku');
      var v = Number(inp.value);
      if (!isFinite(v) || v < 0) v = 0;
      state.margin[code][inp.getAttribute('data-f')] = v;
      updateSkuCard(code);
      renderMarginSummary();
      renderDash();
      saveMargin();
    });

    var form = $('#lotForm');
    if (form) form.addEventListener('submit', handleLotSubmit);
  }

  function handleFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('CSV는 2MB 이하 파일만 지원합니다'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var ok = loadCSV(String(reader.result), file.name);
      if (ok) toast(file.name + ' 변환 완료 — ' + state.groups.length + '개 센터');
    };
    reader.onerror = function () { toast('파일을 읽지 못했습니다'); };
    reader.readAsText(file, 'utf-8');
  }

  /* ---------- 21. 초기화 ---------- */
  function initDates() {
    var dateText = (TODAY.getMonth() + 1) + '월 ' + TODAY.getDate() + '일 (' + DOW[TODAY.getDay()] + ')';
    var d1 = $('#dashDate'); if (d1) d1.textContent = dateText;
    var d2 = $('#tbDate'); if (d2) d2.textContent = String(TODAY.getMonth() + 1).padStart(2, '0') + '.' + String(TODAY.getDate()).padStart(2, '0') + ' (' + DOW[TODAY.getDay()] + ')';
    var d3 = $('#critDate'); if (d3) d3.textContent = iso(TODAY) + ' (' + DOW[TODAY.getDay()] + ') 기준';
    var sync = $('#dashSync'); if (sync) sync.textContent = '07:20 동기화';
  }

  function initForm() {
    fillSkuSelect();
    var made = $('#fMade'), shelf = $('#fShelfLife'), stock = $('#fStock'), inbound = $('#fInbound'), lotNo = $('#fLot');
    if (made) made.value = iso(addDays(TODAY, -10));
    if (shelf) shelf.value = '180';
    if (stock) stock.value = '24';
    if (inbound) inbound.value = iso(addDays(TODAY, 2));
    if (lotNo) lotNo.value = 'LOT-' + (1202 + state.userLots.length);
  }

  function init() {
    loadSaved();
    initDates();
    initForm();
    loadSample('coupang');
    renderShelf();
    renderSkuGrid();
    renderMarginSummary();
    renderLabelModule();
    renderAiDoc();
    renderAiIdle();
    renderDash();
    bind();
    switchView('dash');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
