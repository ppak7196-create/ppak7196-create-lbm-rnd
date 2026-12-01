/* 웹 화면 · 화면에서 부르는 api* 함수. 저장 함수는 모두 잠금 안에서 쓰고, 끝나면 전체 데이터를 다시 돌려준다. */

function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('음료 R&D')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include_(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* 화면에 필요한 전체 데이터. 원재료마다 단위당 단가(uc)를 계산해 붙인다(저장 안 함). */
function apiLoad() {
  var st = readSettings_();
  var mats = table_('원재료');
  mats.forEach(function (m) { m.uc = unitCost_(m, st); });
  return { version: APP.VERSION, st: st, mats: mats, drinks: table_('음료'), recipes: table_('레시피'), evals: table_('관능평가') };
}

function apiSaveMat(m) {
  return withLock_(function () {
    var sh = sheet_('원재료'), head = headOf_(sh);
    if (!String(m.품명 || '').trim()) throw new Error('품명을 넣어 주세요');
    if (!m.코드) m.코드 = nextId_(sh, head, '코드', 'M', 3);
    upsert_(sh, head, '코드', m);
  });
}

function apiSaveDrink(d) {
  return withLock_(function () {
    var sh = sheet_('음료'), head = headOf_(sh);
    if (!String(d.음료명 || '').trim()) throw new Error('음료명을 넣어 주세요');
    if (d.판매가 !== '' && d.판매가 !== undefined && isNaN(Number(d.판매가))) throw new Error('판매가는 숫자로 넣어 주세요');
    if (!d.음료ID) { d.음료ID = nextId_(sh, head, '음료ID', 'D', 2); d.등록일 = new Date(); }
    upsert_(sh, head, '음료ID', d);
  });
}

/* 한 음료 · 한 버전의 레시피 줄을 통째로 바꾼다. memo = 버전 변경메모(그 버전 모든 줄에 같은 값) */
function apiSaveRecipe(drinkId, ver, rows, memo) {
  return withLock_(function () {
    if (!/^v\d+$/.test(ver)) throw new Error('버전 형식이 맞지 않습니다: ' + ver);
    if (!table_('음료').some(function (d) { return d.음료ID === drinkId; })) throw new Error('없는 음료: ' + drinkId);
    var codes = {};
    table_('원재료').forEach(function (m) { codes[m.코드] = true; });
    rows.forEach(function (r, i) {
      if (r.재료코드 && !codes[r.재료코드]) throw new Error((i + 1) + '번째 줄: 없는 재료코드 ' + r.재료코드);
      if (r.사용량 !== '' && isNaN(Number(r.사용량))) throw new Error((i + 1) + '번째 줄: 사용량은 숫자로 넣어 주세요');
    });
    var sh = sheet_('레시피'), head = headOf_(sh), all = rowsOf_(sh, head);
    var old = all.filter(function (r) { return r.음료ID === drinkId && r.버전 === ver; });
    var day = old.length && old[0].등록일 ? old[0].등록일 : new Date();
    var keep = all.filter(function (r) { return !(r.음료ID === drinkId && r.버전 === ver) && r.음료ID !== ''; });
    var add = rows.map(function (r, i) {
      return { 음료ID: drinkId, 버전: ver, 순서: i + 1, 재료코드: r.재료코드 || '', 사용량: r.사용량 === '' ? '' : Number(r.사용량),
               구분: r.구분 === '포장' ? '포장' : '재료', 추출조건: r.추출조건 || '', 변경메모: memo || '', 등록일: day };
    });
    rewrite_(sh, head, keep.concat(add));
  });
}

function apiSaveEval(e) {
  return withLock_(function () {
    var st = readSettings_();
    var rec = table_('레시피').some(function (r) { return r.음료ID === e.음료ID && r.버전 === e.버전; });
    if (!rec) throw new Error('레시피가 없는 음료 · 버전입니다');
    st.평가항목.forEach(function (k) {
      var v = Number(e[k]);
      if (!(v >= 1 && v <= 5 && v === Math.round(v))) throw new Error(k + ' 점수를 1~5로 골라 주세요');
    });
    if (e.브릭스 !== '' && e.브릭스 !== undefined && isNaN(Number(e.브릭스))) throw new Error('브릭스는 숫자로 넣어 주세요');
    var sh = sheet_('관능평가'), head = headOf_(sh);
    e.평가ID = nextId_(sh, head, '평가ID', 'E', 4);
    e.일자 = new Date();
    if (e.브릭스 !== '' && e.브릭스 !== undefined) e.브릭스 = Number(e.브릭스);
    appendRows_(sh, [head.map(function (h) { return e[h] === undefined ? '' : e[h]; })]);
  });
}

/* ---- 도우미 ---- */

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { fn(); } finally { lock.releaseLock(); }
  return apiLoad();
}

function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error(name + ' 시트가 없습니다. setupSheets를 실행해 주세요');
  return sh;
}

/* 빈 줄 빼고, 날짜는 'yyyy-MM-dd' 글자로(화면으로 Date를 보내면 결과 전체가 비어 버림) */
function table_(name) {
  var sh = sheet_(name), head = headOf_(sh);
  return rowsOf_(sh, head).filter(function (o) { return o[head[0]] !== ''; }).map(function (o) {
    for (var k in o) if (o[k] instanceof Date) o[k] = Utilities.formatDate(o[k], Session.getScriptTimeZone(), 'yyyy-MM-dd');
    return o;
  });
}

function nextId_(sh, head, key, prefix, width) {
  var max = 0, re = new RegExp('^' + prefix + '(\\d+)$');
  rowsOf_(sh, head).forEach(function (o) { var m = re.exec(o[key]); if (m) max = Math.max(max, +m[1]); });
  var n = String(max + 1);
  while (n.length < width) n = '0' + n;
  return prefix + n;
}

/* key가 같은 줄이 있으면 obj에 있는 열만 바꾸고, 없으면 맨 아래에 추가 */
function upsert_(sh, head, key, obj) {
  var vals = sh.getDataRange().getValues(), ki = head.indexOf(key);
  for (var i = 1; i < vals.length; i++) {
    if (vals[i][ki] === obj[key]) {
      var row = head.map(function (h, j) { return obj.hasOwnProperty(h) ? obj[h] : vals[i][j]; });
      sh.getRange(i + 1, 1, 1, head.length).setValues([row]);
      return;
    }
  }
  appendRows_(sh, [head.map(function (h) { return obj[h] === undefined ? '' : obj[h]; })]);
}

/* 머리글 아래를 objs로 통째로 다시 쓴다(줄 수가 줄어도 남는 줄은 비움) */
function rewrite_(sh, head, objs) {
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, head.length).clearContent();
  if (objs.length) sh.getRange(2, 1, objs.length, head.length)
    .setValues(objs.map(function (o) { return head.map(function (h) { return o[h] === undefined ? '' : o[h]; }); }));
}
