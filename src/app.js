/* ============================================================
   콜드링크 (ColdLink) — 초심플 식품 B2B 발주·출고 데모
   외부 라이브러리 0 · 단일 HTML
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 0. 유틸 ---------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var fmt = function (n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); };
  var won = function (n) { n = Math.round(Number(n) || 0); return (n < 0 ? '-₩' : '₩') + fmt(Math.abs(n)); };
  var fx1 = function (n) { return (Math.round((Number(n) || 0) * 10) / 10).toFixed(1); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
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
    { k: 'price', label: '납품 단가', step: 10 },
    { k: 'cost', label: '원가', step: 10 },
    { k: 'logi', label: '물류·입고비', step: 10 },
    { k: 'growth', label: '성장장려금', step: 0.5 },
    { k: 'coupon', label: '쿠폰 분담', step: 0.5 },
    { k: 'scrap', label: '폐기·반품충당', step: 0.5 }
  ];
  var CENTER_TIME = { '김포': '09:00', '용인': '11:30', '평택': '14:00', '대구': '16:00', '부산': '08:30', '곤지암': '07:30' };

  function skuByCode(code) {
    for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].code === code) return CATALOG[i];
    return null;
  }

  /* ---------- 3. 상태 ---------- */
  var state = {
    view: 'orders',
    channel: 'coupang',
    order: null,
    groups: [],
    margin: {},
    userLots: [],
    substituted: {},
    lmIdx: 0
  };
  CATALOG.forEach(function (s) {
    var d = MARGIN_DEFAULT[s.code];
    state.margin[s.code] = { price: d.price, cost: d.cost, logi: d.logi, growth: d.growth, coupon: d.coupon, scrap: d.scrap };
  });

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

  /* ---------- 4. 샘플 발주서 ---------- */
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

  /* ---------- 5. CSV 파싱 ---------- */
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
    var map = {}, used = {};
    headers.forEach(function (h, idx) {
      var nh = normHeader(h), field = null;
      for (var k = 0; k < FIELD_KEYS.length; k++) {
        var key = FIELD_KEYS[k];
        if (used[key]) continue;
        if (FIELDS[key].alias.some(function (a) { return normHeader(a) === nh; })) { field = key; break; }
      }
      if (!field) {
        for (var j = 0; j < FIELD_KEYS.length; j++) {
          var k2 = FIELD_KEYS[j];
          if (used[k2]) continue;
          if (FIELDS[k2].alias.some(function (a) { return nh.indexOf(normHeader(a)) >= 0 || normHeader(a).indexOf(nh) >= 0; })) { field = k2; break; }
        }
      }
      if (field) { map[field] = idx; used[field] = true; }
    });
    return map;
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

  function normCenter(raw) {
    var s = String(raw || '');
    var keys = Object.keys(CENTER_TIME);
    for (var i = 0; i < keys.length; i++) if (s.indexOf(keys[i]) >= 0) return keys[i];
    var m = /([가-힣A-Za-z]{2,6})\s*(센터|FC|물류|DC)/i.exec(s);
    if (m) return m[1].toUpperCase();
    if (s) return s.replace(/(센터|FC|물류|DC)/gi, '').trim() || '기타';
    return '기타';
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
    var map = mapHeaders(rows[0]);
    if (map.qty == null) { toast('수량 열을 찾지 못했습니다 — 헤더에 "수량"이 있는지 확인해 주세요'); return false; }

    var lines = [];
    for (var r = 1; r < rows.length; r++) {
      var get = function (f) { var idx = map[f]; return idx == null ? '' : String(rows[r][idx] == null ? '' : rows[r][idx]).trim(); };
      var qty = Number(get('qty').replace(/[^0-9.\-]/g, ''));
      if (!isFinite(qty) || qty <= 0) continue;
      var name = get('name'), code = get('code');
      var sku = matchSku(code, name);
      lines.push({
        orderNo: get('orderNo') || '—',
        center: normCenter(get('center')),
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
    state.order = { channel: channel, fileName: fileName || (SAMPLE_DEF[channel].label + ' 샘플'), lines: lines };
    renderOrders();
    return true;
  }

  function loadSample(channel) {
    var def = SAMPLE_DEF[channel];
    if (!def) return;
    loadCSV(sampleCSV(channel), def.file, channel);
    $$('[data-sample]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-sample') === channel); });
    renderOrders();
  }

  /* ---------- 6. 발주 그룹화 ---------- */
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
        } else { l.boxes = 0; l.loose = 0; l.pallets = 0; }
        g.totalQty += l.qty; g.totalAmount += l.amount; g.totalBoxes += l.boxes; g.pallets += l.pallets;
      });
      var ds = Object.keys(g.dates).filter(Boolean).sort();
      g.date = ds.length ? ds[0] : iso(addDays(TODAY, 2));
      g.time = CENTER_TIME[g.center] || '—';
    });
    var arr = order.map(function (c) { return map[c]; });
    var known = Object.keys(CENTER_TIME);
    arr.sort(function (a, b) {
      var ia = known.indexOf(a.center), ib = known.indexOf(b.center);
      if (ia < 0) ia = 99; if (ib < 0) ib = 99;
      if (ia !== ib) return ia - ib;
      return a.center > b.center ? 1 : -1;
    });
    return arr;
  }

  /* ---------- 7. 소비기한 ---------- */
  var SEED_LOTS = [
    { id: 's1', lot: 'LOT-1201', sku: 'SKU-SB-800', made: -95, shelfLife: 180, stock: 60, inbound: 3 },
    { id: 's2', lot: 'LOT-1198', sku: 'SKU-GY-200', made: -8, shelfLife: 21, stock: 38, inbound: 0 },
    { id: 's3', lot: 'LOT-1188', sku: 'SKU-CB-100', made: -9, shelfLife: 14, stock: 32, inbound: 1 },
    { id: 's4', lot: 'LOT-1177', sku: 'SKU-CK-40', made: -30, shelfLife: 180, stock: 75, inbound: 5 },
    { id: 's5', lot: 'LOT-1164', sku: 'SKU-MD-600', made: -130, shelfLife: 270, stock: 40, inbound: 4 },
    { id: 's6', lot: 'LOT-1208', sku: 'SKU-SB-800', made: -31, shelfLife: 180, stock: 48, inbound: 1 },
    { id: 's7', lot: 'LOT-1207', sku: 'SKU-CB-100', made: -1, shelfLife: 14, stock: 36, inbound: 2 },
    { id: 's8', lot: 'LOT-1210', sku: 'SKU-MD-600', made: -65, shelfLife: 270, stock: 30, inbound: 2 }
  ];
  var SEEDS = SEED_LOTS.map(function (l) {
    return {
      id: l.id, lot: l.lot, sku: l.sku,
      made: iso(addDays(TODAY, l.made)), shelfLife: l.shelfLife, stock: l.stock,
      inbound: iso(addDays(TODAY, l.inbound))
    };
  });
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
    var used = diffDays(made, inbound);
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

  function riskCount() {
    return allLots().filter(function (l) { var m = lotMetrics(l); return m && m.worst === 'risk'; }).length;
  }

  /* ---------- 8. 마진 ---------- */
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

  /* ---------- 9. 토스트 · 탭 · 다운로드 ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  var VIEWS = ['orders', 'shelf', 'margin'];
  function switchView(name) {
    if (VIEWS.indexOf(name) < 0) return;
    state.view = name;
    $$('.view').forEach(function (v) { v.classList.toggle('is-active', v.id === 'view-' + name); });
    $$('.tab').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-go') === name); });
    window.scrollTo(0, 0);
  }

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

  /* ---------- 10. 발주·출고 화면 ---------- */
  function statusText(worst) {
    return worst === 'risk' ? '회송 위험' : worst === 'warn' ? '출고 임박' : '출고 가능';
  }
  function statusClass(worst) {
    return worst === 'risk' ? 'risk' : worst === 'warn' ? 'warn' : 'ok';
  }
  function chanStatus(c) {
    if (c.status === 'risk') return '<span class="risk">불가</span>';
    if (c.status === 'warn') return '<span class="warn">임박 ' + dday(c.deadline) + '</span>';
    return '<span class="ok">가능</span>';
  }

  function renderOrders() {
    state.groups = state.order ? groupOrders(state.order.lines) : [];
    var lines = 0, boxes = 0, amount = 0;
    state.groups.forEach(function (g) { lines += g.lines.length; boxes += g.totalBoxes; amount += g.totalAmount; });
    var rc = riskCount();

    var stats = $('#orderStats');
    if (stats) {
      stats.innerHTML =
        '<span>발주 <b>' + lines + '건</b></span>' +
        '<span>납품 예정액 <b>' + won(amount) + '</b></span>' +
        '<span>회송 위험 <b' + (rc ? ' class="risk"' : '') + '>' + rc + ' LOT</b></span>';
    }

    var body = $('#orderBody');
    if (!body) return;
    if (!state.groups.length) {
      body.innerHTML = '<tr><td colspan="6" class="muted">발주서를 불러와 주세요.</td></tr>';
      return;
    }
    var html = '';
    state.groups.forEach(function (g) {
      g.lines.forEach(function (l) {
        var lot = l.sku ? pickShipLot(l.sku.code) : null;
        var m = lot ? lotMetrics(lot) : null;
        var d = parseISO(g.date) || TODAY;
        html += '<tr>' +
          '<td>' + esc(g.center) + '센터<span class="sub">' + mdw(d) + ' 입고</span></td>' +
          '<td>' + esc(l.name) + '<span class="sub">' + esc(l.temp) + '</span></td>' +
          '<td>' + (lot ? esc(lot.lot) : '—') + '</td>' +
          '<td class="r">' + fmt(l.qty) + '개<span class="sub">' + (l.sku ? l.boxes + '박스' : '—') + '</span></td>' +
          '<td class="r">' + (l.sku ? won(l.amount) : '—') + '</td>' +
          '<td>' + (m
            ? '<span class="' + statusClass(m.worst) + '">' + statusText(m.worst) + '</span><span class="sub">잔여 ' + Math.round(m.rate) + '%</span>'
            : '—') + '</td>' +
          '</tr>';
      });
    });
    body.innerHTML = html;
  }

  /* ---------- 11. 소비기한 화면 ---------- */
  function renderShelf() {
    var lots = allLots().map(function (l) { var m = lotMetrics(l); return m ? { lot: l, m: m } : null; }).filter(Boolean);
    var counts = { ok: 0, warn: 0, risk: 0 };
    lots.forEach(function (x) { counts[x.m.worst]++; });
    var st = $('#shelfStats');
    if (st) {
      st.innerHTML =
        '<span>출고 가능 <b>' + counts.ok + ' LOT</b></span>' +
        '<span>출고 임박 <b>' + counts.warn + ' LOT</b></span>' +
        '<span>회송 위험 <b' + (counts.risk ? ' class="risk"' : '') + '>' + counts.risk + ' LOT</b></span>';
    }
    var body = $('#lotBody');
    if (!body) return;
    var pri = { risk: 0, warn: 1, ok: 2 };
    lots.sort(function (a, b) {
      if (pri[a.m.worst] !== pri[b.m.worst]) return pri[a.m.worst] - pri[b.m.worst];
      return a.m.expiry - b.m.expiry;
    });
    body.innerHTML = lots.map(function (x) {
      var lot = x.lot, m = x.m, sku = m.sku;
      var subTo = state.substituted[lot.id];
      var statusCell = subTo
        ? '<span class="ok">대체 출고</span><span class="sub">' + esc(subTo) + '</span>'
        : '<span class="' + statusClass(m.worst) + '">' + statusText(m.worst) + '</span>';

      var altCell = '—';
      if (m.worst === 'risk') {
        var alt = substituteLot(lot);
        if (alt) {
          altCell = '<span class="alt-cell">' + esc(alt.lot.lot) + '<span class="sub">잔여 ' + Math.round(alt.m.rate) + '% · ' + alt.lot.stock + '박스</span>' +
            '<button class="btn-link" type="button" data-sub="' + esc(lot.id) + '">' + (subTo ? '취소' : '대체 출고') + '</button></span>';
        } else {
          altCell = '<span class="muted">없음</span>';
        }
      }

      return '<tr id="lot-' + esc(lot.id) + '">' +
        '<td>' + esc(lot.lot) + (lot.user
          ? '<span class="sub">직접 등록 <button class="btn-link" type="button" data-del="' + esc(lot.id) + '">삭제</button></span>'
          : '') + '</td>' +
        '<td>' + esc(sku.name) + '<span class="sub">' + esc(sku.temp) + ' · 재고 ' + lot.stock + '박스</span></td>' +
        '<td>' + iso(m.inbound) + '</td>' +
        '<td>' + iso(m.expiry) + '</td>' +
        '<td class="r">' + Math.round(m.rate) + '%<span class="sub">' + m.left + ' / ' + m.total + '일</span></td>' +
        '<td title="쿠팡 입고 기준 50%">' + chanStatus(m.chans[0]) + '</td>' +
        '<td title="컬리 입고 기준 ' + m.chans[1].th + '%">' + chanStatus(m.chans[1]) + '<span class="sub">기준 ' + m.chans[1].th + '%</span></td>' +
        '<td>' + statusCell + '</td>' +
        '<td>' + altCell + '</td>' +
        '</tr>';
    }).join('');
  }

  function toggleSubstitute(id) {
    var lot = allLots().filter(function (l) { return l.id === id; })[0];
    if (!lot) return;
    if (state.substituted[id]) {
      delete state.substituted[id];
      toast(lot.lot + ' 대체 출고를 취소했습니다');
    } else {
      var alt = substituteLot(lot);
      if (!alt) return;
      state.substituted[id] = alt.lot.lot;
      toast(lot.lot + ' → ' + alt.lot.lot + ' 대체 출고로 표시했습니다');
    }
    renderShelf();
    renderOrders();
  }

  /* ---------- 12. 마진·표시사항 화면 ---------- */
  function renderMargin() {
    var body = $('#marginBody');
    if (!body) return;
    body.innerHTML = CATALOG.map(function (s) {
      var m = state.margin[s.code];
      var inputs = MARGIN_FIELDS.map(function (f) {
        return '<td class="r"><input type="number" data-sku="' + s.code + '" data-f="' + f.k + '" value="' + m[f.k] + '" step="' + f.step + '" min="0" inputmode="decimal" aria-label="' + esc(s.name) + ' ' + f.label + '"></td>';
      }).join('');
      return '<tr id="mrow-' + s.code + '">' +
        '<td class="nm">' + esc(s.name) + '<span class="sub">' + s.code + '</span></td>' +
        inputs +
        '<td class="r val" data-cm></td>' +
        '<td class="r rate" data-rate></td>' +
        '</tr>';
    }).join('');
    CATALOG.forEach(function (s) { updateMarginRow(s.code); });
    renderMarginSummary();
  }

  function updateMarginRow(code) {
    var r = skuMargin(code);
    var row = document.getElementById('mrow-' + code);
    if (!row) return;
    var cm = row.querySelector('[data-cm]');
    var rate = row.querySelector('[data-rate]');
    if (cm) cm.textContent = won(r.cm);
    if (rate) {
      rate.textContent = fx1(r.rate) + '%';
      rate.className = 'r rate' + (r.rate < 0 ? ' risk' : r.rate < 10 ? ' warn' : '');
    }
  }

  function renderMarginSummary() {
    var el = $('#marginSummary');
    if (!el) return;
    var st = marginStats();
    var bad = st.low + st.neg;
    el.innerHTML = '가중 평균 순마진율 <b>' + fx1(st.avg) + '%</b> · 월 공헌이익 <b>' + won(st.cm) + '</b> · 저마진·적자 <b' + (bad ? ' class="risk"' : '') + '>' + bad + '개</b>';
  }

  var LABELS = {
    'SKU-GY-200': { status: 'done', type: '유가공품', amount: '200g', materials: '원유(국산) 85%, 설탕, 유산균', allergy: '우유 함유', keep: '냉장 0~10℃', expiry: '제조일로부터 21일' },
    'SKU-SB-800': { status: 'done', type: '식육추출가공품', amount: '800g', materials: '한우 사골(국산) 62%, 정제수, 무, 대파', allergy: '쇠고기 함유', keep: '냉동 -18℃ 이하', expiry: '제조일로부터 180일' },
    'SKU-CB-100': { status: 'check', type: '즉석조리식품', amount: '100g', materials: '닭가슴살(국산) 92%, 정제수, 천일염', allergy: '닭고기 함유', keep: '냉장 0~10℃', expiry: '제조일로부터 14일' },
    'SKU-CK-40': { status: 'check', type: '과자류', amount: '40g', materials: '아몬드, 단백질분말(대두), 버터, 설탕', allergy: '우유, 대두, 호두 함유', keep: '실온 1~35℃', expiry: '제조일로부터 180일' },
    'SKU-MD-600': { status: 'check', type: '만두류', amount: '600g', materials: '밀가루(미국산), 돼지고기(국산), 부추, 양파', allergy: '밀, 돼지고기 함유', keep: '냉동 -18℃ 이하', expiry: '제조일로부터 270일' }
  };
  var LM_ORDER = ['SKU-GY-200', 'SKU-SB-800', 'SKU-CB-100', 'SKU-CK-40', 'SKU-MD-600'];

  function initLabelModule() {
    var pick = $('#lmPick');
    if (!pick) return;
    pick.innerHTML = LM_ORDER.map(function (code) {
      return '<option value="' + code + '">' + esc(skuByCode(code).name) + '</option>';
    }).join('');
    pick.value = LM_ORDER[state.lmIdx] || LM_ORDER[0];
    renderLabelPreview();
  }

  function renderLabelPreview() {
    var code = LM_ORDER[state.lmIdx] || LM_ORDER[0];
    var s = skuByCode(code), l = LABELS[code];
    var prev = $('#lmPreview');
    if (prev) {
      prev.innerHTML = '<h3>한글표시사항</h3>' +
        '<div class="lrow"><span class="k">제품명</span><span class="v">' + esc(s.name) + '</span></div>' +
        '<div class="lrow"><span class="k">식품유형</span><span class="v">' + esc(l.type) + '</span></div>' +
        '<div class="lrow"><span class="k">내용량</span><span class="v">' + esc(l.amount) + '</span></div>' +
        '<div class="lrow"><span class="k">원재료명</span><span class="v">' + esc(l.materials) + '</span></div>' +
        '<div class="lallergy">알레르기 유발물질: ' + esc(l.allergy) + '</div>' +
        '<div class="lrow"><span class="k">보관방법</span><span class="v">' + esc(l.keep) + '</span></div>' +
        '<div class="lrow"><span class="k">소비기한</span><span class="v">' + esc(l.expiry) + '</span></div>' +
        '<div class="lfoot">영업소: 한우물푸드 · 경기도 평택시<br>부정·불량식품 신고: 국번없이 1399</div>';
    }
    var checks = $('#lmChecks');
    if (checks) {
      var done = l.status === 'done';
      var rows = [
        { k: '알레르기 유발물질', v: done ? l.allergy + ' — 원재료와 일치' : l.allergy + ' — 원재료명 대조 필요', cls: done ? 'ok' : 'warn' },
        { k: '원재료명 표시 순서', v: '함량 내림차순 적합', cls: 'ok' },
        { k: '보관방법·소비기한', v: l.keep + ' · ' + l.expiry, cls: 'ok' },
        { k: '영양성분·나트륨', v: done ? '표시값 기준 충족' : '시험성적서 대조 필요', cls: done ? 'ok' : 'warn' }
      ];
      checks.innerHTML = rows.map(function (r) {
        return '<li><span class="ck-l">' + r.k + '</span><span class="ck-v ' + r.cls + '">' + esc(r.v) + '</span></li>';
      }).join('');
    }
  }

  /* ---------- 13. CSV 내보내기 ---------- */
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

  /* ---------- 14. 피킹 리스트 모달 ---------- */
  function pickingHTML() {
    if (!state.groups.length) return '<p class="note">발주서를 불러오면 센터별 피킹 리스트가 표시됩니다.</p>';
    var chName = SAMPLE_DEF[state.channel].label;
    return state.groups.map(function (g) {
      var rows = g.lines.map(function (l) {
        return '<tr>' +
          '<td>' + esc(l.name) + '<span class="sub">' + esc(l.code) + ' · ' + esc(l.temp) + '</span></td>' +
          '<td class="r">' + fmt(l.qty) + '</td>' +
          '<td class="r">' + (l.sku ? l.boxes + '박스' + (l.loose ? ' +' + l.loose : '') : '—') + '</td>' +
          '<td class="r">' + (l.sku ? l.pallets : '—') + '</td>' +
          '<td class="r">' + (l.sku ? won(l.amount) : '—') + '</td>' +
          '</tr>';
      }).join('');
      var d = parseISO(g.date) || TODAY;
      return '<div class="pick-center">' +
        '<h3>' + esc(g.center) + '센터</h3>' +
        '<p class="pick-meta">' + mdw(d) + ' 입고 · ' + g.time + ' 상차 · ' + esc(chName) + '</p>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>품목</th><th class="r">수량(개)</th><th class="r">박스</th><th class="r">파렛트</th><th class="r">납품액</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="pick-total"><span>낱개 <b>' + fmt(g.totalQty) + '</b></span><span>박스 <b>' + g.totalBoxes + '</b></span><span>파렛트 <b>' + g.pallets + '</b></span><span>납품액 <b>' + won(g.totalAmount) + '</b></span></div>' +
        '</div>';
    }).join('');
  }

  function openModal(id) {
    var m = document.getElementById(id);
    if (!m) return;
    m.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(id) {
    var m = document.getElementById(id);
    if (!m) return;
    m.classList.remove('open');
    if (!document.querySelector('.modal.open')) document.body.style.overflow = '';
  }
  function openPickModal() {
    var b = $('#pickBody');
    if (b) b.innerHTML = pickingHTML();
    openModal('pickModal');
  }

  /* ---------- 15. LOT 추가 ---------- */
  function lotFormMessage(text, ok) {
    var el = $('#lotMsg'); if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.className = 'form-msg' + (ok ? ' ok' : '');
  }

  function fillSkuSelect() {
    var sel = $('#fSku'); if (!sel) return;
    sel.innerHTML = CATALOG.map(function (s) {
      return '<option value="' + s.code + '">' + esc(s.name) + ' · ' + s.temp + '</option>';
    }).join('');
  }

  function resetLotForm() {
    var lotNo = $('#fLot'), made = $('#fMade'), shelf = $('#fShelfLife'), stock = $('#fStock'), inbound = $('#fInbound'), msg = $('#lotMsg');
    if (lotNo) lotNo.value = 'LOT-' + (1202 + state.userLots.length);
    if (made) made.value = iso(addDays(TODAY, -10));
    if (shelf) shelf.value = '180';
    if (stock) stock.value = '24';
    if (inbound) inbound.value = iso(addDays(TODAY, 2));
    if (msg) { msg.hidden = true; msg.textContent = ''; msg.className = 'form-msg'; }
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
    closeModal('lotModal');
    renderShelf();
    renderOrders();

    var m = lotMetrics(lot);
    toast(lotNo + ' 등록 — 잔여 ' + Math.round(m.rate) + '% · ' + statusText(m.worst));
  }

  /* ---------- 16. 이벤트 ---------- */
  function bind() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t.closest) return;
      var go = t.closest('[data-go]');
      if (go) { switchView(go.getAttribute('data-go')); return; }
      var sample = t.closest('[data-sample]');
      if (sample) { loadSample(sample.getAttribute('data-sample')); return; }
      var close = t.closest('[data-close]');
      if (close) { closeModal(close.getAttribute('data-close')); return; }
      var sub = t.closest('[data-sub]');
      if (sub) { toggleSubstitute(sub.getAttribute('data-sub')); return; }
      var del = t.closest('[data-del]');
      if (del) {
        var id = del.getAttribute('data-del');
        state.userLots = state.userLots.filter(function (l) { return l.id !== id; });
        delete state.substituted[id];
        saveLots(); renderShelf(); renderOrders();
        toast('LOT를 삭제했습니다');
        return;
      }
    });

    var btnLoad = $('#btnLoad'), fi = $('#fileInput');
    if (btnLoad && fi) btnLoad.addEventListener('click', function () { fi.click(); });
    if (fi) fi.addEventListener('change', function () {
      if (fi.files && fi.files[0]) handleFile(fi.files[0]);
      fi.value = '';
    });

    var btnErp = $('#btnErp');
    if (btnErp) btnErp.addEventListener('click', function () {
      if (!state.groups.length) { toast('먼저 발주서를 불러와 주세요'); return; }
      download(erpFileName(), erpCSV(), 'text/csv;charset=utf-8');
      toast('이카운트 판매일괄등록 ' + ERP_HEADER.length + '컬럼 · ' + (erpRows().length - 1) + '행을 내려받았습니다');
    });

    var btnPick = $('#btnPick');
    if (btnPick) btnPick.addEventListener('click', openPickModal);
    var btnPickCsv = $('#btnPickCsv');
    if (btnPickCsv) btnPickCsv.addEventListener('click', function () {
      if (!state.groups.length) { toast('먼저 발주서를 불러와 주세요'); return; }
      download('피킹리스트_' + state.channel + '_' + iso(TODAY) + '.csv', pickingCSV(), 'text/csv;charset=utf-8');
      toast('피킹 리스트 CSV를 내려받았습니다');
    });
    var btnPickPrint = $('#btnPickPrint');
    if (btnPickPrint) btnPickPrint.addEventListener('click', function () { window.print(); });

    var btnAddLot = $('#btnAddLot');
    if (btnAddLot) btnAddLot.addEventListener('click', function () { resetLotForm(); openModal('lotModal'); });

    var form = $('#lotForm');
    if (form) form.addEventListener('submit', handleLotSubmit);

    $$('.modal').forEach(function (m) {
      m.addEventListener('click', function (e) { if (e.target === m) closeModal(m.id); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      $$('.modal.open').forEach(function (m) { closeModal(m.id); });
    });

    var marginBody = $('#marginBody');
    if (marginBody) marginBody.addEventListener('input', function (e) {
      var inp = e.target.closest ? e.target.closest('input[data-f]') : null;
      if (!inp) return;
      var code = inp.getAttribute('data-sku');
      var v = Number(inp.value);
      if (!isFinite(v) || v < 0) v = 0;
      state.margin[code][inp.getAttribute('data-f')] = v;
      updateMarginRow(code);
      renderMarginSummary();
      saveMargin();
    });

    var lmPick = $('#lmPick');
    if (lmPick) lmPick.addEventListener('change', function () {
      var idx = LM_ORDER.indexOf(lmPick.value);
      state.lmIdx = idx >= 0 ? idx : 0;
      renderLabelPreview();
    });
  }

  function handleFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('CSV는 2MB 이하 파일만 지원합니다'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var ok = loadCSV(String(reader.result), file.name);
      if (ok) { switchView('orders'); toast(file.name + ' 불러오기 완료 — ' + state.groups.length + '개 센터'); }
    };
    reader.onerror = function () { toast('파일을 읽지 못했습니다'); };
    reader.readAsText(file, 'utf-8');
  }

  /* ---------- 17. 초기화 ---------- */
  function init() {
    loadSaved();
    fillSkuSelect();
    resetLotForm();
    loadSample('coupang');
    renderShelf();
    renderMargin();
    initLabelModule();
    bind();
    switchView('orders');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
