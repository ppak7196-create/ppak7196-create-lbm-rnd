/* 계산 로직 검증 (원가 엑셀 대조 기준 포함): node tests/calc_test.js */
const assert = require('assert');
const { load } = require('./fake_ss');
const { ss, ctx } = load(['Config.js', 'Setup.js', 'SeedData.js', 'Seed.js', 'Calc.js']);
ctx.importSeed();
const st = ctx.readSettings_();
const obj = n => { const [h, ...r] = ss.sheets[n].d; return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const mats = obj('원재료'), by = n => mats.find(m => m.품명 === n);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b);

near(ctx.unitCost_(by('셀플러스_패션후르츠 익스 1.6kg'), st) * 30, 337.5);
near(ctx.unitCost_(by('아일레스티_디럭스 얼그레이 25개입'), st), 540);
near(ctx.unitCost_(by('일화_초정탄산수 190ml'), st), 290);
near(ctx.unitCost_(by('매일우유'), st), 1850 / 1000 / 1.1);          /* 부가세 포함 → ÷1.1 */
near(ctx.unitCost_(by('초코베이스'), st), 4148 / 1218);              /* '-' → 미포함 */
assert.strictEqual(ctx.unitCost_(by('베버시티_망고패션후르츠 베이스 1kg'), st), null);
near(ctx.unitCost_(by('매일우유'), Object.assign({}, st, { 원가_VAT기준: '포함' })), 1.85);

const byCode = Object.fromEntries(mats.map(m => [m.코드, m]));
const d02 = obj('레시피').filter(r => r.음료ID === 'D02');
const c = ctx.cupCost_(d02, byCode, st);
near(c.cost, 337.5 + 540 + 290);
assert.strictEqual(c.missing.length, 0);
near(ctx.costRate_(c.cost, 6500, st), 1167.5 / (6500 / 1.1));
near(ctx.costRate_(100, 1000, Object.assign({}, st, { 판매가_VAT포함: false })), 0.1);

const d01 = ctx.cupCost_(obj('레시피').filter(r => r.음료ID === 'D01'), byCode, st);
assert.strictEqual(d01.missing.length, 2, '사용량 빈칸 2줄');
near(d01.cost, 337.5);
const pack = [{ 재료코드: 'PF04', 사용량: 30, 구분: '재료' }, { 재료코드: by('아이스컵 16oz').코드, 사용량: 1, 구분: '포장' }];
near(ctx.cupCost_(pack, byCode, st).cost, 337.5);
near(ctx.cupCost_(pack, byCode, Object.assign({}, st, { 포장재_원가포함: true })).cost, 337.5 + 53.55 / 1.1);

const items = Array.from(st.평가항목);
near(ctx.totalScore_({ 과일맛: 5, '단맛·산미': 4, 향: 4, 끝맛: 3, '얼음 녹은 후': 4 }, items), 80);
assert.strictEqual(ctx.totalScore_({ 과일맛: 5 }, items), null);
assert.strictEqual(ctx.latestVer_(['v1', 'v10', 'v2']), 'v10');
assert.strictEqual(ss.sheets['관능평가'].d[0].at(-1), '브릭스');

const log = ctx.calcCheck();
assert.strictEqual((log.match(/^OK /mg) || []).length, 3);
console.log(log + '\ncalc_test OK');
