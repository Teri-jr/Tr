/* 規則と判定コードの照らしあわせ。  node oomawari/tests/law-test.js  (全部の駅の組の運賃もくらべるときは FULL=1、分けるときは SHARD=i/n)
   「できる例」と「できない例」を、きまりごとに並べてある。出典のURLは rules.js の LAW と SOURCES.md */
'use strict';
const path = require('path');
const D = require(path.join(__dirname, '..', 'data.js')), R = require(path.join(__dirname, '..', 'rules.js'));
const E = require(path.join(__dirname, '..', 'engine.js')).create(D);
const SH = (process.env.SHARD || '0/1').split('/').map(Number), FULL = !!process.env.FULL;
let pass = 0, fail = 0; const log = [];
const ok = (c, m) => { if (c) pass++; else { fail++; if (log.length < 80) log.push('NG ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}（正しくは ${JSON.stringify(b)}）`);
/* 道すじの書きかた: 'A B C' = A から B を通って C へ。となりあう2つは同じ辺の中にあること */
function pcsOf(text) { const w = text.split(' '), pcs = [];
  for (let k = 0; k + 1 < w.length; k++) { const hit = D.segs.map((s, i) => [i, s.st.findIndex((x) => x[0] === w[k]), s.st.findIndex((x) => x[0] === w[k + 1])]).filter((h) => h[1] >= 0 && h[2] >= 0);
    if (hit.length !== 1) throw new Error(`道すじの書きかた: ${w[k]}→${w[k + 1]} の辺が ${hit.length} 個`);
    const h = hit[0], l = pcs[pcs.length - 1]; if (l && l[0] === h[0] && l[2] === h[1] && (l[2] > l[1]) === (h[2] > h[1])) l[2] = h[2]; else pcs.push(h); }
  return { from: w[0], to: w[w.length - 1], pcs }; }
const ids = Object.keys(D.svc), only = (...names) => ids.map((k) => !names.includes(k)), without = (...names) => ids.map((k) => names.includes(k)); // 使う系統・使わない系統
const build = (text, o) => { const p = pcsOf(text); return E.buildRoute(p.from, p.to, p.pcs, o); };
const why = (text, o) => { const p = pcsOf(text); return E.whyNot(p.from, p.to, p.pcs, o); };

/* ===== 1. 範囲(156条2号イ)と新幹線 ===== */
['熱海', '伊東', '来宮', '塩尻', '辰野', '松本', '白馬', '篠ノ井', '長野', '野辺山', '奥多摩', '武蔵五日市', '黒磯', '日光', '烏山', '浪江', '常陸大子', '常陸太田', '水上', '大前', '横川', '銚子', '成田空港', '鹿島神宮', '安房鴨川', '久留里', '羽沢横浜国大', '久里浜', '大川', '海芝浦', '扇町', '新横浜'].forEach((n) => ok(E.has(n), n + 'は範囲の中'));
['函南', '下曽我', '洗馬', '南小谷', '北長野', '信濃川上', '高久', '新白河', '桃内', '小高', '下野宮', '湯檜曽', '軽井沢', '本庄早稲田', '安中榛名', '鹿島サッカースタジアム'].forEach((n) => { ok(!E.has(n), n + 'は範囲の外(か、JRの列車が無い)'); eq(E.whyNot(n, '東京', []), n + 'は東京近郊区間の駅ではない', '範囲の外のわけ'); });
{ const area = (n) => E.has(n), t = (q) => R.ticketNg(Object.assign({ from: '東京', to: '神田', inArea: area }, q)).map((x) => x.k);
  eq(t({ stations: ['新横浜', '八王子'] }), [], '範囲の中だけ'); eq(t({ stations: ['新横浜', '三島'] }), ['area'], '範囲の外を通る');
  eq(t({ bullet: '東海道新幹線' }), ['bullet'], '東京〜熱海の新幹線は範囲に入らない'); eq(R.ticketNg({ from: '東京', to: '神田', bullet: '上越新幹線' })[0].why, '上越新幹線は東京近郊区間に入っていない', '新幹線のわけ'); }
ok(!D.express.some((x) => /新幹線/.test(x.n)) && !D.segs.some((s) => /新幹線/.test(s.line)), '新幹線の線・列車はデータに無い');

/* ===== 2. 同じ駅を2回通らない(案内1103)・折り返しの特例(160条の2・160条の4)・乗りかえ ===== */
eq(why('横浜 東神奈川 橋本 八王子 立川 府中本町 武蔵小杉 尻手 川崎 鶴見 新子安'), '', '横浜→新子安');
eq(why('赤羽 池袋 田端 赤羽'), '一周のきっぷは神田・秋葉原・御茶ノ水から', '赤羽の一周');
eq(why('神田 御茶ノ水 秋葉原 神田 東京'), '出発した神田にもどる', '一周したあと先へ行く');
eq(why('東京 神田 御茶ノ水 秋葉原 神田'), '神田を2回通る', '神田を2回');
eq(why('大崎 品川 西大井'), '', '大崎→西大井は品川を通る(160条の2(3)の書きかた)'); eq(why('川崎 品川 代々木 新宿'), '', '品川で山手線に乗りかえ');
ok(build('みどり湖 塩尻 小野') && !build('みどり湖 塩尻 小野').turns.length, '塩尻に停まる列車どうしなら、塩尻で乗りかえるだけ');
{ const r = build('群馬総社 新前橋 前橋'); ok(r && !r.turns.length, '新前橋に停まる列車どうし'); }
// 湘南新宿ラインの池袋〜赤羽は、大塚〜東十条を通る道には使わない(70条の2 1項1号)。埼京線なら別の道
{ const r = build('大塚 池袋 赤羽 川口'); ok(r && r.legs.every((l) => !/湘南新宿/.test(l[0])), '大塚を通ったあとは湘南新宿ラインで赤羽へ行かない'); ok(!build('大塚 池袋 赤羽 川口', { banned: without('saikyo', 'rinkai') }) || build('大塚 池袋 赤羽 川口', { banned: without('saikyo') }).legs.every((l) => !/湘南新宿/.test(l[0])), '埼京線が無ければ、湘南新宿ラインでは行けない');
  const q = build('新宿 池袋 赤羽 南浦和 大宮', { banned: only('shonan_y', 'shonan_t') }); ok(q && q.legs.length === 1 && q.legs[0][5].sv.startsWith('shonan'), '新宿から大宮方面へは、湘南新宿ライン1本'); }
// 停まらない駅では乗りかえられない
ok(!build('西荻窪 吉祥寺', { banned: only('chuo_r') }) && !!build('西荻窪 吉祥寺', { banned: only('chuo_l') }), '西荻窪は、土休日に中央線快速が停まらないので、各駅停車だけ');
ok(!build('新橋 浜松町', { banned: only('keihin') }) && !!build('新橋 浜松町', { banned: only('yamanote') }), '新橋は、快速の時間に京浜東北線が停まらないので、山手線だけ');

/* ===== 3. 有効期間(154条・155条・IC規則40条1項4号)と途中下車(156条2号) ===== */
{ const k = (q) => R.ticketNg(Object.assign({ from: '横浜', to: '東神奈川' }, q)).map((x) => x.k);
  eq(k({ ic: false, start: 420, end: 1439 }), [], '紙: その日のうち'); eq(k({ ic: false, start: 420, end: 1500 }), [], '紙: 0時をすぎても、そのまま乗りつづければ着駅まで'); eq(k({ ic: false, start: 1445, end: 1500 }), ['day'], '紙: 次の日に入る');
  eq(k({ ic: true, start: 420, end: 1440 }), [], 'Suica: その日のうち'); eq(k({ ic: true, start: 420, end: 1441 }), ['day'], 'Suica: 0時をすぎる');
  eq(k({ exits: [] }), [], '改札を出ない'); eq(k({ exits: ['大宮'] }), ['exit'], '途中で改札を出る'); eq(R.ticketNg({ from: '横浜', to: '東神奈川', exits: ['大宮'] })[0].why, '大宮で改札を出ると、大回りはそこで終わる', '途中下車のわけ');
  R.ticketNg({ ic: true, from: '辰野', to: '辰野', loop: true, six: true, noIc: () => true, end: 1500, start: 1450, exits: ['千葉'], bullet: '東北新幹線', inArea: () => false }).forEach((x) => ok(/^https:\/\/www\.jreast\.co\.jp\//.test(x.url) && x.law && x.why.length <= 30, 'わけは短く、出典がある: ' + x.why)); }

/* ===== 4. 紙のきっぷとSuica(IC規則23条・40条1項2号) ===== */
eq(E.ticket('神田', '神田', false).fare, 160, '一周の紙のきっぷ'); eq(why('神田 御茶ノ水 秋葉原 神田', { ic: false }), '', '一周は紙ならできる'); eq(why('神田 御茶ノ水 秋葉原 神田', { ic: true }), '一周はSuicaでは乗れない', '一周はSuicaではできない'); eq(E.ticket('横浜', '横浜', false), null, '横浜の一周のきっぷは無い');
{ const six = '東京 神田 秋葉原 日暮里 田端 池袋 新宿 代々木 御茶ノ水 神田'; eq(why(six), '神田を2回通る', '6の字'); eq(why(six, { gray: true }), '', '6の字(グレー・紙)'); eq(why(six, { gray: true, ic: true }), '神田を2回通るので、Suicaでは乗れない', '6の字はSuicaではできない'); }
eq(E.ticket('横浜', '辰野', true), null, '辰野はSuicaで降りられない'); ok(E.ticket('横浜', '辰野', false).fare > 0, '辰野は紙のきっぷなら'); eq(why('みどり湖 塩尻 小野', { ic: true }), '小野はSuicaで乗り降りできない', 'Suicaで降りられない駅');
['松本', '塩尻', '岡谷', '小淵沢', '野辺山', '清里', '信濃大町', '白馬', '長野', '水上', '中之条', '長野原草津口', '横川', '黒磯', '日光', '宝積寺', '浪江', '常陸大子', '常陸太田', '上菅谷', '常陸大宮', '鹿島神宮', '成田空港', '銚子', '木更津', '伊東'].forEach((n) => ok(!E.noIc(n), n + 'はSuicaで乗り降りできる'));
['辰野', '小野', '川岸', '信濃川島', '烏山', '大金', '久留里', '横田', '大前', '神城', '袋田', '甲斐大泉'].forEach((n) => ok(E.noIc(n), n + 'はSuicaで乗り降りできない'));
ok(E.dests('横浜', true).every((d) => !E.noIc(d.n)) && E.dests('横浜', false).some((d) => E.noIc(d.n)), '到着駅の候補: Suicaのときは降りられる駅だけ');

/* ===== 5. 運賃(77条・79条・86条・87条・IC規則35条) ===== */
[['横浜', '東神奈川', 160, 155], ['東京', '品川', 210, 209], ['東京', '横浜', 530, 528], ['東京', '熱海', 2090, 2090], ['東京', '高崎', 2090, 2090], ['新宿', '八王子', 620, 616], ['新宿', '高尾', 720, 715], ['渋谷', '横浜', 440, 440], ['渋谷', '桜木町', 620, 616], ['渋谷', '鶴見', 440, 440], ['東京', '西船橋', 350, 341], ['品川', '横浜', 350, 341], ['品川', '保土ケ谷', 440, 440], ['新宿', '相模湖', 1040, 1034]].forEach(([a, b, p, i]) => { const x = E.ticket(a, b, false).fare, y = E.ticket(b, a, true).fare; eq(x, p, `${a}→${b} 紙`); eq(y, i, `${b}→${a} Suica`); }); // 渋谷→桜木町・品川→保土ケ谷は、特定区間運賃の組の先の駅なので、ふつうの運賃
eq(D.special.length, 29, '特定区間運賃の組の数');
// 遠回りしても、運賃は変わらない
{ const r = build('横浜 東神奈川 鶴見 川崎 尻手 武蔵小杉 府中本町 立川 八王子 橋本 大口'); ok(r && r.km > 80 && E.ticket('横浜', '大口', true).km < 5 && E.ticket('横浜', '大口', true).fare === 199, '遠回りしても、運賃はいちばん短い道の分'); }

/* 全部の駅の組の運賃を、engine.js とは別の作りかたで計算してくらべる。地方交通線に続けて乗る分ごとに 換算キロ=営業キロ×1.1(0.1kmに四捨五入) として、
   運賃がいちばん安い道をさがす。ふだんは出発駅を25駅おきに、FULL=1 なら全部 */
{ const names = E.stations.map((s) => s.n), id = {}, N = names.length, nb = names.map(() => []); names.forEach((n, i) => { id[n] = i; });
  D.segs.forEach((s) => { for (let i = 0; i + 1 < s.st.length; i++) { const a = id[s.st[i][0]], b = id[s.st[i + 1][0]], k = Math.round((s.st[i + 1][1] - s.st[i][1]) * 10); nb[a].push([b, k, s.trunk]); nb[b].push([a, k, s.trunk]); } });
  const labels = (src) => { const L = names.map(() => []), q = [[0, src, 0, 0, 0, 1, 1]]; // [重み, 駅, 決まった運賃計算キロ, いまの地方交通線の営業キロ, 営業キロ, 幹線だけ, 地方交通線だけ](キロは0.1km単位)
    const push = (x) => { q.push(x); let i = q.length - 1; while (i) { const p = (i - 1) >> 1; if (q[p][0] <= q[i][0]) break; [q[p], q[i]] = [q[i], q[p]]; i = p; } }, pop = () => { const t = q[0], l = q.pop(); if (q.length) { q[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < q.length && q[a][0] < q[m][0]) m = a; if (b < q.length && q[b][0] < q[m][0]) m = b; if (m === i) break; [q[m], q[i]] = [q[i], q[m]]; i = m; } } return t; };
    while (q.length) { const [p, u, f, r, e, t, l] = pop(), S = L[u]; if (S.length >= 12 || S.some((x) => x.p <= p + 0.01 && x.e <= e && x.t >= t && x.l >= l && (x.r > 0) === (r > 0))) continue; S.push({ p, e, t, l, r, k: f + Math.round(r * 1.1) });
      for (const [v, k, tr] of nb[u]) { const f2 = tr ? f + Math.round(r * 1.1) + k : f, r2 = tr ? 0 : r + k; push([f2 + r2 * 1.1, v, f2, r2, e + k, t && tr ? 1 : 0, e === 0 ? (tr ? 0 : 1) : (l && !tr ? 1 : 0)]); } }
    return L; };
  const up = (x) => Math.ceil(x / 10 - 1e-9), look = (t, k) => { for (const r of t) if (k <= r[0]) return r[1]; return null; }, F = D.fares;
  const best = (L, ic) => L.reduce((m, o) => { const A = ic ? F.ic : F.paper, B = ic ? F.localIc : F.localPaper, f = o.t ? look(A, up(o.e)) : o.l || up(o.e) <= 10 ? look(B, up(o.e)) : look(A, up(o.k)); return f != null && (m == null || f < m) ? f : m; }, null), minE = (L) => Math.min(...L.map((o) => o.e));
  const ZN = D.zones.map((z) => ({ n: z.n, s: new Set(z.st), L: labels(id[z.at]), lo: z.lo * 10, hi: z.hi * 10 })), SP = {}; D.special.forEach((x) => { SP[x[0] + x[1]] = SP[x[1] + x[0]] = x; }); let bad = 0, n = 0;
  for (let i = SH[0]; i < N; i += SH[1]) { if (!FULL && i % 25) continue; const L = labels(i), a = names[i]; for (let j = 0; j < N; j++) { if (i === j) continue; const b = names[j]; for (const ic of [false, true]) { const g = E.ticket(a, b, ic); if (!g) { if (!(ic && (E.noIc(a) || E.noIc(b)))) bad++; continue; } n++;
    let o = SP[a + b] ? SP[a + b][ic ? 3 : 2] : null; if (o == null) for (const z of ZN) { if (z.s.has(a) === z.s.has(b)) continue; const k = z.s.has(a) ? j : i, e = minE(z.L[k]); if (e > z.lo && e <= z.hi) { o = best(z.L[k], ic); break; } } if (o == null) o = best(L[j], ic);
    if (g.fare !== o && bad++ < 5) log.push(`NG 運賃 ${a}→${b}${ic ? ' Suica' : ''} ${g.fare}円（正しくは ${o}円）`); } } }
  ok(!bad, `運賃がちがう組が ${bad} 組`); console.log(`運賃 ${n} 組を、別の計算とくらべた。ちがい ${bad}`); }
// 86条・87条: 中心の駅からの距離で計算するところ
[['御茶ノ水', '熱海', 2090], ['池袋', '熱海', 2090], ['品川', '高崎', 2090]].forEach(([a, b, f]) => eq(E.ticket(a, b, false).fare, f, `${a}→${b} は東京駅からの距離(101〜200km)`)); eq(E.ticket('品川', '小田原', false).fare, E.ticket('大井町', '小田原', false).fare > 0 ? 1410 : 0, '品川→小田原は、東京駅から100kmまでなので、品川からの距離');

/* ===== 6. グリーン車(58条4項・130条1項2号ハ) ===== */
const gu = (text, o) => { const r = build(text, o); if (!r) throw new Error('道がない ' + text); return E.greenUnits(r).map((u) => u.a + '〜' + u.b); };
[[1, 750, 1010], [50, 750, 1010], [50.1, 1000, 1260], [100, 1000, 1260], [100.1, 1550, 1810], [300, 1550, 1810]].forEach(([k, s, p]) => { eq(E.greenFee(k, true), s, `グリーン料金 ${k}km Suica`); eq(E.greenFee(k, false), p, `グリーン料金 ${k}km 紙`); });
// [乗りつぐ駅, 前の駅, 次の駅]。1枚で乗れないもの(58条4項2〜16号)
[['品川', '高輪ゲートウェイ', '大崎'], ['赤羽', '東十条', '尾久'], ['鶴見', '川崎', '新川崎'], ['品川', '西大井', '大井町'], ['大宮', '土呂', '宮原'], ['千葉', '東千葉', '本千葉'], ['蘇我', '鎌取', '浜野'], ['佐倉', '酒々井', '南酒々井'], ['日暮里', '三河島', '尾久'], ['新宿', '新大久保', '大久保'], ['立川', '日野', '西立川']].forEach(([a, x, y]) => { ok(R.greenCut([a, x], [a, y]), `${x}→${a}→${y} は別のグリーン券`); ok(R.greenCut([a, y], [a, x]), `${y}→${a}→${x} は別のグリーン券`); });
[[['横浜', '東神奈川', '新子安', '鶴見', '川崎'], ['横浜', '東神奈川', '新子安', '鶴見', '新川崎']], [['上野', '鶯谷', '日暮里', '三河島'], ['上野', '鶯谷', '日暮里', '尾久']], [['東京', '神田', '秋葉原'], ['東京', '新日本橋']], [['東京', '有楽町'], ['東京', '神田', '御茶ノ水']], [['東京', '神田', '御茶ノ水'], ['東京', '新日本橋']], [['新宿', '代々木', '原宿'], ['新宿', '代々木', '千駄ケ谷']]].forEach(([b, a]) => { ok(R.greenCut(b, a), b.join('・') + ' → ' + a.join('・') + ' は別のグリーン券'); });
// 1枚で乗れるもの
[[['東京', '有楽町'], ['東京', '新日本橋']], [['大船', '藤沢'], ['大船', '北鎌倉']], [['大船', '戸塚'], ['大船', '藤沢']], [['大宮', 'さいたま新都心'], ['大宮', '宮原']], [['品川', '大井町'], ['品川', '高輪ゲートウェイ']], [['千葉', '西千葉'], ['千葉', '本千葉']], [['横浜', '保土ケ谷'], ['横浜', '東神奈川', '新子安', '鶴見', '新川崎']], [['新宿', '新大久保'], ['新宿', '代々木', '原宿']]].forEach(([b, a]) => ok(!R.greenCut(b, a), b.join('・') + ' → ' + a.join('・') + ' は1枚'));
eq(gu('川崎 品川 武蔵小杉', { banned: only('tokaido', 'yokosuka') }), ['川崎〜品川', '品川〜武蔵小杉'], '川崎→品川→武蔵小杉');
eq(gu('横浜 東神奈川 鶴見 川崎 品川 東京 錦糸町', { banned: only('tokaido', 'sobu_r') }), ['横浜〜錦糸町'], '横浜→東京→錦糸町は1枚');
eq(gu('藤沢 大船 鎌倉', { banned: only('tokaido', 'yokosuka') }), ['藤沢〜鎌倉'], '藤沢→大船→鎌倉は1枚');
eq(gu('高崎 新前橋 伊勢崎'), [], '両毛線にグリーン車は無い');
eq(gu('西国分寺 立川 拝島 青梅', { banned: only('chuo_o') }), ['西国分寺〜青梅'], '青梅線は、中央線から直通の列車ならグリーン車がある'); eq(gu('立川 拝島 奥多摩', { banned: only('ome', 'ome_o') }), [], '青梅線の中だけを走る列車には無い');

// 料金のキロ(69条・70条・70条の2): 通りぬけるだけなら、決まった線のキロで引く
{ const km = (a, b, ...via) => { const r = build([a].concat(via, [b]).join(' ')); return r; }, sg = (id) => { const s = D.segs.find((x) => x.id === id); return s.st[s.st.length - 1][1]; }, near = (a, b) => Math.abs(a - b) < 0.05;
  const [d4, d2, d0] = R.FEE_KM.map((x) => x[1]); ok(near(sg('hinkaku1') + sg('hinkaku2') - sg('tokaido2') - sg('tokaido3'), d4), '品川〜鶴見の差が data.js と合う'); ok(near(sg('oku1') - sg('tohoku4') - sg('tohoku5'), d2), '日暮里〜赤羽の差が data.js と合う');
  ok(near(sg('akabane1') + sg('yamanote3') + sg('yamanote2') + sg('yamanote1') - sg('tohoku5') - sg('tohoku4') - sg('tohoku3') - sg('tohoku2') - sg('tohoku1') - sg('tokaido1'), d0), '赤羽〜品川の差が data.js と合う');
  const g = (text, sv, want, fee, m) => { const r = build(text, { banned: only(...sv) }); if (!r) { ok(false, '道がない ' + text); return; } const u = E.greenUnits(r); ok(u.length === 1 && near(u[0].km, want) && E.greenFee(u[0].km, true) === fee, `${m}（${u.map((x) => x.km + 'km ' + E.greenFee(x.km, true) + '円').join('・')}、正しくは ${want}km ${fee}円）`); };
  g('北鎌倉 大船 戸塚 横浜 東神奈川 鶴見 武蔵小杉 品川 東京', ['yokosuka'], 48.8, 750, '北鎌倉〜東京は、大井町まわりのキロ'); g('武蔵小杉 品川 東京', ['yokosuka'], 16.8, 750, '武蔵小杉〜東京は、実際に乗るキロ'); g('北鎌倉 大船 戸塚 横浜 東神奈川 鶴見 新川崎', ['yokosuka'], 32.2, 750, '北鎌倉〜新川崎は、実際に乗るキロ');
  g('藤沢 大船 戸塚 横浜 東神奈川 鶴見 川崎 品川 東京 神田 秋葉原 日暮里 尾久 赤羽 南浦和 大宮 久喜', ['utsunomiya'], 100, 1000, '藤沢〜久喜は、王子まわりのキロ'); g('尾久 赤羽 南浦和 大宮', ['utsunomiya'], 22.1, 750, '尾久で乗るときは、実際に乗るキロ');
  g('戸塚 横浜 東神奈川 鶴見 武蔵小杉 品川 大崎 代々木 新宿 池袋', ['shonan_y'], 49.5, 750, '戸塚〜池袋は、大井町まわりのキロ'); g('西大井 品川 大崎 代々木 新宿 池袋 赤羽 南浦和 大宮', ['shonan_y'], 40.7, 750, '西大井〜大宮は、赤羽〜品川を東京まわりのキロ'); }

// 直通列車は、走っている線の名前で「乗る・乗らない」を決められる(埼京線の列車が走る川越線、中央線快速の列車が走る青梅線など)
{ const C = { from: '横浜', to: '東神奈川', start: '05:00', end: '23:50', want: [], avoid: [], len: 2, xfer: 14, xmin: 5, mustLine: [], noLine: [], mustSt: [], noSt: [], rare: true, ic: true, prev: 0, keep: 24 }, find = (o) => E.find(Object.assign({}, C, o), [], 600000).routes, on = (r, id) => r.hopSeg.some((s) => s.startsWith(id));
  const a = find({ mustLine: ['川越線'] }), b = find({ noLine: ['川越線'] }); ok(a.length && a.every((r) => on(r, 'kawagoe') && r.lines.includes('川越線')), '乗る路線: 川越線'); ok(b.length && b.every((r) => !on(r, 'kawagoe')), '乗らない路線: 川越線');
  const c = find({ noLine: ['総武快速線'] }), d = find({ noLine: ['横須賀線'], want: ['房総'] }); ok(c.length && c.every((r) => !r.lines.includes('総武快速線')), '乗らない路線: 総武快速線'); ok(d.length && d.every((r) => !r.lines.includes('横須賀線')), '乗らない路線: 横須賀線'); }

{ const s = (id) => { const g = D.segs.find((x) => x.id === id); return g.st[g.st.length - 1][1]; }; ok(Math.abs(s('yamanote1') + s('tokaido1') + s('sobu1') - s('chuo_e2') - s('sobu_b2') - s('sobu_b1') - R.FEE_KM[3][1]) < 0.05, '代々木〜錦糸町の差が data.js と合う'); }

/* ===== 7. 特急(57条2項・125条) ===== */
const ex = (text, o) => { const r = build(text, o); if (!r) throw new Error('道がない ' + text); return E.expOptions(r); };
{ const l = ex('新宿 西国分寺 立川 八王子 高尾 小淵沢 岡谷 みどり湖 塩尻 松本'), a = l.find((x) => x.id === 'azusa'); ok(a && a.a === '新宿' && a.b === '松本' && a.fee === E.expFee(a.km), 'あずさ 新宿→松本'); ok(!l.some((x) => /三鷹/.test(x.a + x.b)), 'あずさ・かいじは三鷹に停まらない'); }
ok(!ex('三鷹 西国分寺 立川 八王子 高尾').some((x) => x.a === '三鷹'), '三鷹からは特急に乗れない');
// サフィール踊り子: 運賃＋料金が、公式の料金表(通常期、グリーン車)の合計と合う https://www.jreast.co.jp/saphir/assets/pdf/saphir_price202603.pdf
{ const l = '東京 品川 川崎 鶴見 東神奈川 横浜 戸塚 大船 茅ケ崎 熱海 伊東'.split(' '); [['東京', '熱海', 6750], ['東京', '伊東', 7080], ['品川', '熱海', 4590], ['横浜', '熱海', 3910], ['横浜', '伊東', 4290], ['熱海', '伊東', 2410], ['新宿', '熱海', 6750], ['新宿', '伊東', 7080], ['武蔵小杉', '熱海', 4290], ['武蔵小杉', '伊東', 6750]].forEach(([a, b, want]) => {
  const w = a === '新宿' ? '新宿 代々木 大崎 品川 武蔵小杉 鶴見 東神奈川 横浜 戸塚 大船 茅ケ崎 熱海 伊東'.split(' ') : a === '武蔵小杉' ? '武蔵小杉 鶴見 東神奈川 横浜 戸塚 大船 茅ケ崎 熱海 伊東'.split(' ') : l, x = ex(w.slice(w.indexOf(a), w.indexOf(b) + 1).join(' ')).find((y) => y.id.startsWith('saphir') && y.a === a && y.b === b); eq(x && x.fee + E.ticket(a, b, false).fare, want, `サフィール踊り子 ${a}→${b} の運賃と料金の合計`); }); }
{ const l = ex('東京 品川 川崎 鶴見 東神奈川 横浜 戸塚 大船 茅ケ崎 熱海 伊東'); ok(l.some((x) => x.n === '踊り子' && x.b === '伊東') && l.some((x) => x.n === 'サフィール踊り子' && x.car === null && x.fee > l.find((y) => y.n === '踊り子' && y.b === '伊東').fee), '踊り子とサフィール踊り子(A特急料金)'); }
{ const l = ex('横浜 戸塚 大船 茅ケ崎 小田原'); ok(l.filter((x) => x.n === '湘南').every((x) => x.a !== '横浜' && x.b !== '横浜'), '湘南は横浜に停まらない'); }
[[50, 760, 1020], [50.1, 1020, 1280], [100, 1020, 1280], [100.1, 1580, 1840], [150.1, 2240, 2500]].forEach(([k, f, c]) => { eq(E.expFee(k, false), f, `特急料金 ${k}km`); eq(E.expFee(k, true), c, `特急料金(車内) ${k}km`); });
{ const r = build('東京 錦糸町 西船橋 千葉 佐倉 成東 松岸 香取 成田 我孫子 新松戸 日暮里'), l = E.expOptions(r), s = l.filter((x) => ['しおさい', 'ときわ', 'ひたち'].includes(x.n)); ok(s.length >= 1 && new Set(l.map((x) => x.id + x.i)).size === l.length, '特急券は1つの列車に1枚(列車ごとに分かれて出る)'); }

/* ===== 8. 区間データ ===== */
const KM = require('./line-km.json'); // 線別の営業キロ
{ const sum = {}; D.segs.forEach((s) => { sum[s.id] = s.st[s.st.length - 1][1]; ok(s.st[0][1] === 0 && s.st.every((x, i) => !i || x[1] > s.st[i - 1][1]), s.id + ' のキロが増えていない'); s.st.forEach((x) => ok(D.st[x[0]], x[0] + 'の場所が無い')); s.svc.forEach((v) => ok(D.svc[v[0]] && v[2] < v[3] && v[3] < s.st.length, s.id + ' の系統 ' + v[0])); });
  KM.forEach(([n, km, l]) => { const t = l.reduce((a, id) => a + (id in sum ? sum[id] : NaN), 0); ok(Math.abs(t - km) < 0.051, `${n} ${t.toFixed(1)}km（正しくは ${km}km）`); });
  const used = new Set(KM.flatMap((x) => x[2])); D.segs.forEach((s) => ok(used.has(s.id), s.id + ' が線別のキロの表に無い')); }
{ const nb = {}, stop = {}; D.segs.forEach((s) => s.svc.forEach((v) => { const q = D.svc[v[0]], no = new Set((q.skip || []).concat(q.some || [])); for (let i = v[2]; i <= v[3]; i++) { const n = s.st[i][0]; if (!no.has(n)) (stop[n] = stop[n] || new Set()).add(v[0]); } }));
  Object.keys(D.st).forEach((n) => { ok(stop[n] && stop[n].size, n + 'に停まる列車が無い'); ok(/^[ぁ-んー]+$/.test(D.st[n][0].replace(/[0-9０-９]/g, '')), n + ' のよみ ' + D.st[n][0]); });
  Object.keys(D.svc).forEach((k) => (D.svc[k].skip || []).concat(D.svc[k].some || []).forEach((n) => ok(D.segs.some((s) => s.svc.some((v) => v[0] === k && s.st.slice(v[2], v[3] + 1).some((x) => x[0] === n))), `${k} の通過駅 ${n} は、その系統の道に無い`)));
  D.express.forEach((x) => { const on = new Set(D.segs.filter((s) => x.segs.includes(s.id)).flatMap((s) => s.st.map((y) => y[0]))); x.stops.concat(x.some || []).forEach((n) => ok(on.has(n), `${x.n} の停車駅 ${n} は道に無い`)); ok(x.segs.every((id) => D.segs.some((s) => s.id === id)), x.n + ' の辺'); });
  // 駅の場所: となりの駅との直線のきょりが、営業キロより長くならない
  const far = []; D.segs.forEach((s) => s.st.forEach((x, i) => { if (!i) return; const a = D.st[s.st[i - 1][0]], b = D.st[x[0]], d = Math.hypot((a[1] - b[1]) * 111.1, (a[2] - b[2]) * 111.3 * Math.cos(a[1] * Math.PI / 180)); if (d > x[1] - s.st[i - 1][1] + 0.6) far.push(`${s.st[i - 1][0]}〜${x[0]} ${d.toFixed(1)}`); })); ok(far.length === 0, '駅の場所がおかしい: ' + far.join(' ')); }

Object.entries(D.tracks).forEach(([id, g]) => { const s = D.segs.find((x) => x.id === id), have = g.flat(); s.svc.forEach((e) => ok(have.includes(e[0]), `${id} の線路の組に ${e[0]} が無い`)); have.forEach((k) => ok(D.svc[k], `${id} の線路の組の ${k} は無い系統`)); });
// 快速の通過駅・直通・本数(JR東日本の駅の時刻表、平日の日中。URLは SOURCES.md)
{ const legs = (text) => { const r = build(text); if (!r) throw new Error('道がない ' + text); return r.legs.map((l) => (l[5].disp || l[0]).split('・').pop() + ' ' + l[5].tph); };
  eq(legs('北戸田 武蔵浦和 大宮 川越'), ['埼京線 6', '川越線 3'], '北戸田に停まる各駅停車は川越まで行かないので、武蔵浦和で乗りかえ');
  eq(legs('池袋 赤羽 武蔵浦和 大宮 川越'), ['川越線 3'], '埼京線の快速は、池袋から川越まで乗りかえなし');
  eq(legs('潮見 市川塩浜 南船橋 蘇我'), ['京葉線 2'], '潮見に停まる京葉線は各駅停車だけ');
  eq(legs('東京 市川塩浜 南船橋 蘇我 大網 上総一ノ宮'), ['外房線 1'], '京葉線の快速は、上総一ノ宮まで乗りかえなし');
  eq(legs('岡谷 小野'), ['中央本線（辰野まわり） 1', '中央本線（辰野まわり） 0.33'], '辰野で乗りかえ');
  eq(legs('水戸 上菅谷 常陸太田'), ['水郡線 1', '水郡線 0.67'], '上菅谷で乗りかえ');
  eq(legs('青梅 奥多摩'), ['青梅線 2'], '青梅〜奥多摩は折り返し運転');
  eq(E.tphTxt(0.5), '2時間に1本', '本数の言いかた'); eq(E.tphTxt(0.67), '3時間に2本', '本数の言いかた'); eq(E.tphTxt(3), '1時間に3本', '本数の言いかた'); eq(E.tphTxt(0.1), '朝と夕方だけ', '本数の言いかた'); }

/* ===== 9. 1本も無いときのわけ ===== */
{ const C = { start: '05:00', end: '23:00', want: [], avoid: [], len: 1, xfer: 12, xmin: 5, mustLine: [], noLine: [], mustSt: [], noSt: [], rare: true, ic: true, prev: 0 }, w = (o) => { const c = Object.assign({}, C, o); return E.find(c, []).routes.length ? null : E.whyNone(c, []).t; };
  eq(w({ from: '横浜', to: '東神奈川' }), null, '横浜→東神奈川はある'); eq(w({ from: '武蔵五日市', to: '秋川' }), '武蔵五日市〜秋川は1本道で、遠回りできる線がない', '行き止まりの線の中'); eq(w({ from: '横浜', to: '辰野' }), '辰野はSuicaで乗り降りできない', 'Suicaで降りられない駅'); eq(w({ from: '神田', to: '神田' }), '一周はSuicaでは乗れない', '一周');
  eq(w({ from: '横浜', to: '東神奈川', start: '20:00', end: '19:00' }), '帰着が出発より前になっている', '時刻が逆'); ok(/^いちばん早くて約.*かかる（使えるのは1時間）$/.test(w({ from: '横浜', to: '東神奈川', start: '10:00', end: '11:00' })), '時間が足りない'); ok(/^乗りかえが少なくても\d+回いる$/.test(w({ from: '横浜', to: '東神奈川', xfer: 0 })), '乗りかえが足りない'); eq(w({ from: '横浜', to: '東神奈川', noLine: ['横浜線'] }), '横浜線に乗らずに回れる道がない', '横浜線に乗らない'); }

console.log(log.join('\n')); console.log(`${pass} ok, ${fail} NG`); process.exit(fail ? 1 : 0);
