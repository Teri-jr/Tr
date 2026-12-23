/* 大回りのきまり(rules.js)と、それを使う engine.js を確かめる。  node oomawari/tests/rules-test.js  (速く回すときは QUICK=1)
   1. 正解がわかっている乗りかた(JRの規則の文と、公開されている質問・解説の例)
   2. 別の書きかたで作った判定(下の indep)と、engine.js の答えが同じか。近い範囲の道すじをぜんぶ試す
   3. さがした結果を1本ずつ「どの駅で乗って、どこを通って、どこで降りたか」にもどして、きまりを破っていないか
   indep は rules.js・engine.js の judge() を使わず、data.js だけを見る。片方だけ直すと、ここで食いちがって分かる */
'use strict';
const path = require('path');
const D = require(path.join(__dirname, '..', 'data.js'));
const E = require(path.join(__dirname, '..', 'engine.js')).create(D);
const R = require(path.join(__dirname, '..', 'rules.js'));
const QUICK = !!process.env.QUICK, PART = process.env.PART || '123', SH = (process.env.SHARD || '0/1').split('/').map(Number), mine = (k) => k % SH[1] === SH[0]; // PART・SHARD: 分けて同時に回すとき(例 PART=2 SHARD=0/4)
let pass = 0, fail = 0; const log = [];
const ok = (c, m) => { if (c) pass++; else { fail++; if (log.length < 60) log.push('NG ' + m); } };
const SID = Object.keys(D.svc), skips = {}; SID.forEach((k) => { skips[k] = new Set(D.svc[k].skip || []); });

/* ---- 道すじの書きかた: 'A B C' = A から B を通って C へ。となりあう2つは同じ辺の中にあること ---- */
function pcsOf(text) { const w = text.split(' '), pcs = [];
  for (let k = 0; k + 1 < w.length; k++) { const hit = D.segs.map((s, i) => [i, s.st.findIndex((x) => x[0] === w[k]), s.st.findIndex((x) => x[0] === w[k + 1])]).filter((h) => h[1] >= 0 && h[2] >= 0);
    if (hit.length !== 1) throw new Error(`道すじの書きかた: ${w[k]}→${w[k + 1]} の辺が ${hit.length} 個`);
    const h = hit[0], l = pcs[pcs.length - 1]; if (l && l[0] === h[0] && l[2] === h[1] && (l[2] > l[1]) === (h[2] > h[1])) l[2] = h[2]; else pcs.push(h); }
  return { from: w[0], to: w[w.length - 1], pcs }; }
const banOf = (names) => SID.map((k) => names.includes(D.svc[k].n));
const build = (text, o) => { const p = pcsOf(text); return E.buildRoute(p.from, p.to, p.pcs, o); };
const good = (text, turns, o, why) => { const r = build(text, o), t = r ? r.turns.map((x) => x.at + '〜' + x.to + '/' + x.law.slice(-1)).join(',') : null;
  ok(r && !r.gray && t === turns, `できるはず: ${text} [${turns}] ${why || ''} → ${r ? 'gray=' + r.gray + ' [' + t + ']' : 'できない'}`); return r; };
const bad = (text, o, why) => { const r = build(text, o); ok(!r, `できないはず: ${text} ${why || ''} → ${r && r.stops.map((s) => s[0]).join('・')}`); };

