/* ルート探索を画面とは別のところで動かす(探しているあいだも画面が固まらないように)。
   受け取り: { id, c: 条件, ridden, more: もっと見つかる条件も調べるか }
   返す    : { id, routes, partial } のあとに、1本も無ければ { id, why: わけの短い文 }、more なら { id, sg: [{ label, o, g }] } */
'use strict';
importScripts('data.js' + location.search, 'rules.js' + location.search, 'engine.js' + location.search);
const E = self.OOMAWARI;
const pad = (n) => String(n).padStart(2, '0'), toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
const LENS = ['〜100km', '〜300km', '300km〜', '最長'];
// 条件の直しかたを、ボタンに出す言葉にする
const fixTx = (c, o) => { const k = Object.keys(o), off = k.length === 1 && Array.isArray(o[k[0]]) ? c[k[0]].filter((x) => !o[k[0]].includes(x)) : [];
  return o.end ? o.end + 'までにする' : o.xfer ? '乗換を' + o.xfer + '回までにする' : o.len != null ? '長さを「' + LENS[o.len] + '」にする' : o.ic === false ? '紙のきっぷにする' : o.rare ? '本数の少ない路線も使う' : off.length ? off.join('・') + 'の指定をはずす' : '「通る・通らない」を全部はずす'; };
self.onmessage = (ev) => {
  const { id, c, ridden, more } = ev.data, res = E.find(c, ridden);
  self.postMessage({ id, routes: res.routes, partial: !!res.partial });
  if (!more || res.routes.length >= 8) return;
  const w = res.routes.length || c.mk ? null : E.whyNone(c, ridden); if (w) self.postMessage({ id, why: w.t });
  const n0 = res.routes.length, n = (o, b) => E.find(Object.assign({}, c, o), ridden, b).routes.length, sg = [];
  const put = (label, o, base) => { const g = n(o, c.mk ? 500000 : 1500000) - (base == null ? n0 : base); if (g > 0) sg.push({ label, o, g }); };
  const e = toMin(c.end); if (e < 24 * 60 - 1) { const t = Math.min(e + 120, 23 * 60 + 59), s = pad(Math.floor(t / 60)) + ':' + pad(t % 60); put(s + 'までにする', { end: s }); }
  [1, 2, 0].forEach((i) => { if (i !== c.len && c.len !== 3) put('長さを「' + LENS[i] + '」にする', { len: i }); });
  if (c.xfer < 12) put('乗換を' + (c.xfer + 2) + '回までにする', { xfer: c.xfer + 2 });
  if (c.want.length + c.avoid.length + c.mustLine.length + c.noLine.length + c.mustSt.length + c.noSt.length) put('「通る・通らない」を全部はずす', { want: [], avoid: [], mustLine: [], noLine: [], mustSt: [], noSt: [] });
  if (!c.rare) put('本数の少ない路線も使う', { rare: true });
  if (!n0 && !sg.length) { put('時間を5:00〜23:00にする', { start: '05:00', end: '23:00' }); if (!sg.length && c.len) put('長さを「〜100km」、時間を5:00〜23:00にする', { len: 0, start: '05:00', end: '23:00' }); if (!sg.length) put('全部の条件をはじめに戻す', { start: '07:00', end: '20:00', len: 2, xfer: 8, xmin: 15, want: [], avoid: [], mustLine: [], noLine: [], mustSt: [], noSt: [], rare: true }); }
  sg.sort((a, b) => b.g - a.g); sg.length = Math.min(sg.length, 3);
  if (w && w.o) { const l = fixTx(c, w.o), g = n(w.o, 1500000), k = sg.findIndex((s) => s.label === l || JSON.stringify(s.o) === JSON.stringify(w.o)); if (k >= 0) sg.splice(k, 1); if (g > 0) sg.unshift({ label: l, o: w.o, g }); } // わけになった条件を直すものを、いちばん上に
  if (!c.mk && c.from !== c.to) {
    if (E.ticket(c.to, c.from, c.ic)) put('出発と到着を入れかえる', { from: c.to, to: c.from }, 0);
    const t0 = E.ticket(c.from, c.to, c.ic); let b = null;
    if (t0) E.dests(c.from, c.ic).filter((d) => d.fare === t0.fare && d.n !== c.to).slice(0, 3).forEach((d) => { const k = n({ to: d.n }); if (k > 0 && (!b || k > b.g)) b = { label: '到着駅を' + d.n + 'にする（同じ' + d.fare + '円）', o: { to: d.n }, g: k }; });
    if (b) sg.push(b);
    else if (t0) { // 同じ運賃では見つからないときは、到着駅のとなりあたりまで広げる(行きすぎない駅のうち、いちばん多く見つかるもの)
      E.dests(c.from, c.ic).filter((d) => d.n !== c.to && d.fare !== t0.fare).sort((x, y) => Math.abs(x.km - t0.km) - Math.abs(y.km - t0.km)).slice(0, 4).forEach((d) => { const k = n({ to: d.n }, 600000); if (k > n0 && (!b || k > b.g)) b = { label: '到着駅を' + d.n + 'にする（' + d.fare + '円）', o: { to: d.n }, g: k }; });
      if (b) sg.push(b); }
    if (!c.gray) { const k = E.find(Object.assign({}, c, { gray: true, ic: false }), ridden, 1500000).routes.filter((r) => r.gray).length; if (k) sg.push({ label: '6の字（グレー）も出す。紙のきっぷだけ', o: { gray: true, ic: false }, g: k }); }
  }
  self.postMessage({ id, sg });
};
