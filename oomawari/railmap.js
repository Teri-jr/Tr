/* 大回りジェネレータの路線図。45度きざみの線で描いた、東京近郊区間の模式図(実際の距離や向きとはちがう)。
   P    : 分岐駅の置き場所 [x, y](右と下がプラス)
   BEND : 辺(data.js の segs の id)が途中で曲がるところ。書いていない辺は、まっすぐ結ぶ
   LAND : 陸の形(だいたいの海岸線)
   駅と駅のあいだの駅は、営業キロの割合で線の上に並べる。路線を足したら、P と BEND にも足す(足し忘れは tests/railmap-test.js で見つかる) */
(function (root) {
const P = {
  '新前橋': [12, 6], '高崎': [6, 12], '倉賀野': [6, 18], '小山': [54, 12], '友部': [88, 12],
  '大宮': [46, 33], '武蔵浦和': [42, 39], '南浦和': [50, 39], '赤羽': [46, 46], '川越': [22, 41], '高麗川': [12, 41],
  '池袋': [40, 52], '田端': [50, 50], '日暮里': [53, 53], '秋葉原': [56, 58], '御茶ノ水': [52, 60], '神田': [56, 62], '東京': [56, 66],
  '新宿': [40, 57], '代々木': [40, 62], '品川': [48, 74], '錦糸町': [62, 60],
  '西国分寺': [24, 57], '立川': [18, 57], '八王子': [12, 65], '拝島': [12, 51], '武蔵五日市': [3, 51], '府中本町': [24, 66],
  '新松戸': [72, 44], '我孫子': [78, 38], '西船橋': [72, 60], '市川塩浜': [69, 66], '南船橋': [75, 66], '千葉': [84, 60], '蘇我': [84, 69],
  '佐倉': [90, 54], '成田': [90, 45], '成東': [96, 60], '松岸': [106, 54], '大網': [93, 69], '上総一ノ宮': [96, 76], '君津': [80, 82], '安房鴨川': [90, 94],
  '武蔵小杉': [40, 82], '川崎': [48, 86], '尻手': [44, 86], '鶴見': [44, 90], '羽沢横浜国大': [37, 90], '東神奈川': [40, 94], '横浜': [36, 98],
  '浜川崎': [51, 93], '浅野': [46, 95], '武蔵白石': [49, 95], '海芝浦': [46, 98], '大川': [49, 98], '扇町': [55, 93],
  '橋本': [16, 74], '大船': [26, 104], '茅ケ崎': [16, 104], '熱海': [1, 109], '久里浜': [30, 115]
};
const BEND = {
  ryomo1: [[48, 6]], takasaki1: [[31, 18]], tohoku8: [[46, 20]], hachiko3: [[12, 24]],
  kawagoe1: [[30, 33]], saikyo1: [[42, 42]], saikyo2: [[42, 37]], tohoku6: [[50, 42]], tohoku7: [[50, 37]],
  oku1: [[53, 50], [49, 46]], yamanote4: [[48, 52]], tohoku3: [[56, 56]], chuo_e1: [[54, 60]], sobu_b2: [[54, 60]], chuo_e2: [[42, 60]],
  sobu_b1: [[60, 58]], yamanote1: [[40, 66]], chuo_w3: [[18, 59]], nambu4: [[18, 60]], musashino2: [[24, 50], [35, 39]], musashino4: [[67, 39]],
  joban1: [[63, 53]], joban3: [[88, 28]], narita_a1: [[83, 38]], narita2: [[97, 45]], sobu6: [[100, 60]], keiyo_b11: [[72, 63]], keiyo_b21: [[72, 63]],
  keiyo3: [[81, 66]], togane1: [[96, 66]], sotobo3: [[96, 72]], sotobo4: [[96, 88]], uchibo1: [[84, 78]], uchibo2: [[80, 90], [84, 94]],
  hinkaku2: [[40, 86]], tsurumi1: [[44, 93]], yokohama1: [[36, 94]], yokohama2: [[12, 70]], tokaido6: [[30, 104]], negishi1: [[36, 106], [34, 108], [30, 108]],
  tokaido8: [[6, 104]], yokosuka1: [[26, 111]]
};
const LAND = [[-400, -400], [104, -400], [104, 34], [111, 47], [111, 56], [103, 64], [101, 68], [101, 90], [93, 98], [80, 98], [76, 94], [76, 88], [78, 86], [77, 82], [81, 77], [81, 71], [78, 69], [60, 69], [54, 73], [51, 77], [51, 85], [55, 90], [58, 91], [58, 96], [55, 99], [43, 101], [39, 102], [39, 108], [36, 111], [33, 112], [34, 117], [31, 120], [26, 120], [23, 114], [23, 107], [8, 107], [4, 111], [4, 500], [-400, 500]];
const REGION = { '群馬': [21, 12], '栃木': [34, 11], '茨城': [73, 21], '埼玉': [30, 26], '成田・銚子': [95, 31], '房総': [90, 82], '多摩': [31, 70], '神奈川': [24, 93] };

function create(E) {
  const SEG = E.data.segs, seg = SEG.map((s) => {
    const n = s.st.length - 1, pts = [P[s.st[0][0]]].concat(BEND[s.id] || [], [P[s.st[n][0]]]), cum = [0];
    if (!pts[0] || !pts[pts.length - 1]) throw new Error('railmap: ' + s.id + ' の端の駅の置き場所がない');
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum[cum.length - 1], K = s.st[n][1] - s.st[0][1], at = {}; // 駅 → 線の上の長さ
    s.st.forEach((x) => { at[x[0]] = (x[1] - s.st[0][1]) / K * L; });
    return { id: s.id, line: s.line, reg: s.reg, pts, cum, L, at, names: s.st.map((x) => x[0]) };
  });
  const segNo = {}; seg.forEach((g, i) => { segNo[g.id] = i; });
  const isP = new Set(Object.values(P).map((q) => q[0] + ',' + q[1])); // 分岐駅の場所(ここでは角を丸めない。丸めると線が駅の印からずれる)
  const onSeg = (g, d) => { let i = 1; while (i < g.cum.length - 1 && g.cum[i] < d) i++; const a = g.pts[i - 1], b = g.pts[i], t = (d - g.cum[i - 1]) / (g.cum[i] - g.cum[i - 1] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const sub = (g, d0, d1) => { const lo = Math.min(d0, d1), hi = Math.max(d0, d1), mid = g.pts.filter((_, i) => g.cum[i] > lo + 1e-6 && g.cum[i] < hi - 1e-6), out = [onSeg(g, lo)].concat(mid, [onSeg(g, hi)]); return d0 <= d1 ? out : out.reverse(); };
  const pos = {}; seg.forEach((g) => g.names.forEach((n) => { if (!pos[n]) pos[n] = P[n] || onSeg(g, g.at[n]); }));
  const xy = (n) => pos[n];
  const join = (a, b) => { const l = a[a.length - 1]; return l && Math.hypot(l[0] - b[0][0], l[1] - b[0][1]) < 1e-6 ? a.concat(b.slice(1)) : a.concat(b); };
  // ルートの駅の番号 h0〜h1 の道のりを、線の点の並びにする
  function hops(r, h0, h1) {
    let out = [];
    for (let h = h0; h < h1;) { const s = r.hopSeg[h]; let e = h; while (e < h1 && r.hopSeg[e] === s) e++;
      const g = seg[segNo[s]]; out = join(out, sub(g, g.at[r.hopSt[h]], g.at[r.hopSt[e]])); h = e; }
    return out;
  }
  // 折り返しの特例(日暮里→上野など)で、分岐駅から乗り換える駅まで行って戻る区間の線。営業キロには入らないので hops には出てこない
  const nextTo = (a, b) => { const g = seg.find((x) => Math.abs(x.names.indexOf(a) - x.names.indexOf(b)) === 1 && x.names.includes(a) && x.names.includes(b)); return g && sub(g, g.at[a], g.at[b]); };
  function spur(at, to) {
    if (at === to) return null; const t = (E.data.turns || []).find((x) => x.at === at && x.to === to); if (!t) return null;
    let out = [], a = at; for (const b of t.via) { const p = nextTo(a, b); if (!p) return null; out = join(out, p); a = b; } return out;
  }
  const memo = new WeakMap();
  const legs = (r) => { let v = memo.get(r); if (v) return v;
    v = r.legs.map((l, i) => { const a = r.stopHop[i], b = r.stopHop[i + 1], s = i ? spur(r.hopSt[a], r.stops[i][0]) : null, e = i < r.legs.length - 1 ? spur(r.hopSt[b], r.stops[i + 1][0]) : null; let pts = hops(r, a, b);
      if (s) pts = join(s.slice().reverse(), pts); if (e) pts = join(pts, e); return { c: l[3], pts }; });
    memo.set(r, v); return v; };
  // 進んだkmのところの場所
  function atKm(r, km) { let k = 0; for (let h = 0; h < r.hopKm.length; h++) { const d = r.hopKm[h]; if (k + d >= km - 1e-9) { const p = hops(r, h, h + 1), g = polyLen(p); return along(p, g * Math.max(0, Math.min(1, (km - k) / (d || 1)))); } k += d; } return pos[r.hopSt[r.hopSt.length - 1]]; }
  const polyLen = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
  const along = (p, d) => { for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (d <= l || i === p.length - 1) { const t = l ? Math.min(1, d / l) : 0; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; } d -= l; } return p[0]; };
  const trim = (p, d) => { const out = [p[0]]; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (d <= l) { const t = l ? d / l : 0; out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]); break; } out.push(p[i]); d -= l; } return out; };
  const pathD = (p) => p.map((q, i) => (i ? 'L' : 'M') + +q[0].toFixed(2) + ' ' + +q[1].toFixed(2)).join('');
  const box = (pts) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; pts.forEach((p) => { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }); return [a, b, c, d]; };
  const ALL = box(Object.values(P));

  /* ===== 描く =====
     o: { w, h, v:{x,y,k}(画面の点 = (地図 - x)*k), col, font, route, prog(0〜1), done(ここまで乗ったkm), here(いまのkm), ridden(Set 'seg:hop'), cands, trail, mark(駅→印), pick, regions } */
  const R = 1.6; // 曲がり角の丸み
  function stroke(g, p, v, w, c, dash) {
    if (p.length < 2) return; const X = (q) => (q[0] - v.x) * v.k, Y = (q) => (q[1] - v.y) * v.k;
    g.beginPath(); g.moveTo(X(p[0]), Y(p[0]));
    for (let i = 1; i < p.length - 1; i++) { const a = p[i - 1], b = p[i], c2 = p[i + 1]; if (isP.has(b[0] + ',' + b[1])) { g.lineTo(X(b), Y(b)); continue; } const r = Math.min(R, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, Math.hypot(c2[0] - b[0], c2[1] - b[1]) / 2); g.arcTo(X(b), Y(b), X(c2), Y(c2), r * v.k); }
    g.lineTo(X(p[p.length - 1]), Y(p[p.length - 1])); g.lineWidth = w; g.strokeStyle = c; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]);
  }
  function draw(g, o) {
    const v = o.v, C = o.col, X = (q) => (q[0] - v.x) * v.k, Y = (q) => (q[1] - v.y) * v.k, z = v.k / 3.4; // z: 全体が入る大きさを1としたときの拡大率
    const lw = Math.max(1.6, Math.min(5, 2.1 * Math.sqrt(z))) * (o.lw || 1), rw = Math.max(4, Math.min(12, 5.4 * Math.sqrt(z))) * (o.lw || 1), fs = (o.fs || 1) * Math.max(11.5, Math.min(15, 11.5 + (z - 1) * 1.6));
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.fillStyle = C.sea; g.fillRect(0, 0, o.w, o.h);
    g.beginPath(); LAND.forEach((p, i) => { const a = LAND[(i + LAND.length - 1) % LAND.length], m = [(a[0] + p[0]) / 2, (a[1] + p[1]) / 2]; if (!i) g.moveTo(X(m), Y(m)); const n = LAND[(i + 1) % LAND.length]; g.arcTo(X(p), Y(p), X([(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]), Y([(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]), 1.5 * v.k); }); g.closePath(); g.fillStyle = C.land; g.fill();
    // 海の名前
    if (o.sea !== false) { g.fillStyle = C.seaTx; g.textAlign = 'center'; g.font = `700 ${Math.max(10, Math.min(20, 3.1 * v.k))}px ${o.font}`; [['東京湾', 66, 79], ['相模湾', 14, 114.5]].forEach((s) => g.fillText(s[0], X([s[1], s[2]]), Y([s[1], s[2]]))); }
    seg.forEach((s) => stroke(g, s.pts, v, lw, o.off && o.off(s) ? C.netOff : C.net));
    if (o.rider) o.rider.forEach((p) => { stroke(g, p.pts, v, rw * .9, p.c || C.ink); });
    const obs = []; // 文字が重なってほしくない点(ルートの線)
    let stops = [];
    if (o.route) { const L = legs(o.route), tot = L.reduce((a, l) => a + polyLen(l.pts), 0); let left = tot * (o.prog == null ? 1 : o.prog), km0 = 0;
      const vis = []; for (const l of L) { const n = polyLen(l.pts); if (left <= 0) break; vis.push({ c: l.c, pts: left >= n ? l.pts : trim(l.pts, left) }); left -= n; }
      vis.forEach((l) => stroke(g, l.pts, v, rw + 4 * (o.lw || 1), C.case));
      vis.forEach((l, i) => { g.globalAlpha = o.dim != null && i !== o.dim ? .32 : 1; stroke(g, l.pts, v, rw, l.c); }); g.globalAlpha = 1;
      L.forEach((l) => { const n = polyLen(l.pts), st = Math.max(1, 7 / v.k); for (let d = 0; d <= n; d += st) { const q = along(l.pts, d); obs.push([X(q), Y(q)]); } });
      stops = o.route.stops.map((s) => s[0]); }
    if (o.trail) o.trail.forEach((l) => { stroke(g, l.pts, v, rw + 4, C.case); stroke(g, l.pts, v, rw, l.c); });
    if (o.cands) o.cands.forEach((c) => stroke(g, c.pts, v, rw * .8, c.ok ? C.ok : C.net, [rw * .9, rw * 1.3]));
    // 駅の印
    const dot = (n, r, fill, line, w) => { const q = pos[n]; g.beginPath(); g.arc(X(q), Y(q), r, 0, 7); g.fillStyle = fill; g.fill(); if (w) { g.lineWidth = w; g.strokeStyle = line; g.stroke(); } };
    const want = new Map(); // 駅 → [優先度, 太さ, 文字の大きさ, 色]
    const add = (n, pr, wt, sz, c) => { const x = want.get(n); if (!x || x[0] < pr) want.set(n, [pr, wt, sz, c]); };
    const inR = o.route ? new Set(o.route.hopSt) : null;
    if (o.dots !== false) { if (z > 2.6) seg.forEach((s) => s.names.forEach((n) => { if (!P[n]) { dot(n, lw * .75, C.land, inR && inR.has(n) ? C.ink : C.netTx, 1.2); if (z > 3.6 && ((inR && inR.has(n)) || z > 4.7)) add(n, inR && inR.has(n) ? 2 : 1, 500, .88, inR && inR.has(n) ? C.ink : C.netTx); } }));
      Object.keys(P).forEach((n) => { if (stops.includes(n)) return; dot(n, Math.max(1.8, lw * .95), C.land, inR && inR.has(n) ? C.ink : C.netTx, Math.max(1.2, lw * .5)); if (o.names !== false && (z > 1.45 || (!o.route && !o.cands && BIG.has(n)))) add(n, BIG.has(n) ? 4 : 3, 600, .92, inR && inR.has(n) ? C.ink : C.netTx); }); }
    if (o.route) { const s = rw * .5, a = stops[0], b = stops[stops.length - 1];
      if (o.prog == null || o.prog >= 1) stops.slice(1, -1).forEach((n) => dot(n, s + 1, C.land, C.ink, 2.2 * (o.lw || 1)));
      if (a !== b) dot(b, s + 2.4, C.land, C.ink, 4 * (o.lw || 1)); dot(a, s + 4, C.ink, C.case, 2.4 * (o.lw || 1));
      if (o.names !== false) { stops.slice(1, -1).forEach((n) => add(n, 7, 700, 1, C.ink)); add(b, 8, 900, 1.16, C.ink); add(a, 9, 900, 1.16, C.ink); } }
    if (o.ends) o.ends.forEach((n, i) => { dot(n, rw * .5 + 3, i ? C.land : C.ink, i ? C.ink : C.case, 3); add(n, 9, 900, 1.16, C.ink); });
    if (o.cands) o.cands.forEach((c) => { dot(c.to, rw * .5 + 3, c.ok ? C.ok : C.land, c.ok ? C.case : C.netTx, 2); add(c.to, 8, 800, 1.04, c.ok ? C.ok : C.netTx); });
    if (o.mark) Object.keys(o.mark).forEach((n) => { if (!pos[n]) return; const no = o.mark[n] === 'no', q = pos[n], r = rw * .5 + 5; dot(n, r, no ? C.land : C.ink, no ? C.warn : C.case, 2.4); g.strokeStyle = no ? C.warn : C.land; g.lineWidth = 2.2; g.beginPath(); if (no) { g.moveTo(X(q) - r * .4, Y(q) - r * .4); g.lineTo(X(q) + r * .4, Y(q) + r * .4); g.moveTo(X(q) + r * .4, Y(q) - r * .4); g.lineTo(X(q) - r * .4, Y(q) + r * .4); } else { g.moveTo(X(q) - r * .45, Y(q)); g.lineTo(X(q) - r * .1, Y(q) + r * .35); g.lineTo(X(q) + r * .45, Y(q) - r * .35); } g.stroke(); add(n, 8.5, 800, 1, no ? C.warn : C.ink); });
    // 駅名: まわりの8か所のうち、線にもほかの駅名にも重ならないところ
    const put = []; g.textAlign = 'left'; g.textBaseline = 'middle';
    [...want.entries()].sort((a, b) => b[1][0] - a[1][0]).forEach(([n, a]) => { const q = pos[n], x = X(q), y = Y(q); if (x < -40 || y < -20 || x > o.w + 40 || y > o.h + 20) return;
      const sz = fs * a[2]; g.font = `${a[1]} ${sz}px ${o.font}`; const w = g.measureText(n).width, hh = sz * 1.12, r = (a[0] >= 7 ? rw * .5 + 6 : lw + 4);
      const cs = [[r, 0, 0], [-r - w, 0, .2], [-w / 2, -r - hh * .45, .5], [-w / 2, r + hh * .45, .5], [r * .6, -r * .6 - hh * .4, .6], [r * .6, r * .6 + hh * .4, .6], [-r * .6 - w, -r * .6 - hh * .4, .8], [-r * .6 - w, r * .6 + hh * .4, .8]];
      let best = null, bs = 1e9;
      for (const c of cs) { const bx = x + c[0], by = y + c[1] - hh / 2; let s = c[2]; if (put.some((p) => bx < p[0] + p[2] + 3 && p[0] < bx + w + 3 && by < p[1] + p[3] && p[1] < by + hh)) s += 100;
        for (const p of obs) if (p[0] > bx - 3 && p[0] < bx + w + 3 && p[1] > by - 2 && p[1] < by + hh + 2) s += 1.2;
        if (bx < 6 || bx + w > o.w - 6) s += 30; if (s < bs) { bs = s; best = [bx, by, w, hh]; } }
      if (bs >= 100 && a[0] < 8) return; put.push(best); g.lineWidth = 4; g.strokeStyle = C.halo; g.strokeText(n, best[0], best[1] + hh / 2); g.fillStyle = a[3]; g.fillText(n, best[0], best[1] + hh / 2); });
    // 地方の名前: 駅名やルートの線と重なるときは出さない
    if (o.regions) { g.textAlign = 'center'; g.fillStyle = C.reg; Object.keys(REGION).forEach((n) => { const q = REGION[n], sz = Math.max(11, Math.min(26, 3.3 * v.k)); g.font = `700 ${sz}px ${o.font}`; const w = g.measureText(n).width, bx = X(q) - w / 2, by = Y(q) - sz / 2;
      if (put.some((p) => bx < p[0] + p[2] + 4 && p[0] < bx + w + 4 && by < p[1] + p[3] && p[1] < by + sz) || obs.some((p) => p[0] > bx - 5 && p[0] < bx + w + 5 && p[1] > by - 5 && p[1] < by + sz + 5)) return; g.fillText(n, X(q), Y(q)); }); }
    if (o.here != null && o.route) { const q = atKm(o.route, o.here), r = rw * .5 + 5; g.beginPath(); g.arc(X(q), Y(q), r + 6, 0, 7); g.fillStyle = C.hereGlow; g.fill(); g.beginPath(); g.arc(X(q), Y(q), r, 0, 7); g.fillStyle = C.here; g.fill(); g.lineWidth = 3; g.strokeStyle = C.case; g.stroke(); }
    g.restore();
  }
  // 押したところの駅・線
  function hit(p, tol, far) { // far: 引いて見ているとき。分岐駅でない駅は見えていないので、線として扱う
    let b = null; Object.keys(far ? P : pos).forEach((n) => { const q = pos[n], d = Math.hypot(q[0] - p[0], q[1] - p[1]) * (P[n] ? .72 : 1); if (d < tol && (!b || d < b.d)) b = { st: n, d }; });
    if (b) return b; let L = null;
    seg.forEach((s) => { for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1], c = s.pts[i], dx = c[0] - a[0], dy = c[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))), d = Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]); if (d < tol * .8 && (!L || d < L.d)) L = { seg: s, d }; } });
    return L;
  }
  const BIG = new Set(['高崎', '小山', '友部', '大宮', '川越', '新宿', '東京', '品川', '立川', '八王子', '千葉', '成田', '横浜', '大船', '我孫子', '池袋', '安房鴨川', '松岸', '川崎', '高麗川', '熱海', '茅ケ崎', '橋本', '新松戸']);
  const netD = seg.map((s) => pathD(s.pts)).join('');
  const landD = pathD(LAND) + 'Z';
  // 乗った区間(辺の番号*1000+駅の番号)を線にする
  const hopLine = (s, h) => sub(seg[s], seg[s].at[seg[s].names[h]], seg[s].at[seg[s].names[h + 1]]);
  const pcLine = (pc) => { const g = seg[pc[0]]; return sub(g, g.at[g.names[pc[1]]], g.at[g.names[pc[2]]]); };
  return { P, seg, xy, legs, hops, draw, hit, box, ALL, REGION, netD, landD, pathD, atKm, pcLine, hopLine, polyLen };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { create, P, BEND };
else root.RAILMAP = create(root.OOMAWARI);
})(typeof self !== 'undefined' ? self : this);
