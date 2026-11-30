/* importSeed 가짜 시트 검증 · 결과 로그 출력: node tests/seed_test.js */
const assert = require('assert');
const { load } = require('./fake_ss');
const { ss, ctx } = load(['Config.js', 'Setup.js', 'SeedData.js', 'Seed.js']);
const obj = name => { const [h, ...r] = ss.sheets[name].d; return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };

const msg = ctx.importSeed();
const mat = obj('원재료'), by = n => mat.find(m => m.품명 === n);
assert.strictEqual(mat.length, 115);
assert.strictEqual(new Set(mat.map(m => m.코드)).size, 115, '코드 중복 없음');
assert.strictEqual(by('정제수').코드, 'M001');
assert.strictEqual(by('셀플러스_패션후르츠 익스 1.6kg').코드, 'PF04');
const U = (n, u, sure) => { const m = by(n); assert.strictEqual(m.단위, u, n); assert.strictEqual(m.단위확인, sure ? '' : 'Y', n + ' 확인표시'); };
U('셀플러스_패션후르츠 익스 1.6kg', 'g', true);
U('아일레스티_디럭스 얼그레이 25개입', 'ea', true);
U('일화_초정탄산수 190ml', 'ea', true);
U('아이스컵 16oz', 'ea', true);
U('(매일)유기농마이너피겨스오트', 'ml', true);
U('니랑드사이다제로(캔)', 'ea', true);
U('아크바 복숭아향 홍차', 'ea', false);
U('매일우유', 'ml', false);
U('하얀설탕', 'g', false);

const rec = obj('레시피');
assert.strictEqual(rec.length, 84);
assert.strictEqual(rec.filter(r => !r.재료코드).length, 3);
assert.deepStrictEqual(rec.filter(r => r.음료ID === 'D02').map(r => [r.순서, r.재료코드, r.사용량]), [[1, 'PF04', 30], [2, by('아일레스티_디럭스 얼그레이 25개입').코드, 1], [3, by('일화_초정탄산수 190ml').코드, 1]]);
assert.strictEqual(obj('음료').length, 24);
assert.strictEqual(obj('음료')[0]['HOT/ICE'], 'ICED');

const again = ctx.importSeed();
assert.match(again, /원재료 0개 추가[\s\S]*음료 0개 추가[\s\S]*레시피 0줄 추가/, '재실행 중복 없음');
assert.strictEqual(obj('원재료').length, 115);
console.log(msg + '\nseed_test OK');
