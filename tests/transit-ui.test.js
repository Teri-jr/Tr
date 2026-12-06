// StudyLine「乗換」タブの画面のテスト(Playwright を使う)。node tests/transit-ui.test.js
// リポジトリのいちばん上を小さなサーバーで出して、時計を決めた時刻にして操作する。
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('playwright が無いので画面のテストは飛ばします(NODE_PATH=$(npm root -g) を付けて動かしてください)'); process.exit(0); }

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});

let fails = 0;
const ok = (c, m) => { console.log((c ? '○ ' : '× ') + m); if (!c) fails++; };

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch();
  const errs = [];
  for (const ui of ['apple', 'material', 'classic']) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Tokyo' });
    p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(ui + ': ' + e.message));
    await p.clock.install({ time: new Date('2026-12-07T06:55:00+09:00') }); // 月曜 6:55
    await p.addInitScript(u => { localStorage.setItem('ttable:installHide', '1'); localStorage.setItem('ttable:guideSeen', '1'); localStorage.setItem('ttable:ui', JSON.stringify(u)); }, ui);
    await p.goto(url);
    await p.waitForTimeout(300);
    // 乗換タブを開く
    if (ui === 'classic') { await p.evaluate(() => document.getElementById('sideCard').scrollIntoView()); await p.click('.side-tabs [data-side=transit]'); }
    else await p.click('#apTabs [data-ap=transit]');
    await p.waitForTimeout(200);
    ok(await p.isVisible('#transitPanel') && (await p.textContent('#trBody')).includes('時刻表を追加'), `${ui}: 乗換タブが開き、はじめは登録の案内が出る`);
    // 時刻表を2つ登録
    const addTT = async (name, wd) => {
      await p.click('[data-tred="tt:new"]'); await p.fill('#trTtName', name); await p.fill('#trTtWd', wd); await p.click('[data-trsave^="tt:"]'); await p.waitForTimeout(100);
    };
    await addTT('京急 上り', '7:00 普通\n7:10 特急\n7:20 普通');
    await addTT('相鉄', '7:24 普通 7:27 急行\n7:33 普通\n7:45 急行');
    ok((await p.textContent('#trBody')).includes('平日 4本'), `${ui}: 時刻表を登録できる(1行に何本でも)`);
    // ルートを登録(種別ごとの乗車時間・乗換駅・家から駅まで)
    await p.click('[data-tred="route:new"]');
    await p.fill('#trRtName', '学校へ');
    await p.fill('#trRtWalk', '8');
    await p.selectOption('#trL0', { label: '京急 上り' });
    await p.waitForTimeout(100);
    await p.fill('[data-trride="0"][data-ty="標準"]', '19');
    await p.fill('[data-trride="0"][data-ty="特急"]', '12');
    await p.fill('#trX1', '横浜');
    await p.selectOption('#trL1', { label: '相鉄' });
    await p.waitForTimeout(100);
    await p.fill('[data-trride="1"][data-ty="標準"]', '15');
    await p.fill('#trRtDest', '二俣川');
    await p.click('[data-trsave^="route:"]');
    await p.waitForTimeout(200);
    const tl = await p.textContent('#trBody');
    // 6:55 → 7:00 の電車は 6:52 に出ないと間に合わないので、7:10 特急(7:02 に出る)
    ok(tl.includes('7:02') && tl.includes('7:10 発') && tl.includes('特急'), `${ui}: 乗る電車(7:10 特急)と、家を出る時刻(7:02)`);
    ok(tl.includes('7:22 着') && tl.includes('横浜'), `${ui}: 乗換駅の到着(特急は12分 → 7:22)`);
    ok(/ギリ\s*−1分/.test(tl) && tl.includes('余裕 = 乗換に使える 2分 − 必要 3分'), `${ui}: 余裕 = 使える2分 − 必要3分 = −1分 → ギリ`);
    ok(await p.isVisible('.tr-tl li.xfer.cat-tight'), `${ui}: ギリは赤`);
    ok(/1本後: 7:27 急行 → ふつう \+2分/.test(tl), `${ui}: 1本後の接続(7:27 急行・余裕2分・ふつう)も小さく出る`);
    ok(tl.includes('7:39 着') && tl.includes('二俣川'), `${ui}: 到着 7:39`);
    const sum = (await p.textContent('.tr-sum')).replace(/\s+/g, '');
    ok(/出発まで7分→乗車7:10→乗換横浜ギリ→到着7:39/.test(sum), `${ui}: 通しの見通し「${sum}」`);
    // 急ぎモードを変える
    await p.click('[data-trmode=rush]');
    ok(/必要 1分30秒/.test(await p.textContent('#trBody')), `${ui}: 「めっちゃ急ぐ」で必要時間が 1分30秒(3分 × 0.5)`);
    await p.click('[data-trmode=normal]');
    // 1本後
    await p.click('[data-trnav="1"]');
    ok((await p.textContent('#trBody')).includes('7:20 発'), `${ui}: 1本後の電車にできる`);
    await p.click('[data-trnav="0"]');
    // この電車で行く → 乗換駅を過ぎたら 1タップ
    await p.click('[data-trgo]');
    ok(!(await p.isVisible('.tr-ask')), `${ui}: 乗換駅を過ぎるまでは聞かない`);
    await p.clock.fastForward(30 * 60000); // 7:25(乗換先 7:24 が出たあと)
    await p.waitForTimeout(1200);
    ok(await p.isVisible('.tr-ask') && (await p.textContent('.tr-ask')).includes('横浜'), `${ui}: 乗換駅を過ぎたら「余裕 / ギリ / 無理」を聞く`);
    ok(await p.evaluate(() => [...document.querySelectorAll('.tr-dot')].some(d => !d.hidden)), `${ui}: タブに赤い点`);
    await p.click('[data-trres$=":miss"]');
    await p.waitForTimeout(200);
    ok(!(await p.isVisible('.tr-ask')), `${ui}: 押したら消える`);
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('ttable:transit')).stations['横浜']);
    ok(st.base === 210 && st.hist.length === 1 && st.hist[0].res === 'miss', `${ui}: 無理 → 必要時間 3分 → 3分30秒(+30秒)`);
    // 乗換駅の設定に履歴
    await p.click('.tr-man summary').catch(() => {});
    await p.click('[data-tred^="st:"]');
    const sx = await p.textContent('#trBody');
    ok(sx.includes('1回中') && sx.includes('無理 1回') && sx.includes('3分 → 3分30秒'), `${ui}: 乗換駅の設定画面に履歴(何回中どれだったか)`);
    // 手で「急ぐ」を入れる → 上書き
    await p.fill('#trNeed_fast', '1:40');
    await p.click('[data-trsave^="st:"]');
    const st2 = await p.evaluate(() => JSON.parse(localStorage.getItem('ttable:transit')).stations['横浜']);
    ok(st2.over.fast === 100 && st2.base === 210, `${ui}: 急ぐを手で 1分40秒にすると、その値が優先`);
    // 書き出しに入る
    // 乗換タブを開いたまま読み込み直しても、こわれずに出る
    await p.reload(); await p.waitForTimeout(500);
    ok((await p.textContent('#dateLabel')).length > 0, `${ui}: 乗換タブを開いたまま読み込み直しても、画面がこわれない`);
    if (ui === 'classic') await p.evaluate(() => document.getElementById('sideCard').scrollIntoView()); else await p.click('#apTabs [data-ap=transit]');
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(process.env.SHOT_DIR || require('node:os').tmpdir(), `transit_${ui}.png`) });
    await p.close();
  }
  ok(!errs.length, 'エラーなし ' + errs.join(' / '));
  await b.close(); server.close();
  console.log(fails ? `\n${fails} 件 失敗` : '\nすべて通りました');
  process.exit(fails ? 1 : 0);
})();
