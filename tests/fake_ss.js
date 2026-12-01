/* 테스트용 가짜 SpreadsheetApp · 서버 파일 로드 */
const fs = require('fs'), vm = require('vm'), path = require('path');
function fakeSS() {
  const sheets = {};
  const mk = name => {
    const d = [];
    const sh = {
      d,
      getLastRow: () => { let n = d.length; while (n && d[n - 1].every(v => v === '' || v === undefined)) n--; return n; },
      getLastColumn: () => d.reduce((m, r) => Math.max(m, r.length), 0),
      getDataRange: () => ({ getValues: () => d.slice(0, sh.getLastRow()).map(r => { const w = sh.getLastColumn(); return Array.from({ length: w }, (_, i) => r[i] === undefined ? '' : r[i]); }) }),
      getRange: (r, c, nr, nc) => ({
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((d[r - 1 + i] || [])[c - 1 + j]) ?? '')),
        setValues(v) { v.forEach((row, i) => { d[r - 1 + i] = d[r - 1 + i] || []; row.forEach((x, j) => d[r - 1 + i][c - 1 + j] = x); }); return this; },
        clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (d[r - 1 + i]) d[r - 1 + i][c - 1 + j] = ''; return this; },
        setFontWeight() { return this; }
      }),
      setFrozenRows() {}
    };
    return sh;
  };
  return { sheets, getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = mk(n)) };
}


function load(files) {
  const ss = fakeSS();
  const ctx = {
    SpreadsheetApp: { getActive: () => ss }, Logger: { log() {} },
    Utilities: { formatDate: d => d.toISOString().slice(0, 10) },
    Session: { getScriptTimeZone: () => 'Asia/Seoul' },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }
  };
  vm.createContext(ctx);
  files.forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx));
  return { ss, ctx };
}
module.exports = { fakeSS, load };