if (PART.includes('1')) {
  /* ---- 東神奈川〜横浜 ---- */
  // 横浜線は東神奈川に停まり、湘南新宿ライン・横須賀線・東海道線は通過する → 横浜まで行って乗りかえてよい(160条の4)
  good('八王子 橋本 東神奈川 鶴見 武蔵小杉 品川 代々木 新宿 池袋 赤羽 南浦和 大宮 倉賀野 高麗川 拝島 北八王子', '東神奈川〜横浜/4', null, '八王子→横浜→湘南新宿→倉賀野→八高線→北八王子');
  good('与野 南浦和 赤羽 尾久 日暮里 秋葉原 神田 東京 品川 川崎 鶴見 東神奈川 橋本 八王子 拝島 高麗川 川越 大宮 さいたま新都心', '東神奈川〜横浜/4', null, '与野→浦和→上野東京ライン→横浜→八王子→高麗川→大宮→さいたま新都心');
  { const r = build('川崎 鶴見 東神奈川 大口', { banned: banOf(['京浜東北線']) }); ok(r && r.stops.some((x) => x[0] === '横浜' && /160条の4/.test(x[2] || '')) && r.km === 11 && r.legs[1][5].st.slice(0, 3).join() === '横浜,東神奈川,大口', '横浜で折り返す注意が出て、折り返しの分は距離に入らない ' + (r && r.km)); }
  good('川崎 鶴見 東神奈川 大口', '', null, '京浜東北線も横浜線も東神奈川に停まるので、東神奈川で乗りかえる');
  good('川崎 鶴見 東神奈川 大口', '東神奈川〜横浜/4', { banned: banOf(['京浜東北線']) }, '東海道線は東神奈川を通過する');
  // 東神奈川が出発駅・到着駅のとき、160条の4は使えない
  bad('川崎 鶴見 東神奈川', { banned: banOf(['京浜東北線']) }, '東海道線で横浜まで行って東神奈川へ戻る(東神奈川が到着駅)');
  bad('東神奈川 鶴見 川崎', { banned: banOf(['京浜東北線']) }, '東神奈川から横浜へ出て東海道線(東神奈川が出発駅)');
  good('大口 東神奈川 横浜', '', null); good('横浜 東神奈川 鶴見', '', null);
  // 東神奈川を通りすぎて、横浜から戻ってくるのは重複
  bad('大口 橋本 八王子 立川 府中本町 武蔵小杉 尻手 川崎 鶴見 東神奈川 横浜 東神奈川', null, '到着駅を通りすぎて戻る');
  // 横浜から東神奈川を通って、最後に東神奈川へ着く(6の字)。160条の4の区間ではない
  { const t = '横浜 東神奈川 鶴見 川崎 尻手 武蔵小杉 府中本町 立川 八王子 橋本 東神奈川'; for (const o of [null, { gray: true }]) { const r = good(t, '', o, '東海道線で東神奈川を通りすぎて、戻ってくる(PASS_END)'); ok(r && r.pass && r.lines[0] !== '京浜東北線' && r.lines[0] !== '横浜線', 'はじめの列車は東神奈川に停まらない ' + (r && r.lines)); }
    const o = { banned: banOf(['東海道線', '横須賀線', '湘南新宿ライン', '宇都宮線', '高崎線']) }; bad(t, o, '東神奈川に停まる列車だけなら6の字'); const r = build(t, Object.assign({ gray: true }, o)); ok(r && r.gray && !r.pass, '6の字は gray:true のときだけ、グレーで出る'); }
  { const t = '横浜 東神奈川 橋本 八王子 立川 府中本町 武蔵小杉 尻手 川崎 鶴見 東神奈川'; bad(t, null, '6の字(逆まわり)'); const r = build(t, { gray: true }); ok(r && r.gray, '6の字(逆まわり)'); }
  bad('横浜 東神奈川 鶴見 川崎 尻手 武蔵小杉 府中本町 立川 八王子 橋本 東神奈川 横浜', { gray: true }, '出発駅にも戻る(グレーでもない)');
  bad('川崎 鶴見 東神奈川 横浜 東神奈川', { gray: true }, '横浜まで行って、同じ線路をもどるだけ'); bad('大口 橋本 八王子 立川 府中本町 武蔵小杉 尻手 川崎 鶴見 東神奈川 横浜 東神奈川', { gray: true }, '同じ線路をもどるだけ');
  // PASS_END は東神奈川だけ。ほかの駅は、通りすぎただけでもグレー
  { const t = '東京 神田 秋葉原 日暮里 田端 池袋 新宿 代々木 御茶ノ水 神田'; bad(t, null, '神田は、宇都宮線で通りすぎただけでもグレー'); const r = build(t, { gray: true }); ok(r && r.gray, '神田の6の字はグレー'); }

  /* ---- 鶴見・新子安・東神奈川 と 新川崎・西大井・南武線方面(160条の2 (7)) ---- */
  good('大井町 川崎 鶴見 武蔵小杉 西大井', '鶴見〜横浜/2', null, '大井町→京浜東北→横浜→横須賀線→西大井');
  bad('大井町 川崎 鶴見 武蔵小杉 西大井 品川', null, '西大井より先(品川方面)は対象外');
  bad('大井町 川崎 鶴見 武蔵小杉 西大井 品川 高輪ゲートウェイ', null, '西大井より先(品川方面)は対象外');
  good('東神奈川 鶴見 新川崎', '東神奈川〜横浜/2'); good('新子安 鶴見 新川崎', '新子安〜横浜/2'); good('鶴見 新川崎', '鶴見〜横浜/2'); good('新川崎 鶴見 新子安', '新子安〜横浜/2');
  good('国道 鶴見 武蔵小杉 武蔵中原', '鶴見〜横浜/2', null, '国道以遠と武蔵小杉以遠(武蔵中原方面)');
  good('尻手 川崎 鶴見 武蔵小杉', '鶴見〜横浜/2', null, '川崎以遠と武蔵小杉');
  bad('尻手 川崎 鶴見 武蔵小杉 向河原 尻手', null, '尻手を2回通る');
  good('大口 東神奈川 鶴見 新川崎', '東神奈川〜横浜/4', null, '大口以遠。どちらの条文でもよい');
  good('橋本 東神奈川 鶴見 武蔵小杉 品川 高輪ゲートウェイ', '東神奈川〜横浜/4', null, '西大井より先でも、横浜線からなら160条の4で行ける');
  bad('新子安 鶴見 武蔵小杉 品川', null, '新子安から西大井より先へ');

  /* ---- 羽沢横浜国大(160条の2 (4)(5)(6)) ---- */
  good('保土ケ谷 横浜 東神奈川 鶴見 羽沢横浜国大', '鶴見〜武蔵小杉/2'); good('新川崎 鶴見 羽沢横浜国大', '新川崎〜武蔵小杉/2');
  good('川崎 鶴見 羽沢横浜国大', '鶴見〜横浜/2,鶴見〜武蔵小杉/2', null, '横浜と武蔵小杉で2回折り返す'); good('武蔵小杉 鶴見 羽沢横浜国大', '', null, '相鉄直通にそのまま乗る');
  good('新子安 鶴見 羽沢横浜国大', '新子安〜横浜/2,鶴見〜武蔵小杉/2');
  good('大口 東神奈川 鶴見 羽沢横浜国大', '東神奈川〜横浜/4,鶴見〜武蔵小杉/2');

  /* ---- 日暮里・上野・東京(160条の2 (1)(2)) ---- */
  good('赤羽 尾久 日暮里 三河島', '日暮里〜上野/2', null, '宇都宮線で上野まで行って常磐線'); good('西日暮里 日暮里 三河島', '', null, '日暮里で乗りかえられる');
  good('尾久 日暮里', '日暮里〜上野/2'); good('尾久 日暮里 西日暮里', '日暮里〜上野/2'); good('尾久 日暮里 鶯谷', '鶯谷〜上野/2'); good('尾久 日暮里 三河島', '日暮里〜上野/2'); good('尾久 日暮里 御徒町', '', null, '上野で乗りかえるだけ');
  /* ---- 品川〜大崎(160条の2 (3)) ---- */
  good('武蔵小杉 品川 高輪ゲートウェイ', '', null, '横須賀線は品川に停まる'); good('武蔵小杉 品川 高輪ゲートウェイ', '品川〜大崎/2', { banned: banOf(['横須賀線']) }, '湘南新宿ラインで大崎まで行って戻る');
  bad('武蔵小杉 品川 大井町', { banned: banOf(['横須賀線']) }, '大井町方面へは使えない'); bad('品川 川崎 尻手 武蔵小杉 品川 大崎', null, '品川を2回通る(湘南新宿ラインも品川を通ったと数える)');
  /* ---- 神田・代々木・倉賀野(160条の4) ---- */
  good('御茶ノ水 神田 秋葉原', '', null, '両方の列車が神田に停まる'); good('御茶ノ水 神田 秋葉原 上野', '神田〜東京/4', { banned: banOf(['山手線', '京浜東北線']) }, '宇都宮線・高崎線は神田を通過する');
  good('千駄ケ谷 代々木 原宿', '', null); good('千駄ケ谷 代々木 渋谷', '代々木〜新宿/4', { banned: banOf(['山手線']) }, '埼京線は代々木を通過する'); bad('代々木 渋谷', { banned: banOf(['山手線']) }, '代々木が出発駅');
  good('新町 倉賀野 北藤岡', '', null, 'どちらも倉賀野に停まるので、高崎まで行くのは対象外');
  /* ---- 武蔵白石〜安善(160条の2 (8)) ---- */
  good('浜川崎 武蔵白石 大川', '武蔵白石〜安善/2'); good('武蔵白石 大川', '武蔵白石〜安善/2'); good('安善 武蔵白石 大川', '', null, '大川行きにそのまま乗る');
  /* ---- 別の道として数える線(69条は運賃の計算の決まり) ---- */
  good('大崎 品川 西大井 武蔵小杉', '', null); good('大口 橋本 八王子 立川 府中本町 武蔵小杉 新川崎 鶴見 川崎 品川', '鶴見〜横浜/2');
  good('大井町 川崎 尻手 武蔵小杉 西大井', '', null, '大井町まわりと西大井まわりは別の道'); good('蕨 南浦和 武蔵浦和 赤羽', '', null, '埼京線と京浜東北線は別の道');
  // 地方交通線は、旅規の別表第1号にある線だけ。相模線・鶴見線・五日市線などは幹線
  { const L = ['日光線', '烏山線', '水郡線', '大糸線', '小海線', '八高線', '吾妻線', '鹿島線', '久留里線', '東金線']; ok(D.segs.every((s) => !!s.trunk === !L.includes(s.line)), '地方交通線の区分 ' + D.segs.filter((s) => !!s.trunk === L.includes(s.line)).map((s) => s.line)); L.forEach((n) => ok(D.segs.some((s) => s.line === n), n + 'が無い')); }
  // 新前橋〜高崎・塩尻〜松本(160条の4): いまの普通列車はどれも停まるので、乗りかえるだけ。通過する列車があるときだけ折り返せる
  good('群馬総社 新前橋 前橋', '', null, '新前橋で乗りかえる'); good('みどり湖 塩尻 小野', '', null, '塩尻で乗りかえる');
  { const D2 = JSON.parse(JSON.stringify(D)), at = (n) => { D2.segs.forEach((s) => { const k = s.st.findIndex((x) => x[0] === n); if (k >= 0) s.svc.forEach((v) => { if (v[2] <= k && k <= v[3]) { const q = D2.svc[v[0]]; if (!(q.skip = q.skip || []).includes(n)) q.skip.push(n); } }); }); }; { const s = D2.segs.find((x) => x.id === 'shinonoi1'); ['chuo_t2', 'chuo_f'].forEach((k) => { if (!s.svc.some((v) => v[0] === k)) s.svc.push([k, 1, 0, s.st.length - 1]); }); } at('新前橋'); at('塩尻'); // 全部の列車が通過することにしてみる
    const E2 = require(path.join(__dirname, '..', 'engine.js')).create(D2), g2 = (text) => { const p = pcsOf(text), r = E2.buildRoute(p.from, p.to, p.pcs); return r ? r.turns.map((x) => x.at + '〜' + x.to).join() : null; };
    ok(/^新前橋〜/.test(g2('群馬総社 新前橋 前橋')), '新前橋を通過する列車なら、高崎方面で折り返せる ' + g2('群馬総社 新前橋 前橋')); ok(/^塩尻〜/.test(g2('みどり湖 塩尻 小野')), '塩尻を通過する列車なら、松本方面で折り返せる ' + g2('みどり湖 塩尻 小野')); ok(g2('井野 新前橋 前橋') !== null && !/〜/.test(g2('井野 新前橋 前橋')), '高崎方面から前橋方面へは、折り返しではない'); }
  // 宝積寺〜宇都宮は、近郊区間の選択乗車では使えない(160条の4 2項に無い)
  ok(!R.TURNS.some((x) => x.at === '宝積寺' || (x.go || []).includes('宇都宮')), '宝積寺〜宇都宮の特例は使わない');
  // 一周・ICカード
  ok(!!build('神田 御茶ノ水 秋葉原 神田') && build('神田 御茶ノ水 秋葉原 神田').loop, '神田の一周');
  { const c = { start: '05:00', end: '23:00', want: [], avoid: [], len: 1, xfer: 10, xmin: 10, meal: false, rare: true, mustLine: [], noLine: [], mustSt: [], noSt: [], prev: 0 };
    ok(E.find(Object.assign({ from: '横浜', to: '東神奈川', ic: true, gray: true }, c), []).routes.every((r) => !r.gray), 'Suicaでは6の字を出さない');
    const g = E.find(Object.assign({ from: '横浜', to: '東神奈川', ic: false, gray: true }, c), []).routes; ok(g.some((r) => r.gray) && g.some((r) => !r.gray), '紙のきっぷ・グレーありなら、両方出す');
    ok(E.find(Object.assign({ from: '横浜', to: '東神奈川', ic: false }, c), []).routes.every((r) => !r.gray), 'グレーのスイッチを入れないと6の字を出さない');
    [true, false].forEach((ic) => ok(E.find(Object.assign({ from: '横浜', to: '東神奈川', ic }, c), []).routes.some((r) => r.pass), '東神奈川を通りすぎて戻る道が、ふつうに出る ic=' + ic));
    { const p = pcsOf('横浜 東神奈川 鶴見 川崎 尻手 武蔵小杉 府中本町 立川 八王子 橋本 東神奈川'), last = p.pcs[p.pcs.length - 1], s = E.steps('横浜', p.pcs.slice(0, -1), true); ok(s.ends.some((e) => e.n === '東神奈川' && e.pass && !e.gray), '自分で引く: Suicaでも東神奈川で終われる'); ok(s.cands.some((x) => x.to === '東神奈川' && !x.ok && /降りるだけならできる/.test(x.why)), '自分で引く: 東神奈川から先へは引けない'); ok(!E.steps('横浜', p.pcs, true).cands.length && last, '自分で引く: 着いたら終わり'); }
    ok(!E.find(Object.assign({ from: '神田', to: '神田', ic: true }, c), []).routes.length && E.find(Object.assign({ from: '神田', to: '神田', ic: false }, c), []).routes.length, '一周は紙のきっぷだけ'); }
}

