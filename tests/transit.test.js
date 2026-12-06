// StudyLine「乗換」の計算のテスト。node tests/transit.test.js で動く(ほかに入れるものはない)
'use strict';
const assert = require('node:assert/strict');
const T = require('../transit.js');

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('○ ' + name); };

test('時刻表を読む(いろいろな書き方・並べかえ・重なりを消す)', () => {
  const r = T.parseTimes('7:12 普通\n7:05 特急  7:30快特\n7時45分 普通\n25:10 普通\n7:05 特急\n99:99 x');
  assert.deepEqual(r.map(x => [x.t, x.type]), [[425, '特急'], [432, '普通'], [450, '快特'], [465, '普通'], [1510, '普通']]);
  assert.deepEqual(T.parseTimes('6:00\n6:30'), [{ t: 360, type: '' }, { t: 390, type: '' }]);
  assert.equal(T.timesText(T.parseTimes('7:05 特急\n6:00')), '6:00\n7:05 特急');
});

test('乗車時間: 種別ごと、なければ「標準」', () => {
  const leg = { ride: { 標準: 19, 特急: 12 } };
  assert.equal(T.rideMin(leg, '特急'), 12);
  assert.equal(T.rideMin(leg, '普通'), 19);
  assert.equal(T.rideMin(leg, ''), 19);
});

test('必要時間: 初期値は一律3分(ふつう)、ほかは倍率、手で入れた値が優先、最低1分', () => {
  assert.equal(T.needSec({}, 'normal'), 180);
  assert.equal(T.needSec({}, 'slow'), 270);
  assert.equal(T.needSec({}, 'fast'), 130); // 126 を10秒単位に
  assert.equal(T.needSec({}, 'rush'), 90);
  assert.equal(T.needSec({ base: 240 }, 'rush'), 120);
  assert.equal(T.needSec({ base: 240, over: { rush: 75 } }, 'rush'), 75);
  assert.equal(T.needSec({ base: 60 }, 'rush'), 60);
});

test('余裕の色分け: 1分以下=ギリ / 2〜3分=ふつう / 4分以上=余裕', () => {
  assert.equal(T.marginCat(-120), 'tight');
  assert.equal(T.marginCat(0), 'tight');
  assert.equal(T.marginCat(119), 'tight');
  assert.equal(T.marginCat(120), 'mid');
  assert.equal(T.marginCat(239), 'mid');
  assert.equal(T.marginCat(240), 'ok');
});

// 例: 家から駅まで 8分。京急(特急12分・普通19分)→ 横浜で乗換 → 相鉄(標準 15分)
const tts = {
  k: { name: '京急 上り', wd: T.parseTimes('7:00 普通\n7:10 特急\n7:20 普通'), hol: T.parseTimes('8:00 普通') },
  s: { name: '相鉄', wd: T.parseTimes('7:24 普通\n7:27 急行\n7:33 普通\n7:45 急行\n7:50 普通') },
  j: { name: 'JR', wd: T.parseTimes('7:50\n8:05') },
};
const route = { legs: [{ tt: 'k', ride: { 標準: 19, 特急: 12 } }, { tt: 's', ride: { 標準: 15 } }], xfers: ['横浜'], walk: 8, dest: '二俣川' };

test('見通し: 出発まで → 乗車 → 乗換(余裕と1本後)→ 到着', () => {
  const p = T.plan(route, { nowMin: 7 * 60 - 5, kind: 'wd', mode: 'normal', pick: 0, tts, stations: {} });
  // 7:00 の電車には 6:52 に出る必要があり間に合わないので、7:10 特急
  assert.equal(p.legs[0].dep, 430);
  assert.equal(p.leave, 422);
  assert.equal(p.untilLeave, 7);
  assert.equal(p.legs[0].arr, 442); // 7:22 横浜着
  const x = p.xfers[0];
  assert.equal(x.train.t, 444); // 7:22 着のあと、いちばん早いのは 7:24
  assert.equal(x.avail, 2);
  assert.equal(x.margin, 2 * 60 - 180); // 余裕 −1分
  assert.equal(x.cat, 'tight');
  assert.equal(x.alt.train.t, 447); // 1本後 7:27 急行
  assert.equal(x.alt.margin, 5 * 60 - 180);
  assert.equal(x.alt.cat, 'mid');
  assert.equal(p.legs[1].dep, 444);
  assert.equal(p.arrive, 444 + 15);
  assert.equal(p.total, 459 - 422);
});

