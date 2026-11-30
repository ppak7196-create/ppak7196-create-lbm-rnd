/* 시드 가져오기: 편집기에서 importSeed 한 번 실행.
   다시 실행해도 원재료는 품명, 음료는 음료ID, 레시피는 음료ID+버전이 이미 있으면 건너뜀. */

function importSeed() {
  setupSheets();
  var ss = SpreadsheetApp.getActive(), today = new Date(), log = [];

  /* 원재료 */
  var mSh = ss.getSheetByName('원재료'), mHead = headOf_(mSh), codeOf = {}, maxM = 0;
  rowsOf_(mSh, mHead).forEach(function (o) {
    codeOf[o.품명] = o.코드;
    var m = /^M(\d+)$/.exec(o.코드);
    if (m) maxM = Math.max(maxM, +m[1]);
  });
  var add = [], unsure = [];
  SEED_MAT.forEach(function (s) {
    if (codeOf[s.품명] !== undefined) return;
    var u = guessUnit_(s), o = {};
    for (var k in s) o[k] = s[k];
    o.코드 = s.코드 || 'M' + ('00' + (++maxM)).slice(-3);
    o.단위 = u.unit;
    o.단위확인 = u.sure ? '' : 'Y';
    o.사용여부 = 'Y';
    codeOf[s.품명] = o.코드;
    add.push(mHead.map(function (h) { return o[h] === undefined ? '' : o[h]; }));
    if (!u.sure) unsure.push(o.코드 + ' ' + s.품명 + ' → ' + u.unit + ' (기준수량 ' + s.기준수량 + ', 규격 ' + (s.규격 || '-') + ')');
  });
  appendRows_(mSh, add);
  log.push('원재료 ' + add.length + '개 추가 · 단위 추정(확인 필요) ' + unsure.length + '개');
  if (unsure.length) log.push('  ' + unsure.join('\n  '));

  /* 음료 */
  var dSh = ss.getSheetByName('음료'), dHead = headOf_(dSh), haveD = {};
  rowsOf_(dSh, dHead).forEach(function (o) { haveD[o.음료ID] = true; });
  var dAdd = SEED_DRINK.filter(function (s) { return !haveD[s.음료ID]; }).map(function (s) {
    return dHead.map(function (h) { return h === '등록일' ? today : (s[h] === undefined ? '' : s[h]); });
  });
  appendRows_(dSh, dAdd);
  log.push('음료 ' + dAdd.length + '개 추가');

  /* 레시피: 품명 → 재료코드. 못 찾으면 재료코드 비우고 변경메모에 남김 */
  var rSh = ss.getSheetByName('레시피'), rHead = headOf_(rSh), haveR = {}, seq = {}, miss = [];
  rowsOf_(rSh, rHead).forEach(function (o) { haveR[o.음료ID + '|' + o.버전] = true; });
  var rAdd = [];
  SEED_RECIPE.forEach(function (s) {
    var key = s.음료ID + '|' + s.버전;
    if (haveR[key]) return;
    seq[key] = (seq[key] || 0) + 1;
    var code = s.품명 ? codeOf[s.품명] : undefined;
    var memo = code ? '' : '미연결: ' + (s.품명 || s.연결 || '품명 없음');
    if (!code) miss.push(s.음료ID + ' ' + s.버전 + ' ' + seq[key] + '번째 · ' + memo.slice(5) + (s.사용량 !== '' ? ' · 사용량 ' + s.사용량 : ''));
    var o = { 음료ID: s.음료ID, 버전: s.버전, 순서: seq[key], 재료코드: code || '', 사용량: s.사용량, 구분: '재료', 변경메모: memo, 등록일: today };
    rAdd.push(rHead.map(function (h) { return o[h] === undefined ? '' : o[h]; }));
  });
  appendRows_(rSh, rAdd);
  log.push('레시피 ' + rAdd.length + '줄 추가 · 미연결 ' + miss.length + '줄');
  if (miss.length) log.push('  ' + miss.join('\n  '));

  var msg = log.join('\n');
  Logger.log(msg);
  return msg;
}

/* 단위 추정. sure = 규격 · 품명의 숫자가 기준수량과 맞아떨어질 때만. 나머지는 '단위확인' Y */
function guessUnit_(s) {
  var q = Number(s.기준수량), spec = String(s.규격 || ''), name = String(s.품명), t = name + ' ' + spec;
  if (new RegExp('(^|[^\\d.])' + q + '\\s*ea', 'i').test(spec) || /개입/.test(name)) return { unit: 'ea', sure: true };
  var m = /(\d+(?:\.\d+)?)\s*(kg|ml|g|l)(?![a-z])/i.exec(t);
  if (m) {
    var u = m[2].toLowerCase(), n = Number(m[1]) * (u === 'kg' || u === 'l' ? 1000 : 1);
    if (n === q) return { unit: u === 'kg' || u === 'g' ? 'g' : 'ml', sure: true };
  }
  if (q === 1 || /티백|홍차|필터/.test(name)) return { unit: 'ea', sure: false };
  if (/우유|휘핑|시럽|주스|탄산|사이다|연유|밀크티|정제수/.test(name)) return { unit: 'ml', sure: false };
  return { unit: 'g', sure: false };
}

function headOf_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (v) { return String(v).trim(); });
}

function rowsOf_(sh, head) {
  return sh.getDataRange().getValues().slice(1).map(function (r) {
    var o = {};
    head.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}

function appendRows_(sh, rows) {
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}