/* ---- 別の書きかたの判定。駅の並び P と、使える系統(ban を除く)から、乗りつげるかを駅×系統の状態でしらべる ----
   特例は [分岐駅, 折り返せる駅の並び, 片側のとなり駅, もう片側のとなり駅, 条文]。となり駅の '' は「そこが出発駅・到着駅」、'駅!' は「その駅で終わり」 */
const SECT = [
  ['新前橋', '井野 高崎問屋町 高崎', '群馬総社', '前橋', 4], ['塩尻', '広丘 村井 平田 南松本 松本', 'みどり湖', '小野', 4],
  ['神田', '東京', '秋葉原', '御茶ノ水', 4], ['代々木', '新宿', '原宿', '千駄ケ谷', 4], ['倉賀野', '高崎', '新町', '北藤岡', 4], ['東神奈川', '横浜', '新子安', '大口', 4],
  ['日暮里', '鶯谷 上野 御徒町 秋葉原 神田 東京', '西日暮里 尾久', '三河島', 2], ['日暮里', '鶯谷 上野', '尾久!', '- 西日暮里 三河島', 2], ['鶯谷', '上野', '日暮里+尾久!', '-', 2],
  ['品川', '大崎', '西大井', '- 高輪ゲートウェイ', 2],
  ['鶴見', '新子安 東神奈川 横浜', '新川崎*', '- 川崎 国道', 2], ['新子安', '東神奈川 横浜', '鶴見+新川崎*', '-', 2], ['東神奈川', '横浜', '新子安+鶴見+新川崎*', '- 大口', 2],
  ['鶴見', '新川崎 武蔵小杉', '羽沢横浜国大', '新子安', 2], ['新川崎', '武蔵小杉', '鶴見+羽沢横浜国大', '-', 2], ['新子安', '東神奈川 横浜', '鶴見+羽沢横浜国大', '-', 2], ['東神奈川', '横浜', '新子安+鶴見+羽沢横浜国大', '- 大口', 2],
  ['鶴見', '=羽沢2回', '羽沢横浜国大', '- 川崎 国道', 2], ['武蔵白石', '安善', '大川', '- 浜川崎', 2]];
