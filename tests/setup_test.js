/* setupSheets 가짜 시트 검증: node tests/setup_test.js */
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');

function fakeSS() {
  const sheets = {};
  const mk = name => {
    const d = [];
    const sh = {
      d,
      getLastRow: () => d.length,
      getLastColumn: () => d.reduce((m, r) => Math.max(m, r.length), 0),
      getDataRange: () => ({ getValues: () => d.map(r => { const w = sh.getLastColumn(); return Array.from({ length: w }, (_, i) => r[i] === undefined ? '' : r[i]); }) }),
      getRange: (r, c, nr, nc) => ({
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((d[r - 1 + i] || [])[c - 1 + j]) ?? '')),
        setValues(v) { v.forEach((row, i) => { d[r - 1 + i] = d[r - 1 + i] || []; row.forEach((x, j) => d[r - 1 + i][c - 1 + j] = x); }); return this; },
        setFontWeight() { return this; }
      }),
      setFrozenRows() {}
    };
    return sh;
  };
  return { sheets, getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = mk(n)) };
}

const ss = fakeSS();
const ctx = { SpreadsheetApp: { getActive: () => ss }, Logger: { log() {} } };
vm.createContext(ctx);
['Config.js', 'Setup.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx));

ctx.setupSheets();
assert.deepStrictEqual(Object.keys(ss.sheets).sort(), ['관능평가', '레시피', '메모', '설정', '원재료', '음료'].sort());
assert.strictEqual(ss.sheets['설정'].d.length, 9);
assert.deepStrictEqual(ss.sheets['관능평가'].d[0].slice(4, 9), ['과일맛', '단맛·산미', '향', '끝맛', '얼음 녹은 후']);

/* 사용자가 값을 바꾸고 · 키를 지우고 · 평가항목을 늘린 뒤 다시 실행 */
const S = ss.sheets['설정'].d;
S.find(r => r[0] === '목표원가율')[1] = 0.3;
S.find(r => r[0] === '평가항목')[1] = '과일맛,단맛·산미,향,끝맛,얼음 녹은 후,탄산감';
S.splice(S.findIndex(r => r[0] === '유형 목록'), 1);
ss.sheets['음료'].d.push(['D01', '패션후르츠']);
const msg = ctx.setupSheets();
assert.strictEqual(S.find(r => r[0] === '목표원가율')[1], 0.3, '기존 값 유지');
assert.strictEqual(S.filter(r => r[0] === '유형 목록').length, 1, '지운 키만 다시 추가');
assert.strictEqual(S.length, 9, '중복 없음');
assert.strictEqual(ss.sheets['관능평가'].d[0].at(-1), '탄산감', '새 항목은 맨 끝 열');
assert.strictEqual(ss.sheets['음료'].d.length, 2, '데이터 유지');
assert.match(msg, /유형 목록/);

const st = ctx.readSettings_();
assert.strictEqual(st['판매가_VAT포함'], true);
assert.strictEqual(st['포장재_원가포함'], false);
assert.deepStrictEqual(Array.from(st['상태 목록']), ['예정', '진행중', '선정', '보류', '제외']);

S.find(r => r[0] === '목표원가율')[1] = '';
assert.match(ctx.checkInstall(), /설정 확인 필요: 목표원가율/);
assert.strictEqual(ctx.setupSheets(), '변경 없음 (모든 시트 · 열 · 설정 키가 이미 있음)');
console.log('setup_test OK');