test('見通し: 1本後・1本前を選べる、急ぎモードで必要時間が変わる', () => {
  const o = { nowMin: 7 * 60 - 5, kind: 'wd', mode: 'rush', tts, stations: { 横浜: { base: 180 } } };
  const p1 = T.plan(route, { ...o, pick: 1 }); // 7:20 普通 → 7:39 着 → 7:45 急行
  assert.equal(p1.legs[0].dep, 440);
  assert.equal(p1.xfers[0].train.t, 465);
  assert.equal(p1.xfers[0].margin, 6 * 60 - 90);
  assert.equal(p1.xfers[0].cat, 'ok');
  const p0 = T.plan(route, { ...o, pick: -1 });
  assert.equal(p0.legs[0].dep, 420);
  assert.equal(p0.past, true);
});

test('見通し: 土休日の時刻表、乗換2回、つながらないとき', () => {
  const hol = T.plan(route, { nowMin: 0, kind: 'hol', mode: 'normal', tts, stations: {} });
  assert.equal(hol.legs[0].dep, 480);
  assert.equal(hol.broken, true); // 相鉄は土休日が空 → 平日のものを使うが 8:19 着のあとは無い
  const r2 = { legs: [...route.legs, { tt: 'j', ride: { 標準: 10 } }], xfers: ['横浜', '二俣川'], walk: 0 };
  const p = T.plan(r2, { nowMin: 0, kind: 'wd', mode: 'normal', tts, stations: {} });
  assert.equal(p.xfers.length, 2);
  assert.equal(p.legs.length, 3);
  assert.equal(p.legs[0].dep, 420); // 7:00 普通 → 7:19 横浜着 → 7:24 → 7:39 二俣川着
  assert.equal(p.xfers[1].arr, 459);
  assert.equal(p.legs[2].dep, 470); // 7:39 着 → 7:50
  assert.equal(p.arrive, 480);
});

test('補正: 無理 +30秒 / ギリ +10秒 / 余裕3回で −10秒 / 最低1分 / 履歴', () => {
  const st = {};
  assert.deepEqual(T.applyResult(st, 'normal', 'miss'), { before: 180, after: 210 });
  assert.deepEqual(T.applyResult(st, 'normal', 'tight'), { before: 210, after: 220 });
  T.applyResult(st, 'normal', 'ok');
  T.applyResult(st, 'normal', 'ok');
  assert.equal(T.needSec(st, 'normal'), 220); // まだ2回
  assert.deepEqual(T.applyResult(st, 'normal', 'ok'), { before: 220, after: 210 }); // 3回続いた
  assert.equal(st.streak, 0);
  assert.deepEqual(T.histStats(st), { n: 5, ok: 3, tight: 1, miss: 1 });
  // ギリで「余裕の続き」は切れる
  T.applyResult(st, 'normal', 'ok'); T.applyResult(st, 'normal', 'tight'); T.applyResult(st, 'normal', 'ok'); T.applyResult(st, 'normal', 'ok');
  assert.equal(T.needSec(st, 'normal'), 220);
  // ほかのモードで補正すると、ふつうの値を倍率で戻して直す(めっちゃ急ぐ ×0.5 で +30秒 → ふつう +60秒)
  const s2 = { base: 180 };
  T.applyResult(s2, 'rush', 'miss');
  assert.equal(T.needSec(s2, 'rush'), 120);
  assert.equal(s2.base, 240);
  // 手で入れた値は、その値を直す
  const s3 = { base: 180, over: { fast: 100 } };
  T.applyResult(s3, 'fast', 'tight');
  assert.equal(s3.over.fast, 110);
  assert.equal(s3.base, 180);
  // 最低1分
  const s4 = { over: { rush: 60 } };
  for (let i = 0; i < 6; i++) T.applyResult(s4, 'rush', 'ok');
  assert.equal(T.needSec(s4, 'rush'), 60);
});

test('文字: 秒の書き方', () => {
  assert.equal(T.secTxt(190), '3分10秒');
  assert.equal(T.secTxt(120), '2分');
  assert.equal(T.secTxt(-60), '−1分');
  assert.equal(T.secTxt(45), '45秒');
});

console.log(`\n${n} 件すべて通りました`);