const side = (cond, s) => cond.split(' ').some((c) => { if (c === '-') return s.length === 1;
  const end = c.endsWith('!'), hk = c.endsWith('*'), q = c.replace(/[!*]$/, '').split('+'); if (!q.every((x, i) => s[i + 1] === x)) return false; if (end) return s.length === q.length + 1;
  if (hk) { const i = s.indexOf('西大井'); return i < 0 || i === s.length - 1; } return true; }); // 新川崎*: 西大井より先へ行かない
const hopSv = {}; D.segs.forEach((s) => s.st.forEach((x, h) => { if (!h) return; const v = s.svc.filter((e) => e[2] <= h - 1 && h - 1 < e[3]).map((e) => e[0]); hopSv[s.st[h - 1][0] + '|' + x[0]] = v; hopSv[x[0] + '|' + s.st[h - 1][0]] = v; }));
// 区間 area の中だけを動いて、列車 p(null: 分岐駅のホーム)で at に来た人が、must の駅で折り返して、列車 n(null: 分岐駅のホーム)に乗って at を出られるか
function roam(at, line, p, n, ban) { // line: at からの並び。どの駅で折り返してもよい
  const L = [at].concat(line), seen = new Set(), q = [[0, p, 0]]; // [場所, 乗っている列車, 向き(0:行き 1:帰り)]
  while (q.length) { const st = q.pop(), k = st.join(); if (seen.has(k)) continue; seen.add(k); const [i, v, back] = st;
    if (i === 0 && back && (v === n)) return true; if (i === 0 && back && n === null && v && !skips[v].has(at)) return true; if (i === 0 && back && v && !skips[v].has(at) && n && !skips[n].has(at)) return true;
    if (v && !skips[v].has(L[i])) q.push([i, null, back]); // 降りる
    if (v === null) { if (i > 0) q.push([i, null, 1]); // ここで折り返す
      for (const s of SID) if (!ban.has(s) && !skips[s].has(L[i])) q.push([i, s, back]); } // 乗る
    if (v) { const j = back ? i - 1 : i + 1; if (j >= 0 && j < L.length && hopSv[L[i] + '|' + L[j]].includes(v)) q.push([j, v, back]); } }
  return false; }
