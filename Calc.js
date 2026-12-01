/* 계산: 단가 환산 · 1잔 원가 · 원가율 · 총점. 결과는 시트에 저장하지 않고 읽을 때마다 계산한다. */

/* 원재료 1단위(g · ml · ea) 단가. 단가를 못 구하면 null.
   부가세 열이 '포함'일 때만 포함가로 본다('-' · 빈칸은 미포함, 2026-12-01 사용자 결정). */
function unitCost_(m, st) {
  var price = Number(m.출고가), qty = Number(m.기준수량);
  if (m.출고가 === '' || m.출고가 === null || !(qty > 0) || isNaN(price)) return null;
  var p = price / qty, inc = String(m.부가세).trim() === '포함';
  if (st.원가_VAT기준 === '제외' && inc) p /= 1.1;
  if (st.원가_VAT기준 === '포함' && !inc) p *= 1.1;
  return p;
}

/* 한 음료 · 한 버전의 레시피 줄 → {cost, lines, missing}. missing이 있으면 원가는 그 줄을 뺀 값 */
function cupCost_(rows, matByCode, st) {
  var cost = 0, lines = [], missing = [];
  rows.forEach(function (r) {
    if (r.구분 === '포장' && st.포장재_원가포함 !== true) return;
    var m = matByCode[r.재료코드], u = m ? unitCost_(m, st) : null, q = Number(r.사용량);
    var why = !r.재료코드 ? '재료 미연결' : !m ? '없는 재료코드' : u === null ? '단가 없음' : r.사용량 === '' || isNaN(q) ? '사용량 없음' : '';
    var c = why ? null : u * q;
    if (why) missing.push((m ? m.품명 : r.재료코드 || '재료 미정') + ': ' + why);
    else cost += c;
    lines.push({ code: r.재료코드, name: m ? m.품명 : '', qty: r.사용량, unit: m ? m.단위 : '', unitCost: u, cost: c, why: why });
  });
  return { cost: cost, lines: lines, missing: missing };
}

/* 공급가 = 판매가(VAT 포함이면 ÷1.1). 원가율 = 1잔 원가 ÷ 공급가 */
function costRate_(cost, salePrice, st) {
  var supply = Number(salePrice) / (st.판매가_VAT포함 === false ? 1 : 1.1);
  return supply > 0 ? cost / supply : null;
}

/* 총점(100점) = 점수 합 ÷ (항목 수 × 5) × 100. 빈 항목이 있으면 null */
function totalScore_(ev, items) {
  var sum = 0;
  for (var i = 0; i < items.length; i++) {
    var v = Number(ev[items[i]]);
    if (ev[items[i]] === '' || ev[items[i]] === undefined || isNaN(v)) return null;
    sum += v;
  }
  return items.length ? sum / (items.length * 5) * 100 : null;
}

/* 편집기에서 실행: 원가 엑셀 대조 기준 3개 + 음료별 최신 버전 1잔 원가 · 원가율 · 평균 총점 */
function calcCheck() {
  var ss = SpreadsheetApp.getActive(), st = readSettings_();
  var mats = rowsOf_(ss.getSheetByName('원재료'), headOf_(ss.getSheetByName('원재료')));
  var byCode = {}, byName = {};
  mats.forEach(function (m) { byCode[m.코드] = m; byName[m.품명] = m; });
  var out = [APP.NAME + ' ' + APP.VERSION + ' 계산 점검 (원가 VAT ' + st.원가_VAT기준 + ')'];

  [['셀플러스_패션후르츠 익스 1.6kg', 30, 337.5], ['아일레스티_디럭스 얼그레이 25개입', 1, 540], ['일화_초정탄산수 190ml', 1, 290]]
    .forEach(function (t) {
      var m = byName[t[0]], v = m ? unitCost_(m, st) * t[1] : null;
      out.push((v !== null && Math.abs(v - t[2]) < 0.01 ? 'OK ' : '다름 ') + t[0] + ' ' + t[1] + ' = ' + (v === null ? '계산 불가' : round_(v, 1)) + '원 (기준 ' + t[2] + ')');
    });

  var rec = rowsOf_(ss.getSheetByName('레시피'), headOf_(ss.getSheetByName('레시피')));
  var evs = rowsOf_(ss.getSheetByName('관능평가'), headOf_(ss.getSheetByName('관능평가')));
  var target = Number(st.목표원가율);
  rowsOf_(ss.getSheetByName('음료'), headOf_(ss.getSheetByName('음료'))).forEach(function (d) {
    var mine = rec.filter(function (r) { return r.음료ID === d.음료ID; });
    if (!mine.length) { out.push(d.음료ID + ' ' + d.음료명 + ': 레시피 없음'); return; }
    var ver = latestVer_(mine.map(function (r) { return r.버전; }));
    var c = cupCost_(mine.filter(function (r) { return r.버전 === ver; }), byCode, st);
    var rate = costRate_(c.cost, d.판매가, st);
    var sc = evs.filter(function (e) { return e.음료ID === d.음료ID && e.버전 === ver; })
      .map(function (e) { return totalScore_(e, st.평가항목); }).filter(function (s) { return s !== null; });
    out.push(d.음료ID + ' ' + ver + ' ' + d.음료명 + ': ' + Math.round(c.cost) + '원 · 원가율 ' +
      (rate === null ? '-' : round_(rate * 100, 1) + '%' + (target && rate > target ? ' (목표 초과)' : '')) +
      (sc.length ? ' · 총점 ' + round_(avg_(sc), 1) : '') + (c.missing.length ? ' · 빠짐: ' + c.missing.join(', ') : ''));
  });
  Logger.log(out.join('\n'));
  return out.join('\n');
}

function latestVer_(vers) {
  return vers.reduce(function (a, b) { return Number(String(b).replace(/\D/g, '')) > Number(String(a).replace(/\D/g, '')) ? b : a; });
}
function avg_(a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }
function round_(v, n) { var k = Math.pow(10, n); return Math.round(v * k) / k; }
