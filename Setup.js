/* 시트 만들기 · 설정 읽기
   setupSheets(): 편집기에서 실행. 여러 번 실행해도 기존 데이터 · 설정값은 그대로 두고
   없는 시트 · 없는 열 · 없는 설정 키만 추가한다(새 열은 항상 맨 끝). */

function setupSheets() {
  var ss = SpreadsheetApp.getActive();
  var log = [];

  var setSh = ensureSheet_(ss, '설정', SHEET_DEF['설정'], log);
  var rows = setSh.getDataRange().getValues();
  var have = {};
  for (var i = 1; i < rows.length; i++) have[String(rows[i][0]).trim()] = true;
  var add = SETTING_DEFAULTS.filter(function (r) { return !have[r[0]]; });
  if (add.length) {
    setSh.getRange(setSh.getLastRow() + 1, 1, add.length, 3).setValues(add);
    log.push('설정: 키 ' + add.length + '개 추가 (' + add.map(function (r) { return r[0]; }).join(', ') + ')');
  }

  var st = readSettings_();
  Object.keys(SHEET_DEF).forEach(function (name) {
    if (name === '설정') return;
    var head = name === '관능평가' ? evalHeaders_(st.평가항목) : SHEET_DEF[name];
    ensureSheet_(ss, name, head, log);
  });

  var msg = log.length ? log.join('\n') : '변경 없음 (모든 시트 · 열 · 설정 키가 이미 있음)';
  Logger.log(APP.NAME + ' ' + APP.VERSION + '\n' + msg);
  return msg;
}

/* 시트가 없으면 만들고, 있으면 빠진 머리글만 맨 끝에 붙인다. */
function ensureSheet_(ss, name, head, log) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
    log.push(name + ': 시트 만듦');
    return sh;
  }
  var lc = sh.getLastColumn();
  var cur = lc ? sh.getRange(1, 1, 1, lc).getValues()[0].map(function (v) { return String(v).trim(); }) : [];
  var miss = head.filter(function (h) { return cur.indexOf(h) < 0; });
  if (miss.length) {
    sh.getRange(1, lc + 1, 1, miss.length).setValues([miss]).setFontWeight('bold');
    log.push(name + ': 열 추가 ' + miss.join(', '));
  }
  return sh;
}

/* 설정 시트 → 객체. '목록' · '평가항목'은 배열, TRUE/FALSE는 불리언, 숫자는 숫자.
   빈 값은 null로 두고(추측해서 채우지 않음) 사용하는 쪽에서 '확인 필요'로 처리. */
function readSettings_() {
  var sh = SpreadsheetApp.getActive().getSheetByName('설정');
  var out = {};
  if (!sh) return out;
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var k = String(rows[i][0]).trim(), v = rows[i][1];
    if (!k) continue;
    if (v === '' || v === null) { out[k] = null; continue; }
    if (k === '평가항목' || / 목록$/.test(k)) {
      out[k] = String(v).split(',').map(function (s) { return s.trim(); }).filter(String);
    } else if (typeof v === 'string' && /^(true|false)$/i.test(v.trim())) {
      out[k] = v.trim().toLowerCase() === 'true';
    } else {
      out[k] = v;
    }
  }
  return out;
}

/* 편집기에서 실행: 시트 · 설정 상태 점검 */
function checkInstall() {
  var ss = SpreadsheetApp.getActive();
  var st = readSettings_();
  var out = [APP.NAME + ' ' + APP.VERSION];
  Object.keys(SHEET_DEF).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    out.push(name + ': ' + (sh ? '있음 · ' + Math.max(sh.getLastRow() - 1, 0) + '행' : '없음 → setupSheets 실행'));
  });
  var empty = SETTING_DEFAULTS.map(function (r) { return r[0]; })
    .filter(function (k) { return st[k] === undefined || st[k] === null; });
  out.push(empty.length ? '설정 확인 필요: ' + empty.join(', ') : '설정 키 정상');
  Logger.log(out.join('\n'));
  return out.join('\n');
}