const roamMemo = new Map();
function bend(P, j, p, n, ban) { const X = P[j], on = new Set(P), b = P.slice(0, j + 1).reverse(), a = P.slice(j);
  return SECT.some(([at, go, c1, c2, law]) => { if (at !== X) return false; if (!((side(c1, b) && side(c2, a)) || (side(c2, b) && side(c1, a)))) return false;
    if (law === 4 && !((p && skips[p].has(X)) || (n && skips[n].has(X)))) return false;
    const key = [at, go, p, n, [...ban].join()].join('/') + '/', test = (line) => { const kk = key + line.join(); let r = roamMemo.get(kk); if (r === undefined) { r = roam(at, line, p, n, ban); roamMemo.set(kk, r); } return r; };
    if (go === '=羽沢2回') { if (['新子安', '東神奈川', '横浜', '新川崎', '武蔵小杉'].some((x) => on.has(x))) return false; // 横浜で折り返し、鶴見を通って、武蔵小杉でもう一度折り返す
      return SID.concat(null).some((m) => (m === null || !ban.has(m)) && m && roam('鶴見', ['新子安', '東神奈川', '横浜'], side(c1, a) ? p : n, m, ban) && roam('鶴見', ['新川崎', '武蔵小杉'], m, side(c1, a) ? n : p, ban)); }
    const l = go.split(' '), cut = l.findIndex((x) => on.has(x)), line = cut < 0 ? l : l.slice(0, cut); return line.length > 0 && test(line); }); }
function indep(P, ban) { // P のとおりに乗りつげるか
  const H = P.length - 1, back = P.indexOf(P[H]), six = back > 0 && back < H; let cur = null; // six: 着く駅を前に通っている。東神奈川で、停まらずに通りすぎていて、ひとまわりしているときだけよい
  if (new Set(P).size !== P.length - (six ? 1 : 0) || (six && (P[H] !== '東神奈川' || P[H - 1] === P[back + 1]))) return false;
  for (let h = 0; h < H; h++) { const run = hopSv[P[h] + '|' + P[h + 1]].filter((v) => !ban.has(v) && !(six && (h === back - 1 || h === back) && !skips[v].has(P[H]))), next = run.filter((v) => (h ? cur.some((p) => p === v || (!skips[p].has(P[h]) && !skips[v].has(P[h])) || bend(P, h, p, v, ban)) : !skips[v].has(P[0]) || bend(P, 0, null, v, ban)));
    if (!next.length) return false; cur = next; }
  return cur.some((p) => !skips[p].has(P[H]) || bend(P, H, p, null, ban)); }

