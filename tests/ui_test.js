/* 화면 + 서버 함께 검증: 브라우저의 google.script.run을 가짜 시트 위 실제 서버 함수(Api.js)로 연결
   실행: node tests/ui_test.js [캡처 폴더] */
const fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { load } = require('./fake_ss');
const root = path.join(__dirname, '..');
const out = process.argv[2];

const { ss, ctx } = load(['Config.js', 'Setup.js', 'SeedData.js', 'Seed.js', 'Calc.js', 'Api.js']);
ctx.importSeed();
const obj = n => { const [h, ...r] = ss.sheets[n].d.slice(0, ss.sheets[n].getLastRow()); return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const html = fs.readFileSync(path.join(root, 'Index.html'), 'utf8')
  .replace(/<\?!= include_\('(\w+)'\) \?>/g, (_, f) => fs.readFileSync(path.join(root, f + '.html'), 'utf8'));
assert.ok(!/<\?/.test(html), '템플릿 태그 남음');

/* HtmlService가 // 뒤를 잘라내는 문제 방지(TDS 앱과 같은 규칙): script 안 // 주석 금지 */
html.split('\n').forEach((l, i) => { if (/(^|[^:'"])\/\/(?!\/)/.test(l) && !/https?:\/\//.test(l)) throw new Error('// 사용 ' + (i + 1) + ': ' + l.trim()); });

/* setContent에는 addInitScript가 안 붙어서 head에 직접 넣음 */
const MOCK = `(function () {
  var mk = function (ok, fail) { return new Proxy({}, { get: function (_, k) { return k === 'withSuccessHandler' ? function (f) { return mk(f, fail); } : k === 'withFailureHandler' ? function (f) { return mk(ok, f); }
    : function () { var a = Array.prototype.slice.call(arguments); window.__gas(k, a).then(function (r) { if (r.err) { if (fail) fail(new Error(r.err)); } else if (ok) ok(r.ok); }); }; } }); };
  window.google = { script: { run: mk() } };
})();`;
(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const open = async (w, h) => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.accept(d.type() === 'prompt' ? '베이스 30→40g' : undefined));
    await page.exposeFunction('__gas', (fn, args) => {
      try { return { ok: JSON.parse(JSON.stringify(ctx[fn].apply(null, JSON.parse(JSON.stringify(args))))) }; }
      catch (e) { return { err: e.message }; }
    });
    await page.setContent(html.replace('<head>', '<head><script>' + MOCK + '</script>'));
    await page.waitForSelector('#rcBody tr');
    return page;
  };
  const shot = async (page, n) => { if (out) { fs.mkdirSync(out, { recursive: true }); await page.screenshot({ path: path.join(out, n + '.png'), fullPage: true }); } };
  const noOverflow = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '가로 넘침');

  /* 레시피 (PC) */
  const pc = await open(1280, 900);
  assert.match(await pc.textContent('#rcSum'), /338원/);
  await pc.fill('#rcBody tr:nth-child(3) input.q', '1');      /* D01 탄산수 사용량 */
  assert.match(await pc.textContent('#rcSum'), /628원/, '실시간 원가');
  await pc.click('text=저장');
  await pc.waitForFunction(() => !S.dirty);
  assert.strictEqual(obj('레시피').find(r => r.음료ID === 'D01' && r.순서 === 3).사용량, 1);
  await pc.fill('#rcBody tr:nth-child(1) input.q', '40');
  await pc.click('text=새 버전 만들기');
  await pc.waitForSelector('.tabs button.on:text("v2")');
  const v2 = obj('레시피').filter(r => r.음료ID === 'D01' && r.버전 === 'v2');
  assert.strictEqual(v2.length, 3); assert.strictEqual(v2[0].사용량, 40); assert.strictEqual(v2[0].변경메모, '베이스 30→40g');
  assert.strictEqual(obj('레시피').filter(r => r.음료ID === 'D01' && r.버전 === 'v1')[0].사용량, 30, 'v1 그대로');
  assert.strictEqual(obj('레시피').length, 87);
  await shot(pc, 'pc_recipe');

  /* 관능평가 (모바일) */
  const mo = await open(390, 844);
  await mo.click('nav >> text=관능평가');
  await mo.selectOption('select', 'D01');
  await mo.click('.tabs button:text("v1")');
  const pick = [5, 4, 4, 3, 4];   /* 누를 때마다 화면이 다시 그려지므로 매번 새로 찾음 */
  for (let i = 0; i < pick.length; i++) await mo.locator('.sc').nth(i).locator('button').nth(pick[i] - 1).click();
  assert.match(await mo.textContent('.total'), /^80/);
  await mo.fill('input[inputmode=decimal]', '13.9');
  await mo.fill('textarea', '산미 좋음');
  await shot(mo, 'mo_eval');
  await noOverflow(mo);
  await mo.click('text=저장');
  await mo.waitForSelector('text=다음 버전 v2 평가');
  const ev = obj('관능평가');
  assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].평가ID, 'E0001'); assert.strictEqual(ev[0].브릭스, 13.9); assert.strictEqual(ev[0]['끝맛'], 3);
  await mo.click('text=다음 버전 v2 평가');
  await mo.waitForSelector('.tabs button.on:text("v2")');
  await mo.click('text=저장');      /* 점수 없이 저장 → 막힘(alert) */
  assert.strictEqual(obj('관능평가').length, 1);
  await noOverflow(mo);

  /* 결과 비교 */
  await pc.click('nav >> text=결과 비교');
  await pc.waitForSelector('td:text("80")');
  const cmp = await pc.textContent('main');
  assert.match(cmp, /셀플러스_패션후르츠 익스 1\.6kg 30→40g/);
  assert.match(cmp, /80/);
  await shot(pc, 'pc_compare');

  /* 원재료 */
  await pc.click('nav >> text=원재료');
  await pc.fill('#mtQ', '셀플러스');
  assert.strictEqual((await pc.$$('#mtBody tr')).length, 2);
  await pc.click('#mtBody tr:first-child');
  await pc.fill('[data-k=출고가]', '19000');
  await pc.click('.card >> text=저장');
  await pc.waitForFunction(() => !MTS.edit);
  assert.strictEqual(obj('원재료').find(m => m.코드 === 'PF04').출고가, 19000);
  await pc.click('text=새 원재료');
  await pc.fill('[data-k=품명]', '테스트 사이다 250ml');
  await pc.fill('[data-k=기준수량]', '1'); await pc.selectOption('[data-k=단위]', 'ea');
  await pc.click('.card >> text=저장');
  await pc.waitForFunction(() => !MTS.edit);
  assert.strictEqual(obj('원재료').at(-1).코드, 'M100');   /* 시드가 M001~M099 사용 */
  await shot(pc, 'pc_mat');

  /* 음료 */
  await pc.click('nav >> text=음료');
  await pc.selectOption('tr:has-text("D02") select', '진행중');
  await pc.waitForFunction(() => drinkOf('D02').상태 === '진행중');
  assert.strictEqual(obj('음료').find(d => d.음료ID === 'D02').상태, '진행중');
  assert.strictEqual(obj('음료').find(d => d.음료ID === 'D02').음료명, '패션후르츠 얼그레이or다즐링 에이드', '다른 열 유지');
  await pc.click('text=새 음료');
  await pc.selectOption('[data-k=베이스구분]', '체리');
  await pc.fill('[data-k=음료명]', '체리 테스트');
  await pc.click('.card >> text=저장');
  await pc.waitForFunction(() => !DKS.edit);
  assert.strictEqual(obj('음료').at(-1).음료ID, 'D25');
  await shot(pc, 'pc_drink');
  await noOverflow(pc);

  /* 모바일 전 탭 가로 넘침 */
  for (const t of ['레시피', '결과 비교', '원재료', '음료']) { await mo.click('nav >> text=' + t); await noOverflow(mo); }
  await mo.click('nav >> text=레시피'); await shot(mo, 'mo_recipe');

  await browser.close();
  assert.deepStrictEqual(errs, []);
  console.log('ui_test OK');
})().catch(e => { console.error(e); process.exit(1); });
