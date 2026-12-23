/* 大回りジェネレータのルート探索。data.js の路線データ(OOMAWARI_DATA)と rules.js のきまり(OOMAWARI_RULES)だけを見て動く。
   きまりの中身(重複・折り返しの特例・6の字)は rules.js に書いてある。ここでは、
   - judge()      : 道すじ(辺の並び)が成り立つかを決め、乗る列車を割りあてる。きまりを見るのはここだけ
   - buildRoute() : judge() の答えを、画面に出す形(列車ごとの区間・乗りかえ駅・注意)にまとめる
   - search()     : 道すじをしらみつぶしにたどる。候補に残す前に必ず judge() を通す
   - steps() / plain() : 自分で引く・ふつうの経路。これも buildRoute() を通す
   画面からは create(DATA) の戻り値の find() / routeById() などを使う。 */
(function (root) {
'use strict';
function create(D, RULES) {
  const turnsAt = RULES.turnsAt, passEnd = new Set(RULES.PASS_END), turnAt = new Set(RULES.TURNS.map((t) => t.at)); // turnAt: 折り返しの特例がある分岐駅
  const ST = D.st, SV = D.svc;
  const svcIds = Object.keys(SV), svcNo = {}; svcIds.forEach((k, i) => { svcNo[k] = i; });
  // skip: かならず通りすぎる駅 / noStop: 乗り降りに使えない駅(skip と、一部の列車しか停まらない some)。通りすぎたと言えるのは skip だけ
  const skip = svcIds.map((k) => new Set(SV[k].skip || [])), noStop = svcIds.map((k, v) => new Set([...skip[v], ...(SV[k].some || [])]));
  // via: 線路の都合で、書いてある道とは別の駅を通る列車。{ 辺の番号: { 系統: [本当に通る駅] } }。その駅をほかで通る道には使わない
  const VIA = {}; svcIds.forEach((k, v) => Object.keys(SV[k].via || {}).forEach((id) => { const i = D.segs.findIndex((s) => s.id === id); (VIA[i] = VIA[i] || {})[v] = SV[k].via[id]; }));
  const regBit = {}; D.regions.forEach((r, i) => { regBit[r] = 1 << i; });
  const nodeNo = {}, nodeNames = [];
  const nodeOf = (n) => { if (nodeNo[n] === undefined) { nodeNo[n] = nodeNames.length; nodeNames.push(n); } return nodeNo[n]; };
  const stSeg = {}; // 駅 → [[辺の番号, 辺の中の位置]]
  const stations = Object.keys(ST).map((n) => ({ n, y: ST[n][0] })), stNo = {}; stations.forEach((s, i) => { stNo[s.n] = i; });
  const segNo = {};

  /* ===== 辺の下ごしらえ ===== */
  const G = D.segs.map((s, i) => {
    const names = s.st.map((x) => x[0]), kms = s.st.map((x) => x[1]), n = names.length - 1;
    names.forEach((nm, j) => { (stSeg[nm] = stSeg[nm] || []).push([i, j]); });
    segNo[s.id] = i;
    const hops = []; // 駅と駅のあいだごとに、使える運転系統 [系統の番号, 1時間の本数]
    for (let h = 0; h < n; h++) hops.push(s.svc.filter((e) => e[2] <= h && h < e[3]).map((e) => [svcNo[e[0]], e[1]]));
    return { i, id: s.id, line: s.line, trunk: s.trunk, names, no: names.map((x) => stNo[x]), kms, n, len: kms[n], a: nodeOf(names[0]), b: nodeOf(names[n]), hops,
      reg: s.reg.reduce((m, r) => m | regBit[r], 0), regNames: s.reg };
  });
  const NN = nodeNames.length, adj = nodeNames.map(() => []);
  G.forEach((g) => { adj[g.a].push([g.i, 1, g.b]); adj[g.b].push([g.i, -1, g.a]); });
  adj.forEach((a) => a.sort((x, y) => G[y[0]].len - G[x[0]].len)); // 長い辺から先にためす
  const isNode = (n) => nodeNo[n] !== undefined;
  // 末期モード: 辺ごとの線路の組(同じ線路を走る系統のまとまり)。書いていない辺は1組
  const TR = G.map((g) => { const all = []; g.hops.forEach((h) => h.forEach((e) => { if (!all.includes(e[0])) all.push(e[0]); }));
    const t = (D.tracks || {})[g.id]; if (!t) return [all];
    const out = t.map((l) => l.map((k) => svcNo[k])); all.forEach((x) => { if (!out.some((l) => l.includes(x))) out[0].push(x); }); return out; });
  const inTr = (s, g, sv) => TR[s][g].includes(sv);
  // 上野東京ライン直通(常磐線が東京・品川から日暮里まで通しで走る区間)。切ると、日暮里などで乗りかえる形になる
  const JIDX = svcIds.indexOf('joban_r'), THRU = new Set(G.map((g, i) => (['tokaido1', 'tohoku1', 'tohoku2', 'tohoku3'].includes(g.id) ? i : -1)).filter((i) => i >= 0));

  /* ===== 略図(342×300)への写しかた ===== */
  const B = { w: 138.93, e: 140.88, s: 34.87, n: 36.46 }, KX = 111.3 * Math.cos(35.7 * Math.PI / 180), KY = 111.3;
  const SC = Math.min(336 / ((B.e - B.w) * KX), 292 / ((B.n - B.s) * KY)), OX = (342 - (B.e - B.w) * KX * SC) / 2, OY = (300 - (B.n - B.s) * KY * SC) / 2;
  const proj = (lat, lng) => [OX + (lng - B.w) * KX * SC, OY + (B.n - lat) * KY * SC];
  const xy = (name) => { const s = ST[name]; return proj(s[1], s[2]); };
  function simplify(p, tol) { // 折れ線を間引く
    if (p.length < 3) return p;
    const a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9; let mi = 0, md = 0;
    for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((p[i][0] - a[0]) * dy - (p[i][1] - a[1]) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md <= tol) return [a, b];
    return simplify(p.slice(0, mi + 1), tol).slice(0, -1).concat(simplify(p.slice(mi), tol));
  }
  const f1 = (v) => Math.round(v * 10) / 10, f2 = (v) => Math.round(v * 100) / 100;
  const pathD = (names) => simplify(names.map(xy), 0.15).map((p, i) => (i ? 'L' : 'M') + f2(p[0]) + ' ' + f2(p[1])).join('');
  const netPath = G.map((g) => pathD(g.names)).join('');

  /* ===== きっぷの距離と運賃 ===== */
  const nbr = {}; // 駅 → [[となりの駅, km, 幹線か]]
  G.forEach((g) => { for (let h = 0; h < g.n; h++) { const a = g.names[h], b = g.names[h + 1], d = g.kms[h + 1] - g.kms[h]; (nbr[a] = nbr[a] || []).push([b, d, g.trunk]); (nbr[b] = nbr[b] || []).push([a, d, g.trunk]); } });
  const distCache = {}, KZ = 1.1, r1 = (v) => Math.round(v * 10 + 1e-6) / 10; // KZ: 地方交通線の換算キロ＝営業キロ×1.1(小数第1位に四捨五入。旅規14条の2)
  /* いちばん安くなる道のり(運賃計算キロ＝幹線の営業キロ＋地方交通線の換算キロ が最小の道)。
     {駅: [営業キロ, 幹線だけか(1/0), 運賃計算キロ, 地方交通線だけか(1/0)]} */
  function dists(from) {
    if (distCache[from]) return distCache[from];
    // [営業キロ, 幹線だけ, たどる順の重み, 地方交通線だけ, 決まった運賃計算キロ, いま続いている地方交通線の営業キロ]
    const dist = {}, out = {}, hp = [[0, from]]; dist[from] = [0, 1, 0, 1, 0, 0];
    const push = (x) => { hp.push(x); let i = hp.length - 1; while (i) { const q = (i - 1) >> 1; if (hp[q][0] <= hp[i][0]) break; [hp[q], hp[i]] = [hp[i], hp[q]]; i = q; } };
    const pop = () => { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === i) break; [hp[m], hp[i]] = [hp[i], hp[m]]; i = m; } } return top; };
    while (hp.length) { const u = pop()[1]; if (out[u]) continue; const d = dist[u]; out[u] = [d[0], d[1], r1(d[4] + r1(d[5] * KZ)), d[3]];
      for (const e of nbr[u]) { if (out[e[0]]) continue; const t = e[2] ? d[4] + r1(d[5] * KZ) + e[1] : d[4], l = e[2] ? 0 : d[5] + e[1], w = t + l * KZ, q = dist[e[0]];
        if (!q || w < q[2] - 1e-9) { dist[e[0]] = [d[0] + e[1], d[1] && e[2] ? 1 : 0, w, u === from ? (e[2] ? 0 : 1) : (d[3] && !e[2] ? 1 : 0), t, l]; push([w, e[0]]); } } }
    return (distCache[from] = out);
  }
  const lookup = (t, km) => { const k = Math.ceil(km - 1e-9); for (const r of t) if (k <= r[0]) return r[1]; return null; };
  const fareBy = (km, ic) => lookup(ic ? D.fares.ic : D.fares.paper, km); // 幹線だけ
  // 運賃(2026年3月改定後)。幹線だけ→A表(営業キロ)。地方交通線だけ→B表(営業キロ)。
  // 両方をまたぐ→10km以下はB表(営業キロ)、11km以上はA表(運賃計算キロ)
  const fareOf = (d, ic) => { const F = D.fares, A = ic ? F.ic : F.paper, B = (ic ? F.localIc : F.localPaper) || A;
    if (d[1]) return lookup(A, d[0]);
    if (d[3] || Math.ceil(d[0] - 1e-9) <= 10) return lookup(B, d[0]);
    return lookup(A, d[2]); };
  /* 2つの駅のあいだの運賃。根拠は data.js の fares・special・zones に書いてある。
     特定区間運賃(旅規79条)の組ならその額。片方が東京山手線内・東京都区内・横浜市内で、もう片方が中心の駅から決まった距離にあるときは、中心の駅からの距離で計算する(86条・87条) */
  const SP = {}; (D.special || []).forEach((x) => { SP[x[0] + '|' + x[1]] = SP[x[1] + '|' + x[0]] = x; });
  const ZN = (D.zones || []).map((z) => Object.assign({}, z, { set: new Set(z.st) }));
  function zoneOf(a, b) { for (const z of ZN) for (const p of [[a, b], [b, a]]) { if (!z.set.has(p[0]) || z.set.has(p[1])) continue; const d = dists(z.at)[p[1]]; if (d && d[0] > z.lo + 1e-9 && d[0] <= z.hi + 1e-9) return { z, d }; } return null; }
  function fareFor(a, b, ic) { const s = SP[a + '|' + b]; if (s) return s[ic ? 3 : 2]; const q = zoneOf(a, b); return fareOf(q ? q.d : dists(a)[b], ic); }
  // 運賃の区分(営業キロの帯)。幹線だけの道のりのときだけ [下限, 上限] を返す。それ以外は null
  const bandOf = (km, t) => { if (!t) return null; const k = Math.ceil(km - 1e-9); let lo = 1; for (const r of t) { if (k <= r[0]) return [lo, r[0]]; lo = r[0] + 1; } return null; };
  const noIc = new Set(D.noIc || []); // Suica で乗り降りできない駅
  const isLoopStation = (n) => !!D.loop && D.loop.stations.includes(n);
  // きっぷの情報。一周(from===to)は神田・秋葉原・御茶ノ水だけ
  function ticket(from, to, ic) {
    if (!ST[from] || !ST[to] || (ic && (noIc.has(from) || noIc.has(to)))) return null;
    if (from === to) return isLoopStation(from) ? { km: D.loop.km, fare: fareBy(D.loop.km, ic), loop: true } : null;
    const d = dists(from)[to]; if (!d) return null;
    return { km: f1(d[0]), fare: fareFor(from, to, ic), loop: false, band: SP[from + '|' + to] || zoneOf(from, to) ? null : bandOf(d[0], d[1] ? (ic ? D.fares.ic : D.fares.paper) : null) };
  }
  // 到着駅の候補(運賃のわかる駅を近い順に)
  function dests(from, ic) {
    const d = dists(from), out = []; if (ic && noIc.has(from)) return out;
    for (const k in d) { if (k === from || (ic && noIc.has(k))) continue; const f = fareFor(from, k, ic); if (f != null) out.push({ n: k, y: ST[k][0], km: f1(d[k][0]), fare: f }); }
    return out.sort((a, b) => a.km - b.km);
  }

  /* ===== 乗ったことのある区間 ===== */
  const hopKey = (s, h) => s * 1000 + h;
  function piecesOf(id) { // ルートの id → [[辺, どこから, どこまで]]
    const m = /^([^:]+):([^:]+):([\w.\-~]+)$/.exec(id || ''); if (!m) return null;
    const from = m[1], to = m[2], pcs = []; let parts = m[3].split('.');
    // 辺を分けたときは、前のidを新しいid(ならび)に読みかえる。出発駅・到着駅がその辺の途中のときは、いる側だけにする
    if (D.alias) parts = parts.flatMap((p, k) => { const x = /^(\w+)(-?)(~\d+)?$/.exec(p), a = x && D.alias[x[1]]; if (!a) return [p]; let l = a.slice(); if (x[2]) l.reverse();
      const has = (id, n) => { const g = G[segNo[id]], i = g.names.indexOf(n); return i >= 0 && i !== (x[2] ? 0 : g.n); }, far = (id, n) => { const g = G[segNo[id]], i = g.names.indexOf(n); return i >= 0 && i !== (x[2] ? g.n : 0); };
      if (k === 0) { const i = l.findIndex((id) => has(id, from)); if (i > 0) l = l.slice(i); } if (k === m[3].split('.').length - 1) { const i = l.findIndex((id) => far(id, to)); if (i >= 0) l = l.slice(0, i + 1); }
      return l.map((id) => id + x[2] + (x[3] || '')); });
    if (!ST[from] || !ST[to]) return null;
    for (let k = 0; k < parts.length; k++) { const tq = parts[k].split('~'), pk = tq[0], tg = tq.length > 1 ? +tq[1] : null;
      const rev = pk.endsWith('-'), s = segNo[rev ? pk.slice(0, -1) : pk]; if (s === undefined) return null;
      if (tg != null && !(tg >= 0 && tg < TR[s].length)) return null;
      const g = G[s]; let i0 = rev ? g.n : 0, i1 = rev ? 0 : g.n;
      if (k === 0 && !isNode(from)) { i0 = g.names.indexOf(from); if (i0 < 0) return null; }
      if (k === parts.length - 1 && !isNode(to)) { i1 = g.names.indexOf(to); if (i1 < 0) return null; }
      if (i0 === i1 || (i1 > i0) === rev) return null;
      pcs.push(tg == null ? [s, i0, i1] : [s, i0, i1, tg]); }
    return { from, to, pcs };
  }
  const idOf = (from, to, pcs) => from + ':' + to + ':' + pcs.map((p) => G[p[0]].id + (p[2] > p[1] ? '' : '-') + (p.length > 3 ? '~' + p[3] : '')).join('.');
  // きっぷ(マルス券)の「経由」に印字する路線名。辺の正式な路線(東海道本線→「東海道」など)を乗った順にならべる。
  // 品鶴線(品川〜西大井〜武蔵小杉〜新川崎〜鶴見)は、全部通れば「横須賀線」、品川側だけなら「西大井」、鶴見側だけなら「新川崎」。
  // 東北本線の埼京線(赤羽〜武蔵浦和〜大宮)と日暮里〜尾久〜赤羽は、ふつうの東北本線として「東北」と出す(駅名が出るかは資料で未確認)。代々木〜新宿は、前後が中央本線なら「中央東」、それ以外は「山手」
  const KEIYU = { '東海道本線': '東海道', '横須賀線': '横須賀', '山手線': '山手', '赤羽線': '赤羽', '東北本線': '東北', '常磐線': '常磐', '中央本線': '中央東', '総武本線': '総武' };
  function keiyu(r) {
    const pp = r && piecesOf(r.id); if (!pp) return [];
    const out = [], push = (t) => { if (out[out.length - 1] !== t) out.push(t); };
    for (let i = 0; i < pp.pcs.length; i++) { const g = G[pp.pcs[i][0]];
      if (g.id === 'hinkaku1' || g.id === 'hinkaku2') { const seen = new Set();
        while (i < pp.pcs.length && /^hinkaku/.test(G[pp.pcs[i][0]].id)) { const q = pp.pcs[i], h = G[q[0]]; for (let k = Math.min(q[1], q[2]); k <= Math.max(q[1], q[2]); k++) seen.add(h.names[k]); i++; }
        i--; push(seen.has('品川') && seen.has('鶴見') ? '横須賀線' : seen.has('鶴見') ? '新川崎' : '西大井'); continue; }
      if (g.id === 'yamanote2' && ((i > 0 && G[pp.pcs[i - 1][0]].line === '中央本線') || (i + 1 < pp.pcs.length && G[pp.pcs[i + 1][0]].line === '中央本線'))) { push('中央東'); continue; }
      push(KEIYU[g.line] || g.line.replace(/線$/, '').replace(/本$/, '')); }
    return out;
  }
  function riddenSet(ids) { const set = new Set(); (ids || []).forEach((id) => { const r = piecesOf(id); if (r) r.pcs.forEach((p) => { for (let h = Math.min(p[1], p[2]); h < Math.max(p[1], p[2]); h++) set.add(hopKey(p[0], h)); }); }); return set; }

  /* ===== 道すじが成り立つかを決める(きまりは rules.js) ===== */
  const hopOf = {}; // 'A|B' → [辺, 何番目の区間, km]
  G.forEach((g) => { for (let h = 0; h < g.n; h++) { const v = [g.i, h, g.kms[h + 1] - g.kms[h]]; hopOf[g.names[h] + '|' + g.names[h + 1]] = v; hopOf[g.names[h + 1] + '|' + g.names[h]] = v; } });
  const mins1 = (km, v) => km / SV[svcIds[v]].v * 60, pen = (tph) => 4 / Math.max(0.1, tph); // pen: 同じ手間なら、本数の多い系統を選ぶ(横浜〜東神奈川は横浜線の直通より京浜東北線)
  // 系統 v が辺 s を走るときの路線名。直通列車は、走る線の名前になる(data.js の through。例: 川越線を走る埼京線の列車は「川越線」)
  const nameAt = (v, s) => ((D.through || {})[svcIds[v]] || {})[G[s].id] || SV[svcIds[v]].n;
  const banOf = (l) => { const b = new Set(l || []); if (!b.size) return null; const f = (v, s) => b.has(nameAt(v, s)); f.key = [...b].sort().join(); return f; }; // 乗らない路線
  // 使ってよい列車。o: { ban: 乗らない路線(banOf), banned: 系統ごとの真偽(テストで使う), noRare: 1時間1本以下を使わない, noThru: 常磐線の直通を使わない, fast: 速い列車を優先 }
  const ctxs = new Map();
  function ctxOf(o) {
    const key = (o.ban ? o.ban.key : '') + (o.banned ? o.banned.map((b) => (b ? 1 : 0)).join('') : '') + '/' + !!o.noRare + !!o.noThru + !!o.fast + (o.free ? [...o.free].join() : ''); let c = ctxs.get(key); if (c) return c;
    // use: 辺・区間ごとの使える列車 [系統, 1時間の本数, 分, 本数の少なさ] / same: ひとつ前の区間と、列車の顔ぶれが同じか
    const use = G.map((g) => g.hops.map((l, h) => l.filter((e) => !(o.ban && o.ban(e[0], g.i)) && !(o.banned && o.banned[e[0]]) && !(o.noThru && e[0] === JIDX && THRU.has(g.i)) && !(o.noRare && e[1] <= 1 && !(o.free && o.free.has(g.i)))).map((e) => [e[0], e[1], mins1(g.kms[h + 1] - g.kms[h], e[0]), pen(e[1])])));
    const same = use.map((g) => g.map((l, h) => h > 0 && l.length === g[h - 1].length && l.every((e, i) => e[0] === g[h - 1][i][0])));
    c = { use, same, xp: o.fast ? 5 : 10000, memo: new Map() }; // xp: 乗りかえ1回の重み(分)。ふつうは回数がいちばん少ないもの、「速い列車を優先」では1回5分とみなす
    if (ctxs.size > 40) ctxs.clear(); ctxs.set(key, c); return c;
  }
  // 系統 v が駅の並び st をずっと走るか。走るなら { km, mins, tph }
  function run(cx, v, st) { let km = 0, tph = 99; for (let i = 1; i < st.length; i++) { const q = hopOf[st[i - 1] + '|' + st[i]], e = q && cx.use[q[0]][q[1]].find((x) => x[0] === v); if (!e) return null; km += q[2]; tph = Math.min(tph, e[1]); } return { km, tph, mins: mins1(km, v) }; }
  // 駅の並び st の両端に停まる系統のうち、いちばん早いもの
  function link(cx, st) { let b = null; const q = hopOf[st[0] + '|' + st[1]]; if (!q) return null;
    for (const e of cx.use[q[0]][q[1]]) { const v = e[0]; if (noStop[v].has(st[0]) || noStop[v].has(st[st.length - 1])) continue; const r = run(cx, v, st); if (r && (!b || r.mins + pen(r.tph) < b.mins + pen(b.tph))) b = { v, st, km: r.km, mins: r.mins, tph: r.tph }; } return b; }
  /* 折り返しの特例を使った乗りつぎ。系統 p で分岐駅に来て、way のとおりに折り返し、系統 n で出ていく(p<0: 分岐駅から乗る、n<0: 分岐駅で降りる)。
     { c: 手間(5分たして、同じくらいなら分岐駅でそのまま乗りかえるほうを選ぶ), tail: p に乗ったまま先へ行く駅の並び, mid: あいだに乗る列車, lead: n で分岐駅まで戻ってくる駅の並び } */
  function detour(cx, t, w, p, n) {
    const key = ((t.no * 16 + w) * 128 + p + 1) * 128 + n + 1; let r = cx.memo.get(key); if (r !== undefined) return r; r = null;
    const way = t.ways[w], X = t.at, K = way.length, first = way[0], last = way[K - 1], stops = (v) => v < 0 || !noStop[v].has(X), passes = (v) => v >= 0 && skip[v].has(X);
    if (!t.pass || passes(p) || passes(n)) { // 160条の4は、どちらかの列車が分岐駅を通過するときだけ
      const a = p >= 0 && !noStop[p].has(first[first.length - 1]) && run(cx, p, first), b = n >= 0 && !noStop[n].has(last[0]) && run(cx, n, last), mid = []; let ok = !!(a || stops(p)) && !!(b || stops(n));
      for (let k = 0; ok && k < K; k++) { if ((k === 0 && a) || (k === K - 1 && b)) continue; const l = link(cx, way[k]); if (l) mid.push(l); else ok = false; }
      if (ok) r = { t, tail: a ? { st: first, km: a.km, mins: a.mins } : null, lead: b ? { st: last, km: b.km, mins: b.mins, tph: b.tph } : null, mid,
        c: 5 + cx.xp * (mid.length + (n >= 0 ? 1 : 0) - (p < 0 ? 1 : 0)) + (a ? a.mins : 0) + (b ? b.mins : 0) + mid.reduce((s, l) => s + l.mins + pen(l.tph), 0) };
    }
    cx.memo.set(key, r); return r;
  }
  /* 列車の割りあて。乗りかえがいちばん少なく、同じなら早い組みあわせ。
     names: 駅の並び hops: [{ s:辺, h:区間, km }]。o.open: 終わりの駅に停まらなくてよい(まだ先へ引く途中) o.tr: 末期モード(線路の組を守り、特例は使わない) o.max: 列車の本数の上限
     o.thru: この番号の駅は、停まらない列車で通りすぎる */
  const mark = new Int32Array(stations.length), onPath = { has: (n) => mark[stNo[n]] === markGen }; let markGen = 0; // いま調べている道すじの駅のしるし(judge がつける)
  const MW = 16, COST = new Float64Array(3000 * MW), BACK = new Int8Array(3000 * MW); // 使いまわす表(区間×列車)
  function assign(cx, names, hops, o) {
    const H = hops.length, how = new Map(), opts = new Array(H), like = o.like, by = (h) => o.thru > 0 && (h === o.thru - 1 || h === o.thru), // by: 通りすぎる駅の前後の区間
       lim = o.max ? cx.xp * o.max : Infinity; let prev = null;
    const turnsOf = (j) => (o.tr || !turnAt.has(names[j]) ? null : turnsAt(names, j, onPath, o.avoid));
    const best = (tl, p, n) => { let b = null; tl.forEach((x) => x.ways.forEach((way) => { const d = detour(cx, x.t, x.t.ways.indexOf(way), p, n); if (d && (!b || d.c < b.c)) b = d; })); return b; };
    for (let h = 0; h < H; h++) { const nm = names[h], hp = hops[h], opt = opts[h] = o.tr ? cx.use[hp.s][hp.h].filter((e) => inTr(hp.s, hp.g, e[0])) : by(h) ? cx.use[hp.s][hp.h].filter((e) => skip[e[0]].has(names[o.thru])) : VIA[hp.s] ? cx.use[hp.s][hp.h].filter((e) => !(VIA[hp.s][e[0]] || []).some((x) => onPath.has(x))) : cx.use[hp.s][hp.h], n = opt.length, R = h * MW, Q = R - MW; if (!n) return { ng: h };
      const same = !o.tr && h > 0 && !by(h) && !by(h - 1) && hops[h - 1].s === hp.s && cx.same[hp.s][Math.max(hp.h, hops[h - 1].h)], tl = turnsOf(h), m = h ? prev.length : 0; let any = false, lo = Infinity;
      let sb = -1; for (let y = 0; y < m; y++) if (COST[Q + y] < Infinity && !noStop[prev[y][0]].has(nm) && (sb < 0 || COST[Q + y] < COST[Q + sb])) sb = y; // ここで降りられる列車のうち、いちばん手間の少ないもの
      for (let x = 0; x < n; x++) { const e = opt[x], v = e[0], lk = like && like[v], tm = lk ? e[2] * 0.2 : e[2], pn = lk ? 0 : e[3]; let c = Infinity, b = -1, w = null; // like: かならず乗る路線は、同じ手間ならそちらを選ぶ
        if (!h) { if (!noStop[v].has(nm)) c = tm + pn; if (tl) { const d = best(tl, -1, v); if (d && d.c + tm + pn < c) { c = d.c + tm + pn; w = d; } } }
        else { let y = x; if (!same) { y = -1; for (let i = 0; i < m; i++) if (prev[i][0] === v) { y = i; break; } }
          if (y >= 0) { c = COST[Q + y] + tm; b = y; }
          if (sb >= 0) { const c2 = COST[Q + sb] + cx.xp + tm + pn; if (c2 < c && !noStop[v].has(nm)) { c = c2; b = sb; } }
          if (tl) for (let i = 0; i < m; i++) { if (prev[i][0] === v || COST[Q + i] === Infinity) continue; const d = best(tl, prev[i][0], v); if (d && COST[Q + i] + d.c + tm + pn < c) { c = COST[Q + i] + d.c + tm + pn; b = i; w = d; } } }
        COST[R + x] = c; BACK[R + x] = b; if (w) how.set(R + x, w); if (c < Infinity) { any = true; if (c < lo) lo = c; } }
      if (!any) return { ng: h }; // この駅で乗りつげる列車がない
      if (lo > lim) return { ng: h, many: true }; // 乗りかえが多すぎる
      prev = opt; }
    let bx = -1, bc = Infinity, end = null; const to = names[H], tl = turnsOf(H), Q = (H - 1) * MW;
    prev.forEach((e, y) => { const c = COST[Q + y]; if (c === Infinity) return; if ((o.open || !noStop[e[0]].has(to)) && c < bc) { bc = c; bx = y; end = null; } if (tl) { const d = best(tl, e[0], -1); if (d && c + d.c < bc) { bc = c + d.c; bx = y; end = d; } } });
    if (bx < 0) return { ng: H };
    const pick = new Array(H), turn = {}; if (end) turn[H] = end;
    for (let h = H - 1; h >= 0; h--) { const k = h * MW + bx; pick[h] = opts[h][bx]; if (how.size && how.has(k)) turn[h] = how.get(k); bx = BACK[k]; }
    return { pick, turn, cost: bc };
  }
  /* 道すじ pcs([[辺, どこから, どこまで(, 線路の組)]…])を調べる。成り立てば { names, hops, pick, turn, six, pass }、だめなら { ng: 'dup'|'train'|'road', at: 駅 }。
     six: 6の字(グレー) / pass: 到着駅を停まらずに通りすぎてから戻ってきた(rules.js の PASS_END。グレーにしない)
     o: ctxOf の条件 + { six: 6の字も許す, avoid: 通らない駅(Set), open } */
  function judge(from, to, pcs, o) {
    const loop = from === to, names = [from], hops = [], mk = pcs.length > 0 && pcs.every((p) => p.length > 3), used = new Set(); let six = false;
    if (!pcs.length || (loop && !isLoopStation(from))) return { ng: 'road' };
    markGen++; mark[stNo[from]] = markGen;
    for (let k = 0; k < pcs.length; k++) { const s = pcs[k][0], i0 = pcs[k][1], i1 = pcs[k][2], g = G[s], d = i1 > i0 ? 1 : -1, lastPc = k === pcs.length - 1;
      if (!g || i0 === i1 || g.names[i0] !== names[names.length - 1]) return { ng: 'road' };
      for (let i = i0; i !== i1; i += d) { const j = i + d, nm = g.names[j], q = g.no[j], last = lastPc && j === i1, h = Math.min(i, j);
        if (mk) { const tk = (s * 16 + pcs[k][3]) * 1000 + h; if (used.has(tk)) return { ng: 'dup', at: nm }; used.add(tk); } // 末期モード: 駅ではなく線路の重なりを見る
        else if (mark[q] === markGen && !(loop && last && hops.length)) { if (last && nm === to && stSeg[nm].length > 2 && (o.six || passEnd.has(nm))) six = true; else return { ng: 'dup', at: nm }; } // きまり1。6の字は最後の駅だけ
        mark[q] = markGen; names.push(nm); hops.push({ s, h, km: Math.abs(g.kms[j] - g.kms[i]), g: mk ? pcs[k][3] : -1 }); } }
    if (names[names.length - 1] !== to) return { ng: 'road' };
    if (loop && pcs.length < 2) return { ng: 'dup', at: to };
    if (six && names.indexOf(to) === hops.length - 2) return { ng: 'dup', at: to }; // となりの駅まで行って、同じ線路をもどるだけ(東神奈川→横浜→東神奈川)。ひとまわりしていないので6の字でもない
    const cx = o.cx || ctxOf(o), ao = { open: o.open, avoid: o.avoid, like: o.like, tr: mk, max: o.max }; let a = null, pass = false;
    if (six && passEnd.has(to)) { a = assign(cx, names, hops, Object.assign({ thru: names.indexOf(to) }, ao)); // まず、停まらずに通りすぎる乗りかたをさがす
      if (a.ng === undefined) { pass = true; six = false; } else if (!o.six) return { ng: 'dup', at: to }; else if (!a.many) a = null; }
    if (!a) a = assign(cx, names, hops, ao);
    if (a.ng !== undefined) return { ng: 'train', at: names[a.ng], why: noTrain(cx, names, hops, a.ng, a.many, o) };
    if (mk) { const st = new Set(); // 末期モード: 列車が停まる駅は1回だけ(停まらずに通りすぎる駅は数えない)
      for (let h = 0; h <= hops.length; h++) { const n = names[h]; if (h && h < hops.length && skip[a.pick[h - 1][0]].has(n) && skip[a.pick[h][0]].has(n)) continue; if (st.has(n) && !(loop && h === hops.length)) return { ng: 'dup', at: n }; st.add(n); } }
    return { names, hops, pick: a.pick, turn: a.turn, cost: a.cost, six, pass, mk, loop };
  }

  /* ===== 成り立たないわけ(画面に出す短い文) ===== */
  const svcTx = (l) => { const n = []; l.forEach((e) => { const x = SV[svcIds[e[0]]].n; if (!n.includes(x)) n.push(x); }); return n.slice(0, 2).join('・') + (n.length > 2 ? 'など' : ''); };
  // h 番目の駅で乗りつげないわけ: 来る列車が停まらない / 行く列車が停まらない / 走る列車を「乗らない」にしている
  function noTrain(cx, names, hops, h, many, o) {
    const at = names[h], l = h ? cx.use[hops[h - 1].s][hops[h - 1].h] : null, r = h < hops.length ? cx.use[hops[h].s][hops[h].h] : null, all = (x) => x && x.length && x.every((e) => noStop[e[0]].has(at)), txt = (x) => svcTx(x) + (x.every((e) => skip[e[0]].has(at)) ? 'は' + at + 'に停まらない' : 'は' + at + 'に停まらない列車がある');
    if (many) return '乗りかえが多すぎる';
    if (r && !r.length) return at + '〜' + names[h + 1] + (o.noRare && G[hops[h].s].hops[hops[h].h].some((e) => e[1] <= 1 && !(o.ban && o.ban(e[0], hops[h].s))) ? 'は1時間に1本以下の列車しかない' : 'を走る路線を「乗らない」にしている');
    if (all(l)) return txt(l); if (all(r)) return txt(r);
    return at + 'で乗りつげる列車がない';
  }
  const reasonOf = (q, from, to) => (q.ng === 'train' ? q.why : q.ng === 'dup' ? (q.at === from ? '出発した' + from + 'にもどる' : q.at + 'を2回通る') : from === to && !isLoopStation(from) ? '一周のきっぷは' + D.loop.stations.join('・') + 'から' : '線がつながっていない');
  // 道すじ pcs が大回りにならないわけ。なるなら ''
  function whyNot(from, to, pcs, o) { o = o || {};
    const base = RULES.ticketNg({ from, to, inArea: (n) => !!ST[n] })[0]; if (base) return base.why;
    const q = judge(from, to, pcs || [], Object.assign({}, o, { six: !!o.gray }));
    if (q.ng) return reasonOf(q, from, to);
    const ng = RULES.ticketNg({ ic: !!o.ic, from, to, loop: q.loop, six: q.six, noIc: (n) => noIc.has(n) })[0];
    return ng ? ng.why : ''; }

  function whyNotId(id, o) { const m = /^([^:]+):([^:]+):/.exec(id || ''), p = piecesOf(id); if (!m) return 'ルートのリンクが途中で切れている';
    return m[1] + '→' + m[2] + '：' + (!ST[m[1]] || !ST[m[2]] ? whyNot(m[1], m[2], []) : p ? whyNot(p.from, p.to, p.pcs, Object.assign({ gray: true }, o)) || '組み立てられない' : '線がつながっていない'); }

  // judge() の答えを、乗る列車の順にならべる。{ v:系統, a→b:乗る駅と降りる駅, h0・h1:道すじの何番目から何番目まで, km, mins, tph, pre/post:折り返しの分の駅の並び, turn:bで折り返すならその特例 }
  function trains(q) {
    const { names, hops, pick, turn } = q, H = hops.length, out = []; let h0 = 0, lead = null; // h0・lead: いまの列車に乗ったところ
    const mm = (m) => Math.max(2, Math.round(m)), end = (st) => st[st.length - 1];
    const ride = (h1, tail, t) => { const v = pick[h0][0]; let km = 0, tph = 99; for (let h = h0; h < h1; h++) { km += hops[h].km; tph = Math.min(tph, pick[h][1]); }
      if (lead) { km += lead.km; tph = Math.min(tph, lead.tph); } if (tail) km += tail.km;
      out.push({ v, a: lead ? lead.st[0] : names[h0], b: tail ? end(tail.st) : names[h1], h0, h1, km, mins: mm(mins1(km, v)), tph, pre: lead && lead.st, post: tail && tail.st, turn: tail ? t : null }); };
    for (let j = 0; j <= H; j++) { const d = turn[j];
      if (!d) { if (j === H || (j && pick[j][0] !== pick[j - 1][0])) { ride(j, null, null); h0 = j; lead = null; } continue; }
      if (j) ride(j, d.tail, d.t);
      d.mid.forEach((l) => out.push({ v: l.v, a: l.st[0], b: end(l.st), h0: j, h1: j, km: l.km, mins: mm(l.mins), tph: l.tph, pre: l.st, post: null, turn: end(l.st) === d.t.at ? null : d.t }));
      h0 = j; lead = d.lead; }
    return out;
  }

  /* ===== judge() の答えを、画面に出す形にまとめる =====
     legs: [路線名, 方面, 分, 色, 略図の線, { tph:本数, km:実際に乗るkm, rare, warn, disp:直通の路線名, ln:走る線の路線名の並び, st:乗ってから降りるまでに通る駅 }]
     stops: [駅, 発駅からの営業キロ(折り返しの分は入れない), 注意]。stopHop: その乗りかえが道すじの何番目の駅か(折り返す駅では、分岐駅の番号) */
  function buildRoute(from, to, pcs, o) {
    o = o || {}; const q = judge(from, to, pcs, Object.assign({}, o, { six: !!o.gray })); if (q.ng) return null;
    const { names, hops, turn } = q, cum = [0]; hops.forEach((h, i) => cum.push(cum[i] + h.km));
    const regKm = {}; let regM = 0; hops.forEach((h) => { const g = G[h.s]; regM |= g.reg; g.regNames.forEach((r) => { regKm[r] = (regKm[r] || 0) + h.km; }); });
    const legs = [], lines = [], stops = [[from, 0]], stopHop = [0], turned = []; let rare = false;
    trains(q).forEach((x, i) => { const S = SV[svcIds[x.v]], e = { sv: svcIds[x.v], tph: x.tph, km: f1(x.km) }, warn = (t) => { e.warn = (e.warn ? e.warn + '。' : '') + t; };
      if (x.tph <= 1) { e.rare = rare = true; warn(tphTxt(x.tph) + (x.tph < 0.2 ? '' : 'ほど') + '。発車時刻を先に調べておく'); }
      if (S.warn) warn(S.warn);
      if (x.a === '浜川崎' && i) warn('浜川崎は、南武線と鶴見線で改札が別');
      const tb = (D.through || {})[svcIds[x.v]], parts = []; // 直通列車は、走る区間ごとの路線名を「・」でつなげて見せる(例: 横須賀線・総武快速線)
      if (tb) { for (let h = x.h0; h < x.h1; h++) { const nm = tb[G[hops[h].s].id] || S.n; if (parts[parts.length - 1] !== nm) parts.push(nm); } if (parts.length > 1 || parts[0] !== S.n) e.disp = parts.join('・'); }
      e.ln = parts.length ? parts : [S.n]; lines.push(...e.ln);
      e.st = (x.pre || []).slice(0, -1).concat(x.h1 > x.h0 ? names.slice(x.h0, x.h1 + 1) : x.pre.slice(-1), (x.post || []).slice(1)); // 乗ってから降りるまでに通る駅(折り返しの分も入る)
      legs.push([S.n, x.b + '方面', x.mins, S.c, pathD(e.st), e]);
      const st = [x.b, f1(cum[x.h1])];
      if (x.turn) { turned.push({ at: x.turn.at, to: x.b, law: x.turn.law }); st.push('ここで折り返す。折り返し可（' + x.turn.law + '）。' + x.turn.at + '〜' + x.b + 'は2回乗ってよく、その分は距離に入れない。改札は出ない'); }
      stops.push(st); stopHop.push(x.h1); });
    const km = cum[hops.length], regs = D.regions.filter((r) => regM & regBit[r]), top = regs.slice().sort((a, b) => regKm[b] - regKm[a]);
    const title = regs.length >= 5 ? '関東をひとまわり。' : regs.length === 0 ? '都心をぐるり。' : regs.length === 1 ? regs[0] + 'をぐるり。' : top[0] + 'と' + top[1] + 'をぐるり。';
    const mid = stops.slice(1, -1).map((s) => s[0]);
    return { id: idOf(from, to, pcs), mk: q.mk, gray: q.six, pass: q.pass, from, to, loop: q.loop, km: f1(km), title, via: (mid.length > 6 ? mid.slice(0, 6).concat('ほか') : mid).join('・') || '乗換なし', regions: regs, stops, legs,
      rare, turns: turned, passed: passedOf(q), hopKeys: hops.map((h) => hopKey(h.s, h.h)), hopKm: hops.map((h) => h.km), hopSt: names, hopSeg: hops.map((h) => G[h.s].id), stopHop, pcs, lines: lines.filter((n, i) => lines.indexOf(n) === i) };
  }
  // 通る駅ぜんぶ(折り返しで道すじの外を乗る駅も入れる)
  function passedOf(q) { const out = q.names.slice(); Object.keys(q.turn).forEach((j) => { const d = q.turn[j]; [d.tail, d.lead].concat(d.mid).forEach((x) => { if (x) x.st.forEach((n) => { if (!out.includes(n)) out.push(n); }); }); }); return out; }
  function routeById(id, o) { const r = piecesOf(id); return r ? buildRoute(r.from, r.to, r.pcs, Object.assign({ gray: true }, o)) : null; } // 開くだけなら、グレーなルートも組み立てる

  /* ===== さがす =====
     c: { ic, win(使える分), len(0:〜100km 1:〜300km 2:300km〜 3:最長), xfer, xmin, meal, rare, want, avoid, mustLine, noLine, mustSt, noSt, prev, gray, mk, fast }
     分岐駅を1回ずつしか通らない道をしらみつぶしにたどる。数百万通りあるので、条件に合わなくなった枝(長すぎる・乗換が多すぎる・時間に収まらない)は
     その場で切り、長い辺(8km以上)の組みあわせが同じものは点数のいちばん高い1本だけ残す。残す前に judge() で確かめるので、成り立たない道が成り立つ道を押しのけることはない。 */
  // 1時間に2本以上の列車だけでつながる、いちばん大きいまとまり(分岐駅)
  const often = G.map((g) => g.hops.every((h) => h.some((e) => e[1] > 1))), CORE = (() => { const seen = new Uint8Array(NN); let top = [];
    for (let i = 0; i < NN; i++) { if (seen[i]) continue; const q = [i]; seen[i] = 1; for (let k = 0; k < q.length; k++) for (const e of adj[q[k]]) if (often[e[0]] && !seen[e[2]]) { seen[e[2]] = 1; q.push(e[2]); } if (q.length > top.length) top = q; }
    const c = new Uint8Array(NN); top.forEach((x) => { c[x] = 1; }); return c; })();
  // 「1時間に1本以下の列車を使わない」条件でも使ってよい辺: 出発駅・到着駅が本数の少ない線にあるとき、そこから本数の多い線に出るまで
  function freeSegs(ends) { const out = new Set(), seen = new Uint8Array(NN), q = [], add = (x) => { if (!seen[x]) { seen[x] = 1; if (!CORE[x]) q.push(x); } };
    ends.forEach((n) => { if (isNode(n)) return add(nodeNo[n]); const s = stSeg[n][0][0]; if (!often[s]) { out.add(s); add(G[s].a); add(G[s].b); } });
    while (q.length) for (const e of adj[q.pop()]) { out.add(e[0]); add(e[2]); }
    return out; }
  const STEP_LIMIT = 8000000, KEEP = 8;
  const turnSt = new Set(); RULES.TURNS.forEach((t) => t.ways.forEach((w) => w.forEach((k) => k.forEach((n) => turnSt.add(n))))); // 折り返しで寄るかもしれない駅
  function search(from, to, c, riddenIds) {
    const tk = ticket(from, to, c.ic); if (!tk || !(c.win > 0)) return { routes: [], partial: false };
    const loop = from === to; if (loop && c.ic) return { routes: [], partial: false }; // 一周は紙のきっぷだけ
    const free = c.rare ? new Set() : freeSegs([from, to]);
    // 使えない系統・辺
    const ban = banOf(c.noLine), noSt = new Set((c.noSt || []).filter((n) => n !== from && n !== to)), avoidM = (c.avoid || []).reduce((m, r) => m | regBit[r], 0);
    const ridden = c.prev ? riddenSet(riddenIds) : new Set(), pen = c.prev === 2 ? 2 : c.prev === 1 ? 0.5 : 0;
    // 辺の一部(i0→i1)を使えるか、使えるなら その長さ・最短の分・系統の集まり・点数
    function part(s, i0, i1, tg) { const g = G[s], lo = Math.min(i0, i1), hi = Math.max(i0, i1); let mins = 0, m0 = 0, m1 = 0, km = 0, rk = 0;
      if (g.reg & avoidM) return null;
      for (let i = lo; i <= hi; i++) if (noSt.has(g.names[i])) return null;
      for (let h = lo; h < hi; h++) { let v = 0; for (const e of g.hops[h]) { if ((ban && ban(e[0], s)) || (c.noThru && e[0] === JIDX && THRU.has(s)) || (!c.rare && e[1] <= 1 && !free.has(s)) || (tg != null && !inTr(s, tg, e[0]))) continue; v = Math.max(v, SV[svcIds[e[0]]].v); if (e[0] < 32) m0 |= 1 << e[0]; else m1 |= 1 << (e[0] - 32); }
        if (!v) return null; const dk = g.kms[h + 1] - g.kms[h]; km += dk; mins += dk / v * 60; if (ridden.has(hopKey(s, h))) rk += dk; }
      return { km, mins, m0, m1, sc: km - pen * rk, reg: g.reg }; }
    const full = G.map((g) => part(g.i, 0, g.n));
    const maxKm = c.len === 0 ? 100 : c.len === 1 ? 300 : Infinity, minKm = Math.max(tk.km + 0.05, c.len === 2 ? 300 : 0);
    const maxLegs = c.xfer + 1, base = c.meal ? 30 : 0, wantM = (c.want || []).reduce((m, r) => m | regBit[r], 0);
    const T = isNode(to) ? nodeNo[to] : -1, tSeg = T < 0 ? stSeg[to][0] : null, sSeg = isNode(from) ? null : stSeg[from][0];
    const six = !!c.gray && !c.ic && !loop && T >= 0 && adj[T].length > 2; // 6の字も出す(紙のきっぷだけ)
    const thru = !loop && T >= 0 && passEnd.has(to), tk0 = [0, 0]; // thru: 停まらずに到着駅を通りすぎて、戻ってくる道も出す。tk0: 到着駅に停まらない系統の集まり
    if (thru) svcIds.forEach((_, v) => { if (skip[v].has(to)) tk0[v >> 5] |= 1 << (v & 31); });
    const vis = new Uint8Array(NN), stack = [], best = new Map(), bestSix = new Map(), limit = c.budget || STEP_LIMIT; let steps = 0, partial = false, tPass = false; // tPass: 到着駅を一度通ったあと
    const endAt = nodeNames.map(() => null); // その分岐駅から到着駅へ入る最後のひと区間
    if (tSeg) { const g = G[tSeg[0]]; [[g.a, 0], [g.b, g.n]].forEach((x) => { const p = part(tSeg[0], x[1], tSeg[1]); if (p) endAt[x[0]] = { pc: [tSeg[0], x[1], tSeg[1]], p }; }); }
    // かならず通る駅・乗る路線。道すじだけで分かるものは先に落とす(折り返しで寄る駅は、列車を決めたあとの meets で見る)
    const mustSt = c.mustSt || [], mustN = mustSt.filter((n) => !turnSt.has(n)), passAll = (pcs) => mustN.every((n) => pcs.some((p) => { for (let i = Math.min(p[1], p[2]); i <= Math.max(p[1], p[2]); i++) if (G[p[0]].names[i] === n) return true; return false; }));
    const mustLine = c.mustLine || [], likes = mustLine.length ? svcIds.map((k) => mustLine.includes(SV[k].n) || Object.values((D.through || {})[k] || {}).some((n) => mustLine.includes(n))) : null;
    const jo = { ban, noRare: !c.rare, noThru: !!c.noThru, fast: !!c.fast, free: free.size ? free : null, avoid: noSt.size ? noSt : null, like: likes, six }, jo0 = Object.assign({}, jo, { fast: false, max: maxLegs });
    jo.cx = ctxOf(jo); jo0.cx = ctxOf(jo0); // jo0: 乗りかえのいちばん少ない組みかた
    // 列車を割りあてて、条件に合うかを確かめる。合えば入れ先(ふつう best / グレー bestSix)を返す
    function meets(pcs) { let q = judge(from, to, pcs, jo0); if (q.ng || trains(q).length > maxLegs) return false;
      if (c.fast) q = judge(from, to, pcs, jo); // 速い列車を優先するときは、速くするための乗換は回数に数えない(乗換の少ない組みかたで、回数だけ先に見る)
      const tr = trains(q);
      if (tr.reduce((a, x) => a + x.mins, 0) + (tr.length - 1) * c.xmin + base > c.win) return false;
      if (mustLine.some((n) => !tr.some((x) => { if (x.h1 === x.h0) return SV[svcIds[x.v]].n === n; for (let h = x.h0; h < x.h1; h++) if (nameAt(x.v, q.hops[h].s) === n) return true; return false; }))) return false;
      if (mustSt.length) { const p = passedOf(q); if (!mustSt.every((n) => p.includes(n))) return false; }
      return q.six ? bestSix : best; }
    function record(km, mins, legs, sc, reg, k0, k1, endPc) {
      if (km < minKm || km > maxKm || (reg & wantM) !== wantM || mins + (legs - 1) * c.xmin + base > c.win) return;
      const key = k1 * 67108864 + k0, wins = (m) => { const b = m.get(key); return !b || sc > b.sc; };
      if (!(tPass ? (thru && wins(best)) || (six && wins(bestSix)) : wins(best))) return;
      const pcs = endPc ? stack.concat([endPc]) : stack.slice(); if (mustN.length && !passAll(pcs)) return;
      steps += 20; const map = meets(pcs); if (map && wins(map)) map.set(key, { sc, km, pcs });
    }
    // まだ到着駅まで行けるか(通った駅を除いてたどる)。行けない枝は、そこで切る
    const goal = new Uint8Array(NN), rv = new Int32Array(NN), rq = new Int32Array(NN); let rvGen = 0; if (T >= 0) goal[T] = 1; endAt.forEach((e, i) => { if (e) goal[i] = 1; });
    const ways = nodeNames.map((_, x) => adj[x].filter((e) => full[e[0]] && !(sSeg && e[0] === sSeg[0]) && !(tSeg && e[0] === tSeg[0])));
    // 行き止まりの枝は、出発駅・到着駅がそこにないかぎり通れないので、はじめに落とす
    { const keepN = (x) => goal[x] || (!sSeg && x === nodeNo[from]) || (sSeg && (x === G[sSeg[0]].a || x === G[sSeg[0]].b));
      for (let ch = true; ch;) { ch = false; ways.forEach((l, x) => { if (l.length === 1 && !keepN(x)) { const y = l[0][2], s = l[0][0]; l.length = 0; ways[y] = ways[y].filter((e) => e[0] !== s); ch = true; } }); } }
    // 長い辺の組みあわせで仲間分けする(通れない行き止まりは数えない)
    const thr = c.len === 0 ? 3 : 8, cls = new Array(G.length).fill(-1), live = new Set(); ways.forEach((l) => l.forEach((e) => live.add(e[0])));
    G.filter((g) => g.len >= thr && live.has(g.i)).sort((a, b) => b.len - a.len).slice(0, 52).forEach((g, i) => { cls[g.i] = i; });
    function reach(x) { if (goal[x]) return true; rvGen++; let h = 0, t = 0; rq[t++] = x; rv[x] = rvGen;
      while (h < t) { const l = ways[rq[h++]]; for (let i = 0; i < l.length; i++) { const y = l[i][2]; if (rv[y] === rvGen) continue; if (goal[y] && (T >= 0 || !vis[y])) return true; if (vis[y]) continue; rv[y] = rvGen; rq[t++] = y; } }
      return false; }
    // x:いまいる分岐駅 km:ここまでの距離 mins:最短の分 legs:列車の本数の下限 m0,m1:いまの列車でありうる系統 sc:点数 reg:方面 k0,k1:仲間分けのしるし
    function dfs(x, km, mins, legs, m0, m1, sc, reg, k0, k1) {
      if (steps > limit) { partial = true; return; }
      const en = endAt[x];
      if (en && !(sSeg && sSeg[0] === tSeg[0] && stack.length === 1)) { const p = en.p; let l = legs; if (!(m0 & p.m0) && !(m1 & p.m1)) l++; if (l <= maxLegs) record(km + p.km, mins + p.mins, l, sc + p.sc, reg | p.reg, k0, k1, en.pc); }
      if (!reach(x)) return;
      const by = x === T && tPass && !six; // 到着駅を通りすぎるところ。停まらない列車のまま先へ進む
      for (const e of ways[x]) { steps++; const s = e[0], y = e[2], p = full[s];
        const fin = y === T; if (vis[y] && !(fin && loop && stack.length >= 2) && !(fin && tPass && stack[stack.length - 1][0] !== s)) continue;
        const nk = km + p.km; if (nk > maxKm) continue;
        let l = legs, a0 = m0 & p.m0, a1 = m1 & p.m1; if (!a0 && !a1) { l++; a0 = p.m0; a1 = p.m1; if (by) { a0 &= tk0[0]; a1 &= tk0[1]; if (!a0 && !a1) continue; } } if (l > maxLegs) continue;
        const nm = mins + p.mins; if (nm + (l - 1) * c.xmin + base > c.win) continue;
        const ci = cls[s], c0 = ci >= 0 && ci < 26 ? k0 | (1 << ci) : k0, c1 = ci >= 26 ? k1 | (1 << (ci - 26)) : k1;
        stack.push([s, e[1] > 0 ? 0 : G[s].n, e[1] > 0 ? G[s].n : 0]);
        if (fin) { record(nk, nm, l, sc + p.sc, reg | p.reg, c0, c1, null);
          if ((six || thru) && !vis[y] && !tPass) { const w = through(p, l, a0, a1); if (w) { vis[y] = 1; tPass = true; dfs(y, nk, nm, w[0], w[1], w[2], sc + p.sc, reg | p.reg, c0, c1); tPass = false; vis[y] = 0; } } } // 到着駅を通りぬけて、先へ進む道
        else { vis[y] = 1; dfs(y, nk, nm, l, a0, a1, sc + p.sc, reg | p.reg, c0, c1); vis[y] = 0; }
        stack.pop(); }
    }
    // 到着駅を通りぬけるときの [列車の本数, 系統の集まり]。グレーを出さないなら、到着駅に停まらない系統だけ残す(ひとつもなければ null)
    function through(p, l, a0, a1) { if (six) return [l, a0, a1]; const b0 = a0 & tk0[0], b1 = a1 & tk0[1]; if (b0 || b1) return [l, b0, b1];
      const d0 = p.m0 & tk0[0], d1 = p.m1 & tk0[1]; return d0 || d1 ? [l + 1, d0, d1] : null; }
    noSt.forEach((n) => { if (isNode(n)) vis[nodeNo[n]] = 1; });
    // 出発駅が辺の途中のとき: 辺の両端へ出る。到着駅も同じ辺にあるときは、到着駅を通りすぎない向きだけ
    const firstWays = !sSeg ? [] : [[G[sSeg[0]].a, 0], [G[sSeg[0]].b, G[sSeg[0]].n]].filter((x) => !(tSeg && tSeg[0] === sSeg[0] && (x[1] === 0) === (tSeg[1] < sSeg[1])));
    if (sSeg) firstWays.forEach((x) => { const p = part(sSeg[0], sSeg[1], x[1]); if (!p || vis[x[0]]) return;
      vis[x[0]] = 1; stack.push([sSeg[0], sSeg[1], x[1]]);
      if (x[0] === T) record(p.km, p.mins, 1, p.sc, p.reg, 0, 0, null);
      const w = x[0] !== T ? [1, p.m0, p.m1] : six || thru ? through(p, 1, p.m0, p.m1) : null;
      if (w) { tPass = x[0] === T; dfs(x[0], p.km, p.mins, w[0], w[1], w[2], p.sc, p.reg, 0, 0); tPass = false; }
      stack.pop(); vis[x[0]] = 0; });
    else { vis[nodeNo[from]] = 1; dfs(nodeNo[from], 0, 0, 0, 0, 0, 0, 0, 0, 0); }
    if (c.mk) searchMk(); // 末期モード: ふつうの大回りに、線路だけを見たルートを足す
    return pickRoutes();
    /* 末期モード: 駅は何回通ってもよく、同じ線路(辺×線路の組)を2回通らない道をたどる。到着駅も途中で通ってよい */
    function searchMk() {
      const fullT = G.map((g) => TR[g.i].map((_, k) => part(g.i, 0, g.n, k))), used = new Uint8Array(G.length * 16);
      const endT = nodeNames.map(() => []);
      if (tSeg) { const g = G[tSeg[0]]; [[g.a, 0], [g.b, g.n]].forEach((x) => TR[tSeg[0]].forEach((_, k) => { const p = part(tSeg[0], x[1], tSeg[1], k); if (p) endT[x[0]].push({ pc: [tSeg[0], x[1], tSeg[1], k], p }); })); }
      // 到着駅までの最短の距離(これを足して長さの上限をこえる枝は切る)
      const dT = new Float64Array(NN).fill(Infinity), dn = new Uint8Array(NN);
      if (T >= 0) dT[T] = 0; else endT.forEach((l, x) => l.forEach((en) => { dT[x] = Math.min(dT[x], en.p.km); }));
      for (;;) { let u = -1; for (let i = 0; i < NN; i++) if (!dn[i] && dT[i] < Infinity && (u < 0 || dT[i] < dT[u])) u = i; if (u < 0) break; dn[u] = 1;
        for (const e of adj[u]) if (!(tSeg && e[0] === tSeg[0]) && dT[u] + G[e[0]].len < dT[e[2]]) dT[e[2]] = dT[u] + G[e[0]].len; }
      // 分岐駅ごとに、そこを通過する系統(乗り換えられない)
      const sk0 = new Int32Array(NN), sk1 = new Int32Array(NN);
      const no0 = new Int32Array(NN), no1 = new Int32Array(NN); // sk: かならず通りすぎる系統 / no: 乗りかえに使えない系統
      nodeNames.forEach((n, x) => svcIds.forEach((_, v) => { const b = 1 << (v & 31), hi = v > 31; if (skip[v].has(n)) { if (hi) sk1[x] |= b; else sk0[x] |= b; } if (noStop[v].has(n)) { if (hi) no1[x] |= b; else no0[x] |= b; } }));
      const limMk = c.budget || 1500000; let lim2 = limMk, AD = adj; steps = 0; const stopV = new Uint8Array(NN); if (!sSeg) stopV[nodeNo[from]] = 1; // 何回かに分けて、分岐駅で試す順番を変えてたどる(1回だと最初の方面ばかりになるため)
      // まだ到着駅まで行けるか(停まった駅・使った線路を除いてたどる)。行けない枝は切る
      const isEnd = new Uint8Array(NN); if (T >= 0) isEnd[T] = 1; endT.forEach((l, x) => { if (l.length) isEnd[x] = 1; });
      const rv = new Int32Array(NN); let rvGen = 0; const q = new Int32Array(NN);
      function reach(x) { if (isEnd[x]) return true; rvGen++; let h = 0, t = 0; q[t++] = x; rv[x] = rvGen;
        while (h < t) { const u = q[h++];
          for (const e of adj[u]) { const s = e[0], y = e[2]; if (rv[y] === rvGen || (sSeg && s === sSeg[0]) || (tSeg && s === tSeg[0])) continue;
            let ok = false; for (let k = 0; k < TR[s].length && !ok; k++) { const p = fullT[s][k]; if (p && !used[s * 16 + k] && (!stopV[y] || (p.m0 & sk0[y]) || (p.m1 & sk1[y]))) ok = true; }
            if (!ok) continue; if (isEnd[y] && !stopV[y]) return true; rv[y] = rvGen; q[t++] = y; } }
        return false; }
      function dfsT(x, km, mins, legs, m0, m1, sc, reg, k0, k1) {
        if (steps > lim2) { partial = true; return; }
        if (!reach(x)) return;
        for (const en of endT[x]) { if (sSeg && sSeg[0] === tSeg[0] && stack.length === 1) break; const p = en.p; let l = legs; if (!(m0 & p.m0) && !(m1 & p.m1)) l++; if (l <= maxLegs) record(km + p.km, mins + p.mins, l, sc + p.sc, reg | p.reg, k0, k1, en.pc); }
        for (const e of AD[x]) { const s = e[0], y = e[2];
          if ((sSeg && s === sSeg[0]) || (tSeg && s === tSeg[0])) continue;
          if (stack.length && stack[stack.length - 1][0] === s) continue; // となりの線路ですぐ引き返すのはなし
          if (km + G[s].len + dT[y] > maxKm) continue;
          for (let k = 0; k < TR[s].length; k++) { steps++; const p = fullT[s][k]; if (!p || used[s * 16 + k]) continue;
            const nk = km + p.km; if (nk > maxKm) continue;
            let l = legs, a0 = m0 & p.m0, a1 = m1 & p.m1;
            if (!a0 && !a1) { if (legs && !(((m0 & ~no0[x]) | (m1 & ~no1[x])) && ((p.m0 & ~no0[x]) | (p.m1 & ~no1[x])))) continue; // ここに停まらないので乗り換えられない
              l++; a0 = p.m0; a1 = p.m1; } if (l > maxLegs) continue;
            const nm = mins + p.mins; if (nm + (l - 1) * c.xmin + base > c.win) continue;
            const ci = cls[s], c0 = ci >= 0 && ci < 26 ? k0 | (1 << ci) : k0, c1 = ci >= 26 ? k1 | (1 << (ci - 26)) : k1;
            const allStop = !(p.m0 & sk0[y]) && !(p.m1 & sk1[y]); // この線路の列車はみな y に停まる
            if (allStop && stopV[y] && !(y === T && loop)) continue; // 停まる駅は1回だけ
            stack.push([s, e[1] > 0 ? 0 : G[s].n, e[1] > 0 ? G[s].n : 0, k]); used[s * 16 + k] = 1;
            if (y === T) record(nk, nm, l, sc + p.sc, reg | p.reg, c0, c1, null);
            if (!(y === T && allStop)) { if (allStop) stopV[y]++; dfsT(y, nk, nm, l, a0, a1, sc + p.sc, reg | p.reg, c0, c1); if (allStop) stopV[y]--; } // 到着駅は停まらずに通るときだけ先へ
            used[s * 16 + k] = 0; stack.pop(); } }
      }
      const PASS = 6; let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
      for (let ps = 0; ps < PASS; ps++) { lim2 = Math.round(limMk * (ps + 1) / PASS);
        if (ps) AD = adj.map((a) => a.map((e) => [e, G[e[0]].len * (0.3 + rnd())]).sort((p, q) => q[1] - p[1]).map((x) => x[0]));
        if (sSeg) { const g = G[sSeg[0]]; [[g.a, 0], [g.b, g.n]].forEach((x) => TR[sSeg[0]].forEach((_, k) => { const p = part(sSeg[0], sSeg[1], x[1], k); if (!p) return;
            if (tSeg && tSeg[0] === sSeg[0] && (x[1] === 0) === (tSeg[1] < sSeg[1])) return;
            stack.push([sSeg[0], sSeg[1], x[1], k]); dfsT(x[0], p.km, p.mins, 1, p.m0, p.m1, p.sc, p.reg, 0, 0); stack.pop(); })); }
        else dfsT(nodeNo[from], 0, 0, 0, 0, 0, 0, 0, 0, 0); }
    }
    // 点数の高い順に、似ていないものを選ぶ
    function pickRoutes() {
      const want = c.len === 3 ? 1 : (c.keep || KEEP), dupAt = c.keep > KEEP ? 0.9 : 0.72;
      const take = (map) => { const out = []; let tried = 0;
        for (const cd of Array.from(map.values()).sort((a, b) => b.sc - a.sc)) { if (out.length >= want || tried++ > (c.keep > KEEP ? 2500 : 600)) break;
          const r = buildRoute(from, to, cd.pcs, Object.assign({ gray: six }, jo)), ks = new Set(r.hopKeys);
          if (!out.some((q) => { let sh = 0; q.hopKeys.forEach((k, i) => { if (ks.has(k)) sh += q.hopKm[i]; }); return sh / Math.min(q.km, r.km) > dupAt; })) out.push(r); }
        return out; };
      const ok = take(best), gy = take(bestSix), ng = Math.min(gy.length, Math.max(want - ok.length, Math.ceil(want / 2))); // グレーは半分まで。正規のルートが足りないときは、その分もグレーで埋める
      return { routes: ok.slice(0, Math.max(want - ng, want === 1 ? 1 : 0)).concat(gy.slice(0, ng)).sort((a, b) => b.km - a.km), partial };
    }
  }

  /* ===== ふつうの乗りかた(いちばん短い道のり) =====
     券売機モードの「経路の組み合わせ」用。駅ごとの短い道を順にためし(k番目までの最短路)、
     辺ごとに区切って buildRoute(乗れる列車があるか・同じ駅を2回通らないか)が通った最初の道を返す */
  function sp(from, to, banE, banN) { // 駅をたどる最短路(二分ヒープ)
    const dist = { [from]: 0 }, prev = {}, done = new Set(), hp = [[0, from]];
    const push = (x) => { hp.push(x); let i = hp.length - 1; while (i) { const q = (i - 1) >> 1; if (hp[q][0] <= hp[i][0]) break; [hp[q], hp[i]] = [hp[i], hp[q]]; i = q; } };
    const pop = () => { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hp.length && hp[l][0] < hp[m][0]) m = l; if (r < hp.length && hp[r][0] < hp[m][0]) m = r; if (m === i) break; [hp[m], hp[i]] = [hp[i], hp[m]]; i = m; } } return top; };
    while (hp.length) { const [d, u] = pop(); if (done.has(u)) continue; if (u === to) break; done.add(u);
      for (const e of nbr[u] || []) { const v = e[0]; if (banN && banN.has(v)) continue; if (banE && banE.has(u + '|' + v)) continue;
        const nd = d + e[1]; if (dist[v] === undefined || nd < dist[v] - 1e-9) { dist[v] = nd; prev[v] = u; push([nd, v]); } } }
    if (dist[to] === undefined) return null;
    const path = [to]; while (path[0] !== from) path.unshift(prev[path[0]]);
    return { path, d: dist[to] };
  }
  const edgeKm = (a, b) => { let m = Infinity; for (const e of nbr[a]) if (e[0] === b && e[1] < m) m = e[1]; return m; };
  function toPcs(path) { // 駅の並び → 辺の区間
    const pcs = [];
    for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1]; let hit = null;
      const last = pcs[pcs.length - 1];
      if (last) { const g = G[last[0]], j = last[2], d = last[2] > last[1] ? 1 : -1; if (g.names[j] === a && g.names[j + d] === b) { last[2] = j + d; continue; } }
      for (const sj of stSeg[a]) { const g = G[sj[0]]; if (g.names[sj[1] + 1] === b) { hit = [sj[0], sj[1], sj[1] + 1]; break; } if (g.names[sj[1] - 1] === b) { hit = [sj[0], sj[1], sj[1] - 1]; break; } }
      if (!hit) return null; pcs.push(hit); }
    return pcs;
  }
  const plainMemo = {};
  // 候補の道(短い順)のうち、距離がいちばん短い道の1.15倍(+2km)までで、乗換がいちばん少なく、同じなら早いもの
  function plain(from, to) {
    if (!ST[from] || !ST[to] || from === to) return null;
    const key = from + '>' + to; if (key in plainMemo) return plainMemo[key];
    const tryPath = (path) => { const pcs = toPcs(path); return pcs ? buildRoute(from, to, pcs) : null; };
    const first = sp(from, to); if (!first) return (plainMemo[key] = null);
    let best = null, lim = Infinity;
    const consider = (p) => { const r = tryPath(p.path); if (!r) return;
      if (lim === Infinity) lim = p.d * 1.15 + 2;
      if (!best || r.legs.length < best.legs.length || (r.legs.length === best.legs.length && rideMins(r) < rideMins(best))) best = r; };
    consider(first);
    // Yen の方法で、次に短い道を順に出してためす
    const A = [first], B = [], seenP = new Set([first.path.join('|')]);
    for (let k = 1; k < 40; k++) { const prevP = A[k - 1].path;
      for (let i = 0; i + 1 < prevP.length; i++) { const spur = prevP[i], root = prevP.slice(0, i + 1);
        const banE = new Set(), banN = new Set(root.slice(0, -1));
        for (const p of A) if (p.path.length > i && p.path.slice(0, i + 1).join('|') === root.join('|')) { banE.add(p.path[i] + '|' + p.path[i + 1]); banE.add(p.path[i + 1] + '|' + p.path[i]); }
        const s2 = sp(spur, to, banE, banN); if (!s2) continue;
        const path = root.slice(0, -1).concat(s2.path), id = path.join('|'); if (seenP.has(id)) continue; seenP.add(id);
        let d = 0; for (let j = 0; j + 1 < path.length; j++) d += edgeKm(path[j], path[j + 1]);
        B.push({ path, d }); }
      if (!B.length) break;
      B.sort((x, y) => x.d - y.d); const nx = B.shift();
      if (nx.d > lim || (best && best.legs.length === 1)) break;
      A.push(nx); consider(nx); }
    return (plainMemo[key] = best);
  }

  /* ===== 自分でルートを作る =====
     from から pcs(これまでにつないだ区間)の続きとして、次に行ける分岐駅(cands)と、降りられる駅(ends)を返す。
     cands は ok=false のとき why に理由。ends の gray は 6の字、loop は一周(どちらも紙のきっぷだけ)。きまりの判定は judge() にまかせる */
  const svcNamesOf = (s) => { const out = []; G[s].hops.forEach((h) => h.forEach((e) => { const n = nameAt(e[0], s); if (!out.includes(n)) out.push(n); })); return out; };
  const pcPath = (pc) => { const g = G[pc[0]], lo = Math.min(pc[1], pc[2]), hi = Math.max(pc[1], pc[2]); return pathD(g.names.slice(lo, hi + 1)); }; // 区間の線
  function steps(from, pcs, ic) {
    if (!ST[from]) return null;
    pcs = pcs || [];
    const last = pcs[pcs.length - 1], at = last ? G[last[0]].names[last[2]] : from;
    const cur = pcs.length ? buildRoute(from, at, pcs, { open: true, gray: true }) : null; // open: まだ途中なので、いまの駅に停まらない列車でもよい
    if (pcs.length && !cur) return null;
    const cands = [], ends = [], shut = !!cur && (cur.gray || cur.pass || cur.loop); // shut: 6の字・一周は、そこで終わり
    const end = (p2, n) => { if (ic && n === from) return; const t = ticket(from, n, !!ic), r = t && t.fare != null ? buildRoute(from, n, p2, { gray: !ic }) : null;
      if (r && r.km > t.km + 0.05) ends.push({ pcs: p2, n, fare: t.fare, km: r.km, gray: r.gray, pass: r.pass, loop: r.loop }); }; // いちばん短い道のりと同じなら大回りではないので出さない
    if (cur) { end(pcs.slice(), at); if (ends.length) ends[0].here = true; }
    let opts;
    if (!pcs.length && !isNode(from)) { const sj = stSeg[from][0]; opts = [[sj[0], sj[1], 0], [sj[0], sj[1], G[sj[0]].n]]; }
    else opts = adj[nodeNo[at]] ? adj[nodeNo[at]].map((e) => [e[0], e[1] > 0 ? 0 : G[e[0]].n, e[1] > 0 ? G[e[0]].n : 0]).filter((o) => !last || o[0] !== last[0]) : [];
    if (shut) opts = [];
    for (const pc of opts) { const g = G[pc[0]], d = pc[2] > pc[1] ? 1 : -1, to = g.names[pc[2]], q = judge(from, to, pcs.concat([pc]), { open: true }), six = q.ng === 'dup' ? judge(from, to, pcs.concat([pc]), { six: true }) : null;
      const c = { pc, to, km: f1(Math.abs(g.kms[pc[2]] - g.kms[pc[1]])), lines: svcNamesOf(pc[0]), line: g.line, ok: !q.ng && !q.pass };
      if (q.pass) c.why = to + 'を2回通る（降りるだけならできる）'; // 戻ってきた到着駅から先へは行けない
      else if (q.ng) c.why = reasonOf(q, from, to) + (!six || six.ng ? '' : ic ? '（紙のきっぷなら降りられる）' : '（降りるだけならできる）');
      cands.push(c);
      for (let i = pc[1] + d; ; i += d) { end(pcs.concat([[pc[0], pc[1], i]]), g.names[i]); if (i === pc[2] || (cur && cur.hopSt.includes(g.names[i]))) break; } }
    cands.sort((a, b) => b.ok - a.ok || b.km - a.km);
    return { at, route: cur, cands, ends };
  }

  /* ===== 画面からの入り口 =====
     アプリ(index.html)も券売機モード(kiosk.html)も、条件をこの形で渡してここからさがす。表示のしかたが違うだけで、探しかたは同じ。
     c: { from, to, ic, start:'HH:MM', end:'HH:MM', len, xfer, xmin, meal, rare, want, avoid, mustLine, noLine, mustSt, noSt, prev } */
  const hm = (t) => { const m = /^(\d\d):(\d\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : NaN; };
  function find(c, riddenIds, budget) { return search(c.from, c.to, Object.assign({}, c, { win: hm(c.end) - hm(c.start), budget }), riddenIds); }
  /* 1。条件を1つずつゆるめて、どれがじゃまをしているかを調べる。{ t: 短い文, o: こう変えると見つかる条件(あれば) } */
  const tx = (m) => (m >= 60 ? Math.floor(m / 60) + '時間' : '') + (m % 60 ? m % 60 + '分' : ''), hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const PASSK = ['want', 'avoid', 'mustLine', 'noLine', 'mustSt', 'noSt'], passOff = () => PASSK.reduce((o, k) => { o[k] = []; return o; }, {});
  // from と to のあいだが1本道か(いちばん短い道の、どの区間を外しても着けなくなる)
  function oneWay(from, to) { const p = sp(from, to); return !!p && p.path.slice(1).every((b, i) => { const a = p.path[i]; return !sp(from, to, new Set([a + '|' + b, b + '|' + a])); }); }
  function whyNone(c, riddenIds, budget) {
    const s0 = hm(c.start), win = hm(c.end) - s0, bg = budget || 600000; if (!(win > 0)) return { t: '帰着が出発より前になっている' };
    if (!ST[c.from] || !ST[c.to]) return { t: whyNot(c.from, c.to, []) };
    if (c.from === c.to && !isLoopStation(c.from)) return { t: reasonOf({ ng: 'road' }, c.from, c.to) };
    const tn = RULES.ticketNg({ ic: !!c.ic, from: c.from, to: c.to, loop: c.from === c.to, noIc: (n) => noIc.has(n), start: s0, end: s0 + win })[0]; if (tn) return { t: tn.why, o: { ic: false } };
    if (c.from === c.to) { /* 一周 */ }
    else if (oneWay(c.from, c.to)) return { t: c.from + '〜' + c.to + 'は1本道で、遠回りできる線がない' };
    const go = (o) => search(c.from, c.to, Object.assign({}, c, { win, budget: bg }, o), riddenIds).routes, fast = (l) => l.reduce((m, r) => Math.min(m, spanMins(r, c)[1]), Infinity), far = 24 * 60;
    const near = (x) => { for (let w = Math.max(60, Math.ceil(win / 60) * 60); w <= far; w += 60) { const l = go(Object.assign({}, x, { win: w })); if (l.length) return fast(l); } return null; }; // いちばん早く回れる時間
    if (win < far) { const m = near({}); if (m) { const e = s0 + Math.ceil(m / 30) * 30; return { t: (c.len === 2 ? '300km以上だと、' : '') + 'いちばん早くて約' + tx(Math.ceil(m / 10) * 10) + 'かかる（使えるのは' + tx(win) + '）', o: e < far ? { end: hhmm(e) } : null }; } }
    for (let x = c.xfer + 1; x <= 20; x++) if (go({ xfer: x }).length) return { t: '乗りかえが少なくても' + x + '回いる', o: { xfer: x } };
    if (PASSK.some((k) => (c[k] || []).length)) { // 「通る・通らない」のどれか1つを外せば見つかるなら、それがわけ
      for (const k of PASSK) for (const n of c[k] || []) if (go({ [k]: c[k].filter((y) => y !== n) }).length) return { t: { want: n + '方面へ行って、同じ駅を2回通らずに' + c.to + 'へ着く道がない', avoid: n + '方面をさけて回れる道がない', mustLine: n + 'に乗って、同じ駅を2回通らずに' + c.to + 'へ着く道がない', noLine: n + 'に乗らずに回れる道がない', mustSt: n + 'を通って、同じ駅を2回通らずに' + c.to + 'へ着く道がない', noSt: n + 'を通らずに回れる道がない' }[k], o: { [k]: c[k].filter((y) => y !== n) } };
      if (go(passOff()).length) return { t: '「通る・通らない」の組みあわせに合う道がない', o: passOff() }; }
    if (!c.rare && go({ rare: true }).length) return { t: '1時間に1本以下の路線を通らないと回れない', o: { rare: true } };
    if (c.len !== 3) { const all = [0, 1, 2].filter((l) => l !== c.len && go({ len: l, win: far, xfer: 20 }).length); if (all.length) { const up = Math.min.apply(null, all) > c.len; return { t: up ? '100km以下で回れる道がない' : (c.len === 2 ? '300km' : '100km') + 'をこえて回れる道がない', o: { len: up ? Math.min.apply(null, all) : Math.max.apply(null, all) } }; } }
    return { t: 'どう回っても、同じ駅を2回通る' };
  }
  // 所要時間のめやす(分)。乗っている時間+乗換の時間(+食事30分)
  const rideMins = (r) => r.legs.reduce((a, l) => a + l[2], 0);
  const spanMins = (r, c) => { const b = rideMins(r) + (r.legs.length - 1) * c.xmin; return [b, b + (c.meal ? 30 : 0)]; };

  // 前に乗ったルートと重なる区間
  function overlap(r, riddenIds) {
    const set = riddenSet((riddenIds || []).filter((id) => id !== r.id)), out = []; let a = -1, km = 0;
    r.hopKeys.forEach((k, i) => { const hit = set.has(k); if (hit) km += r.hopKm[i]; if (hit && a < 0) a = i; if (!hit && a >= 0) { out.push(r.hopSt[a] + '〜' + r.hopSt[i]); a = -1; } });
    if (a >= 0) out.push(r.hopSt[a] + '〜' + r.hopSt[r.hopSt.length - 1]);
    return { list: out, km };
  }
  const tphTxt = (t) => (t >= 1 ? '1時間に' + t + '本' : t < 0.2 ? '朝と夕方だけ' : t > 0.6 ? '3時間に2本' : Math.round(1 / t) + '時間に1本'); // 本数の言いかた(0.5 は2時間に1本、0.67 は3時間に2本、0.1 は朝と夕方だけ)
  const greenFee = (km, suica) => { const b = D.green.fee.find((x) => Math.ceil(km - 1e-9) <= x[0]) || D.green.fee[D.green.fee.length - 1]; return suica ? b[2] : b[1]; };
  /* 特急: 走る区間(辺)と停車駅(data.js の express)を、ルートの駅の並びに重ねる。乗る駅と降りる駅は、特急が停まり、前後の列車も停まる(または出発駅・到着駅)ところだけ。
     特急券は1つの列車に1枚。料金は rules.js の feeKm() のキロで引く。[{ id, n, c, i, j: 道すじの何番目の駅か, a, b, km, fee: 事前の料金, k: 料金の表(data.js の expFee の A・B・S。ふつうは空), gf: そのうちのグリーン料金, car: 車内の料金(無ければ null), note }] */
  const expFee = (km, inCar, k) => { const T = k ? D.expFee[k] : D.expFee, b = T.find((x) => Math.ceil(km - 1e-9) <= x[0]) || T[T.length - 1]; return b[1] + (b[2] || 0) + (inCar ? D.expFee.inCar : 0); }; // b[2]: 全部の席がグリーン車の特急のグリーン料金
  const expOptions = (r) => { const out = [], P = r.hopSt, H = P.length - 1;
    const legAt = (h) => { for (let k = 0; k < r.legs.length; k++) if (r.stopHop[k] < h && h < r.stopHop[k + 1]) return r.legs[k]; return null; }, can = (h) => { const l = legAt(h); return !l || !noStop[svcNo[l[5].sv]].has(P[h]); }; // can: その駅で特急に乗りかえられるか
    (D.express || []).forEach((X) => { const sg = new Set(X.segs), some = new Set(X.some || []), st = new Set(X.stops.concat(X.some || []));
      for (let h = 0; h < H;) { if (!sg.has(r.hopSeg[h])) { h++; continue; }
        let e = h; while (e < H && sg.has(r.hopSeg[e])) e++;
        let i = -1, j = -1; for (let k = h; k <= e; k++) if (st.has(P[k]) && can(k)) { if (i < 0) i = k; j = k; }
        if (i >= 0 && j > i && (!X.must || r.hopSeg.slice(i, j).includes(X.must))) { let km = 0; for (let k = i; k < j; k++) km += r.hopKm[k]; km = RULES.feeKm(P.slice(i, j + 1), km);
          if (km >= 15) { const K = X.fee || ((X.feeA || []).some((n) => n === P[i] || n === P[j]) ? 'A' : ''), fx = X.fix && X.fix.includes(P[i]) && X.fix.includes(P[j]) ? X.fix[2] : 0, part = [P[i], P[j]].filter((n) => some.has(n)); // 15km未満は、ほかの線へ直通する列車の端だけなので出さない
            out.push({ id: X.id, n: X.n, c: X.c, k: fx ? '' : K, i, j, a: P[i], b: P[j], km, fee: fx || expFee(km, false, K), gf: K === 'S' ? (D.expFee.S.find((x) => Math.ceil(km - 1e-9) <= x[0]) || D.expFee.S[D.expFee.S.length - 1])[2] : 0, car: K ? null : fx ? fx + D.expFee.inCar : expFee(km, true), note: [X.day, part.length ? part.join('・') + 'は一部の列車が停車' : ''].filter(Boolean).join('・') }); } }
        h = e; } });
    return out.filter((x, k) => !out.slice(0, k).some((y) => y.n === x.n && y.i === x.i && y.j === x.j)); };
  // グリーン車に乗る区間を、1枚の券で乗れるまとまりに分ける(きまりは rules.js の greenCut)。料金は feeKm() のキロで引く。
  // [{ i, j: 何本目から何本目まで, a, b: 駅, km: 料金を引くキロ, lines: 路線名 }]
  const hasGreen = (l) => D.green.svc.includes(l[5].sv);
  const greenUnits = (r) => { const out = [];
    r.legs.forEach((l, i) => { if (!hasGreen(l)) return; const w = out[out.length - 1], p = i && r.legs[i - 1][5].st;
      if (w && w.j === i - 1 && !r.stops[i][2] && !RULES.greenCut(p.slice().reverse(), l[5].st)) w.j = i; else out.push({ i, j: i }); }); // 折り返す駅の先も、別の券(68条4項2号)
    return out.map((u) => { const lg = r.legs.slice(u.i, u.j + 1); return Object.assign(u, { a: r.stops[u.i][0], b: r.stops[u.j + 1][0], km: RULES.feeKm(lg.reduce((v, l) => v.concat(v.length ? l[5].st.slice(1) : l[5].st), []), lg.reduce((s, l) => s + l[5].km, 0)), lines: lg.map((l) => l[5].disp || l[0]).filter((n, k, v) => v.indexOf(n) === k) }); }); };
  /* ===== 乗りつぶし: 「このルートに乗った」の区間を合わせて、路線ごとに何km乗ったか ===== */
  function coverage(riddenIds) {
    const set = riddenSet(riddenIds), lines = {}, ds = []; let km = 0, all = 0;
    G.forEach((g) => { const L = (lines[g.line] = lines[g.line] || { line: g.line, km: 0, all: 0 }); let a = -1;
      for (let h = 0; h <= g.n; h++) { const hit = h < g.n && set.has(hopKey(g.i, h));
        if (h < g.n) { const d = g.kms[h + 1] - g.kms[h]; L.all += d; all += d; if (hit) { L.km += d; km += d; } }
        if (hit && a < 0) a = h; if (!hit && a >= 0) { ds.push(pathD(g.names.slice(a, h + 1))); a = -1; } } });
    const list = Object.values(lines).map((l) => ({ line: l.line, km: f1(l.km), all: f1(l.all) })).sort((x, y) => y.km / y.all - x.km / x.all || y.all - x.all);
    return { km: f1(km), all: f1(all), d: ds.join(''), lines: list };
  }
  function nearest(lat, lng, k) { return Object.keys(ST).map((n) => [n, Math.hypot((ST[n][1] - lat) * KY, (ST[n][2] - lng) * KX)]).sort((a, b) => a[1] - b[1]).slice(0, k).map((x) => ({ n: x[0], km: f1(x[1]) })); }
  const seenLine = new Set(), lineOpts = []; svcIds.forEach((k) => { if (!seenLine.has(SV[k].n)) { seenLine.add(SV[k].n); lineOpts.push({ n: SV[k].n, c: SV[k].c }); } }); svcIds.forEach((k) => Object.values((D.through || {})[k] || {}).forEach((n) => { if (!seenLine.has(n)) { seenLine.add(n); lineOpts.push({ n, c: SV[k].c }); } })); // 直通列車だけが走る線も選べる
  return { data: D, rules: RULES.LIST, laws: RULES.LAWS, stations, nodes: nodeNames.slice(), lineOpts, netPath, xy, ll: (n) => (ST[n] ? [ST[n][1], ST[n][2]] : null), has: (n) => !!ST[n], isNode, isLoopStation, noIc: (n) => noIc.has(n),
    ticket, dests, search, find, whyNot, whyNotId, whyNone, oneWay, plain, keiyu, steps, pcPath, rideMins, spanMins, routeById, buildRoute, overlap, nearest, coverage, tphTxt, greenFee, hasGreen, greenUnits, expFee, expOptions, piecesOf };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { create: (D, R) => create(D, R || require('./rules.js')) };
else root.OOMAWARI = create(root.OOMAWARI_DATA, root.OOMAWARI_RULES);
})(typeof self !== 'undefined' ? self : this);