const N2 = {}; D.segs.forEach((s, i) => { const a = s.st[0][0], b = s.st[s.st.length - 1][0]; (N2[a] = N2[a] || []).push([i, 1]); (N2[b] = N2[b] || []).push([i, 0]); });
// from から maxKm までの、同じ駅を2回通らない道すじを全部(辺の途中の駅でも終われる)。一度通った東神奈川にもどって終わるものも出す。far: そこから先は見なくてよいなら真
function allPaths(from, maxKm, each, far) { const P = [from], on = new Set(P), pcs = [];
  const go = (i, i0, d, km) => { const st = D.segs[i].st; let k = i0, n = 0; const pc = [i, i0, i0]; pcs.push(pc);
    for (;;) { k += d; if (k < 0 || k >= st.length) break; const q = km + Math.abs(st[k][1] - st[i0][1]); if (q > maxKm) break; if (on.has(st[k][0])) { if (st[k][0] === '東神奈川' && from !== '東神奈川' && P[P.length - 2] !== '東神奈川') { P.push('東神奈川'); pc[2] = k; each(P, pcs, q); P.pop(); } break; } P.push(st[k][0]); on.add(st[k][0]); n++; pc[2] = k; each(P, pcs, q);
      if (k === 0 || k === st.length - 1) { if (!far || !far(P, st[k][0], q)) for (const [s2, up] of N2[st[k][0]]) if (s2 !== i) go(s2, up ? 0 : D.segs[s2].st.length - 1, up ? 1 : -1, q); break; } }
    pcs.pop(); while (n--) on.delete(P.pop()); };
  if (N2[from]) N2[from].forEach(([s, up]) => go(s, up ? 0 : D.segs[s].st.length - 1, up ? 1 : -1, 0));
  else { const i = D.segs.findIndex((s) => s.st.some((x) => x[0] === from)), k = D.segs[i].st.findIndex((x) => x[0] === from); go(i, k, 1, 0); go(i, k, -1, 0); } }

if (PART.includes('2')) {
  const BANS = [[], ['京浜東北線'], ['横須賀線'], ['山手線', '京浜東北線'], ['東海道線', '湘南新宿ライン']];
  const FROM = QUICK ? ['横浜', '東神奈川', '新子安'] : ['横浜', '東神奈川', '新子安', '大口', '鶴見', '川崎', '国道', '新川崎', '武蔵小杉', '西大井', '大井町', '品川', '大崎', '高輪ゲートウェイ', '羽沢横浜国大', '保土ケ谷', '東京', '神田', '秋葉原', '御茶ノ水', '上野', '鶯谷', '日暮里', '西日暮里', '尾久', '三河島', '赤羽', '代々木', '新宿', '千駄ケ谷', '原宿', '倉賀野', '高崎', '新町', '北藤岡', '武蔵白石', '安善', '大川', '浜川崎'];
  let n = 0, diff = 0, okN = 0;
  for (const f of FROM.filter((_, k) => mine(k))) for (const bl of BANS) { const banned = banOf(bl), ban = new Set(SID.filter((_, i) => banned[i])), o = { banned }; // 近い範囲は全部。遠いものは飛び飛びに
    allPaths(f, QUICK ? 45 : 62, (P, pcs, km) => { if (km > 30 && (n * 7919) % 11) { n++; return; } n++; const a = !!E.buildRoute(f, P[P.length - 1], pcs.map((p) => p.slice()), o), b = indep(P, ban); if (a && b) okN++;
      if (a !== b) { diff++; if (diff <= 15) log.push(`NG 判定がちがう engine=${a} indep=${b} 除外[${bl}] ${P.join('・')}`); } }); }
  // 東神奈川を通ってから、ぐるっと回って東神奈川へもどる道(いちばん短くても90kmほど)。もどれる見こみのない枝は切る
  const km0 = { 東神奈川: 0 }; for (let ch = true; ch;) { ch = false; D.segs.forEach((s) => s.st.forEach((x, h) => { if (!h) return; const a = s.st[h - 1], w = x[1] - a[1]; [[a[0], x[0]], [x[0], a[0]]].forEach(([u, v]) => { if (km0[u] !== undefined && !(km0[v] <= km0[u] + w + 1e-9)) { km0[v] = km0[u] + w; ch = true; } }); })); }
  const LIM = QUICK ? 115 : 150; let m = 0, okM = 0;
  for (const f of ['横浜', '桜木町', '保土ケ谷', '大船', '大口', '菊名', '新子安', '鶴見', '川崎', '新川崎', '尻手', '品川', '国道', '東京'].filter((_, k) => mine(k))) for (const bl of BANS.concat([['東海道線', '横須賀線', '湘南新宿ライン', '宇都宮線', '高崎線']])) { const banned = banOf(bl), ban = new Set(SID.filter((_, i) => banned[i])); let c = 0;
    allPaths(f, LIM, (P, pcs) => { const H = P.length - 1; if (P[H] !== '東神奈川' || P.indexOf('東神奈川') === H || c++ % 5) return; m++; const r = E.buildRoute(f, P[H], pcs.map((p) => p.slice()), { banned, gray: true }), a = !!r && r.pass, a2 = !!E.buildRoute(f, P[H], pcs.map((p) => p.slice()), { banned }), b = indep(P, ban); if (a && b) okM++;
      if (a !== b || a2 !== b || (r && r.gray === r.pass)) { diff++; if (diff <= 15) log.push(`NG もどる道の判定がちがう engine=${a}/${a2} indep=${b} 除外[${bl}] ${P.join('・')}`); } },
      (P, at, q) => q + km0[at] > LIM || (!P.includes('東神奈川') && q > 35)); }
  console.log(`2) 東神奈川へもどる道 ${m} 本(うち、ふつうに出すもの ${okM} 本)もくらべた`); ok(okM > 0 || SH[1] > 1, 'もどる道が1本もない');
  ok(!diff, `2つの判定がちがう道すじが ${diff} 本`); console.log(`2) 道すじ ${n} 本(うち乗れるもの ${okN} 本)を2つの判定でくらべた。ちがい ${diff}`);
}

if (PART.includes('3')) {
  const C = { start: '06:00', end: '22:00', want: [], avoid: [], len: 1, xfer: 10, xmin: 10, meal: false, rare: true, mustLine: [], noLine: [], mustSt: [], noSt: [], ic: true, prev: 0 };
  const S = Object.keys(D.st), km1 = {}; D.segs.forEach((s) => s.st.forEach((x, h) => { if (h) km1[s.st[h - 1][0] + '|' + x[0]] = km1[x[0] + '|' + s.st[h - 1][0]] = Math.round((x[1] - s.st[h - 1][1]) * 10); }));
  let nr = 0, nt = 0, nb = 0;
  // ルート r を、乗った駅の並びにもどして確かめる
  function audit(r, tag, mk) { nr++; const at = `${tag} ${r.id}`, legs = r.legs.map((l) => l[5].st);
    ok(Math.abs(r.hopSt.slice(1).reduce((a, x, i) => a + km1[r.hopSt[i] + '|' + x], 0) / 10 - r.km) < 0.06, at + ' 距離が合わない');
    ok(legs[0][0] === r.from && legs[legs.length - 1].slice(-1)[0] === r.to, at + ' 出発駅・到着駅がちがう');
    legs.forEach((q, i) => { ok(r.stops[i + 1][0] === q[q.length - 1] && q[0] === r.stops[i][0], `${at} ${i + 1}本目の乗り降りの駅がちがう ${q[0]}…${q[q.length - 1]}`); if (i) ok(legs[i - 1][legs[i - 1].length - 1] === q[0], at + ' 降りた駅と乗る駅がちがう');
      const fits = SID.filter((v) => D.svc[v].n === r.legs[i][0] && !skips[v].has(q[0]) && !skips[v].has(q[q.length - 1]) && q.every((x, k) => !k || (hopSv[q[k - 1] + '|' + x] || []).includes(v))); ok(fits.length, `${at} ${r.legs[i][0]}は ${q[0]}→${q[q.length - 1]} を走れない・停まらない`); });
    if (mk) return;
    const P = r.hopSt, body = r.loop || r.gray || r.pass ? P.slice(0, -1) : P; ok(new Set(body).size === body.length, at + ' 同じ駅を2回通る');
    if (r.gray || r.pass) ok(P.indexOf(r.to) < P.length - 3 && P.indexOf(r.to) > 0, at + ' 6の字の形ではない');
    if (r.pass) { nb++; ok(r.to === '東神奈川' && !r.gray, at + ' pass は東神奈川だけ'); const thru = legs.filter((q) => q.indexOf(r.to) > 0 && q.indexOf(r.to) < q.length - 1); ok(thru.length === 1 && !['京浜東北線', '横浜線'].includes(r.legs[legs.indexOf(thru[0])][0]), at + ' 東神奈川に停まる列車で通りすぎている'); }
    // 実際に2回以上乗った線路の駅は、ぜんぶ特例の区間の中にあるか
    const ride = []; legs.forEach((q, i) => ride.push(...(i ? q.slice(1) : q))); const cnt = {}; ride.forEach((x) => { cnt[x] = (cnt[x] || 0) + 1; });
    const area = new Set(); r.turns.forEach((t) => { nt++; SECT.forEach(([a, go]) => { if (a === t.at) (go === '=羽沢2回' ? '新子安 東神奈川 横浜 新川崎 武蔵小杉' : go).split(' ').concat(a).forEach((x) => area.add(x)); }); ok(SECT.some((s) => s[0] === t.at), at + ' 知らない特例 ' + t.at); });
    Object.keys(cnt).forEach((x) => { if (cnt[x] > 1 && !(x === r.to && (r.loop || r.gray || r.pass))) ok(area.has(x), `${at} ${x}を${cnt[x]}回通る(特例の区間の外)`); if (cnt[x] > 1) return; });
    ok(r.turns.length > 0 === ride.length > P.length, at + ' 折り返しの注意がない');
    if (!r.loop && !r.gray) ok(indep(P, new Set()), at + ' 別の判定では乗れない');
    ok(ride.every((x) => r.passed.includes(x)), at + ' passed に入っていない駅を通る'); }
  let seed = 20261222 + SH[0] * 1000; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 0x80000000 * n); };
  const CORE = ['横浜', '東神奈川', '新子安', '大口', '鶴見', '川崎', '新川崎', '武蔵小杉', '西大井', '大井町', '品川', '大崎', '東京', '神田', '秋葉原', '上野', '鶯谷', '日暮里', '尾久', '三河島', '代々木', '新宿', '国道', '大川', '羽沢横浜国大', '倉賀野', '桜木町', '保土ケ谷'];
  const pairs = []; for (const a of CORE) for (const b of CORE) if (a !== b && E.ticket(a, b, true)) pairs.push([a, b]);
  const n1 = Math.ceil((QUICK ? 40 : 240) / SH[1]), budget = QUICK ? 150000 : 400000;
  for (let k = 0; k < n1; k++) { const p = k % 3 ? pairs[rnd(pairs.length)] : [S[rnd(S.length)], S[rnd(S.length)]]; if (p[0] === p[1] || !E.ticket(p[0], p[1], true)) continue;
    const o = Object.assign({}, C, { from: p[0], to: p[1], len: rnd(3), ic: rnd(3) > 0, gray: !rnd(2), fast: !rnd(4), xfer: 4 + rnd(8), noSt: rnd(3) ? [] : [CORE[rnd(CORE.length)]], noLine: rnd(4) ? [] : [['京浜東北線', '横須賀線', '山手線', '湘南新宿ライン'][rnd(4)]] });
    const tag = `${o.from}→${o.to} len${o.len}${o.ic ? ' IC' : ''}${o.gray ? ' グレー' : ''}${o.fast ? ' 速い' : ''}`, tk = E.ticket(o.from, o.to, o.ic).km;
    E.find(o, [], budget).routes.forEach((r) => { audit(r, tag); ok(!r.gray || (o.gray && !o.ic), tag + ' グレーを出す条件ではない'); if (r.gray && !o.noLine.length) ok(!indep(r.hopSt, new Set()), tag + ' グレーにしなくてよい ' + r.id); ok(r.km > tk, tag + ' いちばん短い道と同じ'); ok(!r.passed.some((x) => o.noSt.includes(x) && x !== o.from && x !== o.to), `${tag} 通らない駅 ${o.noSt} を通る`); ok(o.fast || r.legs.length - 1 <= o.xfer, tag + ' 乗りかえが多い'); ok(!r.lines.some((l) => o.noLine.includes(l)), tag + ' 乗らない路線に乗る');
      const again = E.routeById(r.id); ok(again && (again.gray === r.gray || (r.gray && again.pass && o.noLine.length)) && again.km === r.km, tag + ' idから開きなおせない'); }); }
  // 東神奈川を通りすぎて戻る道(PASS_END)を、いろいろな条件でさがして確かめる
  ['横浜', '桜木町', '保土ケ谷', '大船', '川崎', '品川', '東京', '川崎新町', '大口', '新子安', '鶴見'].filter((_, k) => mine(k)).forEach((a) => [{ len: 1 }, { len: 2 }, { len: 1, fast: true }, { len: 2, ic: false, gray: true }, { len: 1, noLine: ['東海道線'] }, { len: 2, xfer: 5 }].forEach((x) => { const o = Object.assign({}, C, { from: a, to: '東神奈川', keep: 16 }, x), tag = a + '→東神奈川 ' + JSON.stringify(x);
    E.find(o, [], budget).routes.forEach((r) => { audit(r, tag); ok(!r.gray || o.gray, tag + ' グレーを出す条件ではない'); ok(o.fast || r.legs.length - 1 <= o.xfer, tag + ' 乗りかえが多い'); ok(!r.lines.some((l) => o.noLine.includes(l)), tag + ' 乗らない路線に乗る'); }); }));
  // 末期モード(駅の重なりは見ない)でも、列車がその区間を走っていて、乗りつぎがつながっているか
  [['横浜', '東神奈川'], ['大口', '東神奈川'], ['東京', '神田'], ['新宿', '代々木'], ['川崎', '鶴見'], ['品川', '大崎']].filter((_, k) => mine(k)).forEach(([a, b]) => E.find(Object.assign({}, C, { from: a, to: b, mk: true, xfer: 7 }), [], 500000).routes.forEach((r) => { const same = r.mk && !E.buildRoute(r.from, r.to, r.pcs.map((p) => p.slice(0, 3))); audit(r, '末期 ' + a + '→' + b, !!same || r.mk); }));
  // さがした中でいちばん長いルートが、しらみつぶし(近い範囲)のいちばん長いルートと同じか
  for (const [a, b] of QUICK ? [['横浜', '東神奈川']] : [['横浜', '東神奈川'], ['新川崎', '東神奈川'], ['大口', '新子安'], ['川崎', '鶴見'], ['鶴見', '新川崎'], ['品川', '大崎'], ['日暮里', '尾久'], ['神田', '御茶ノ水'], ['秋葉原', '神田'], ['代々木', '新宿'], ['大井町', '西大井'], ['東京', '有楽町']].filter((_, k) => mine(k))) {
    const tk = E.ticket(a, b, true).km; let best = 0; allPaths(a, 100, (P, pcs, km) => { if (P[P.length - 1] !== b || km <= Math.max(best, tk + 0.05)) return; const r = E.buildRoute(a, b, pcs.map((p) => p.slice())); if (r && r.legs.length <= 13 && r.legs.reduce((s, l) => s + l[2], 0) + (r.legs.length - 1) * 5 <= 1080 && indep(P, new Set())) best = r.km; });
    const f = E.find(Object.assign({}, C, { from: a, to: b, len: 0, xfer: 12, xmin: 5, start: '05:00', end: '23:00' }), [], 1e9).routes, top = f.length ? f[0].km : 0; ok(Math.abs(top - best) < 0.06, `${a}→${b} 100km以内でいちばん長いのは ${best}km のはずが ${top}km`); }
  // ふつうの経路(券売機の「経路の組み合わせ」)が、どの駅のあいだでも見つかるか
  let np = 0; for (let k = 0; k < (QUICK ? 150 : 1200) / SH[1]; k++) { const a = S[rnd(S.length)], b = S[rnd(S.length)]; if (a === b) continue; const r = E.plain(a, b); np++; ok(!!r, `ふつうの経路がない ${a}→${b}`); if (r) audit(r, 'ふつう'); }
  console.log(`3) ルート ${nr} 本(折り返し ${nt} か所、東神奈川を通りすぎて戻るもの ${nb} 本、ふつうの経路 ${np} 組)を、乗った駅の並びにもどして確かめた`);
}
console.log(log.join('\n')); console.log(`${pass} ok, ${fail} NG`); process.exit(fail ? 1 : 0);
