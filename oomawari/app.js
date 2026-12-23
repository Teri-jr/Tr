'use strict';
/* 大回りジェネレータの画面(index.html から読む)。路線データは data.js、探索は engine.js(search-worker.js の中で動かす)、路線図は railmap.js。
   保存するものは前の画面(classic.html)と同じ場所・同じ形なので、どちらで開いても条件・保存・記録は共通 */
const VER = APP_VERSION, E = OOMAWARI, M = RAILMAP;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const LENS = ['〜100km', '〜300km', '300km〜', '最長'], SORTS = ['長い順', '短い順', '乗換が少ない順', '時間が短い順'], PREVS = ['気にしない', 'なるべく避ける', 'できるだけ避ける'];
const REGS = Object.keys(M.REGION), WD = '日月火水木金土';
const MAJOR = ['横浜', '東神奈川', '新横浜', '菊名', '鶴見', '川崎', '武蔵小杉', '桜木町', '大船', '戸塚', '東京', '新宿', '渋谷', '池袋', '上野', '品川', '神田', '秋葉原', '御茶ノ水', '大宮', '千葉', '立川', '八王子'];
const YOMI = {}; E.stations.forEach((s) => { YOMI[s.n] = s.y; });
const LCOL = {}; E.lineOpts.forEach((l) => { LCOL[l.n] = l.c; });

const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);

/* ===== 保存するもの ===== */
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem('oomawari.' + k)); return v == null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem('oomawari.' + k, JSON.stringify(v)); } catch (e) {} };
const DEF = { from: '横浜', to: '東神奈川', start: '07:00', end: '20:00', want: [], avoid: [], len: 2, xfer: 8, xmin: 15, meal: true, exp: false, rare: true, mustLine: [], noLine: [], mustSt: [], noSt: [], gray: false, noThru: false, keep: 8, ic: true, fast: false, mk: false, prev: 0 };
let cond = Object.assign({}, DEF, load('cond', {})); cond.icV = 1;
let saved = load('saved', []), ridden = load('ridden', []), ride = load('ride', null);
const mk0 = load('mk', null);
const ui = { sort: Math.max(0, Math.min(3, +load('sort', 0) | 0)), rs: [], cur: null, busy: false, partial: false, sg: [], why: '', row: null, tall: false, q: '', near: null, pos: null, tap: 'yes', mk: mk0 && typeof mk0.from === 'string' && Array.isArray(mk0.pcs) ? mk0 : null, ex: {} };
const tkOf = (a, b, ic) => { const t = E.ticket(a, b, ic == null ? cond.ic : ic); return t && t.fare != null && !(t.loop && (ic == null ? cond.ic : ic)) ? t : null; };
const OLDN = { '武蔵野線（東京行）': '武蔵野線', '武蔵野線（南船橋行）': '武蔵野線' }, LNAME = new Set(E.lineOpts.map((l) => l.n)); // 前の版で保存した名前 → いまの名前
const clean = (l, ok) => uniq((Array.isArray(l) ? l : []).map((n) => OLDN[n] || n)).filter(ok);
const icNo = (a, b) => (E.noIc(a) ? a : E.noIc(b) ? b : ''); // Suica で乗り降りできない駅
const tkAny = (a, b) => tkOf(a, b) || tkOf(a, b, false); // Suica で行けないときは紙のきっぷ
function setCond(o) { Object.assign(cond, o); if (cond.gray && cond.ic) { if (o.gray) cond.ic = false; else cond.gray = false; } // グレー(6の字)は紙のきっぷだけ
  if (!E.has(cond.from)) cond.from = DEF.from;
  if ('ic' in o) cond.icBack = false; const no = icNo(cond.from, cond.to); // Suica で乗り降りできない駅のあいだだけ紙のきっぷにして、駅を変えたら Suica にもどす
  if (cond.ic && no) { cond.ic = false; cond.icBack = true; } else if (cond.icBack && !no) { cond.ic = !cond.gray; cond.icBack = false; }
  cond.mustLine = clean(cond.mustLine, (n) => LNAME.has(n)); cond.noLine = clean(cond.noLine, (n) => LNAME.has(n)); cond.mustSt = clean(cond.mustSt, E.has); cond.noSt = clean(cond.noSt, E.has); cond.want = clean(cond.want, (n) => REGS.includes(n)); cond.avoid = clean(cond.avoid, (n) => REGS.includes(n));
  if (!E.has(cond.to) || !tkOf(cond.from, cond.to)) { const d = E.dests(cond.from, cond.ic)[0]; cond.to = d ? d.n : cond.from; }
  save('cond', cond); }
setCond({});

/* ===== 計算 ===== */
const xf = (r) => r.stops.length - 2;
const baseMin = (r) => E.rideMins(r) + xf(r) * cond.xmin;
const dur = (m) => (m >= 60 ? Math.floor(m / 60) + '時間' : '') + (m % 60 || m < 60 ? (m % 60) + '分' : '');
const half = (m) => { const h = Math.round(m / 30) / 2; return Math.floor(h) + '時間' + (h % 1 ? '半' : ''); };
const toTx = (a, b) => (a === b ? b + '（一周）' : b);
const today = () => new Date(), ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const yen = (n) => n.toLocaleString() + '円';
const rCache = new Map();
const byId = (id) => { const k = (cond.fast ? 'f:' : '') + id; if (!rCache.has(k)) rCache.set(k, E.routeById(id, { fast: cond.fast })); return rCache.get(k); };
const useIc = (r) => cond.ic && !r.gray && !r.loop; // 6の字と一周は、Suicaでは乗れない(道の中に環状線1周ができるため)
const rtk = (r) => tkOf(r.from, r.to, useIc(r)) || E.ticket(r.from, r.to, false) || { km: 0, fare: 0 };
const rare = (r) => r.legs.filter((l) => l[5] && l[5].rare).length;
const odd = (r) => !!r.mk && !E.buildRoute(r.from, r.to, r.pcs.map((p) => p.slice(0, 3))); // 末期モードで、ふつうの大回りにならないルート
const cur = () => ui.cur;
const line = (l) => (l[5] && l[5].disp) || l[0];
function sorted(rs) { const a = rs.slice(), s = ui.sort; a.sort((x, y) => s === 1 ? x.km - y.km : s === 2 ? xf(x) - xf(y) || y.km - x.km : s === 3 ? baseMin(x) - baseMin(y) || y.km - x.km : y.km - x.km); return a; }
function closest(rs, r) { const ks = new Map(); r.hopKeys.forEach((k, i) => ks.set(k, r.hopKm[i])); let b = null, bs = -1; rs.forEach((q) => { let s = 0; q.hopKeys.forEach((k, i) => { if (ks.has(k)) s += q.hopKm[i]; }); if (s > bs + 1e-6) { bs = s; b = q; } }); return b; }

/* ===== さがす(別のスレッドで) =====
   条件が変わるたびに、押さなくても探しなおす。job.near があれば、いま見ているルートにいちばん近いものを選ぶ(調整) */
const sKey = () => JSON.stringify([E.data.asOf, VER, cond.from, cond.to, cond.ic, cond.start, cond.end, cond.len, cond.xfer, cond.xmin, cond.meal, cond.rare, cond.fast, cond.mk, cond.gray, cond.noThru, cond.keep, cond.want, cond.avoid, cond.mustLine, cond.noLine, cond.mustSt, cond.noSt, cond.prev, cond.prev ? ridden : 0]);
let worker = null, jobId = 0, job = null, timer = 0; const results = new Map();
function newWorker() { try { worker = new Worker('search-worker.js?v=' + VER); worker.onmessage = (e) => onResult(e.data); worker.onerror = () => { worker = false; if (job) run(); }; } catch (e) { worker = false; } }
function search(o) { // o: { near: ルート, msg, before: 元の条件 }
  job = Object.assign({ key: sKey(), tries: 0 }, o); const hit = results.get(job.key);
  if (hit && hit.sg) { clearTimeout(timer); if (ui.busy && worker) { worker.terminate(); worker = null; } finish(hit); return; }
  if (!ui.busy) { ui.busy = true; render(); } clearTimeout(timer); timer = setTimeout(run, 120); }
function run() { if (!job) return; job.id = ++jobId;
  if (worker && worker.running) { worker.terminate(); worker = null; } if (worker === null) newWorker();
  const msg = { id: job.id, c: cond, ridden, more: true };
  if (worker) { worker.running = true; worker.postMessage(msg); }
  else setTimeout(() => { const r = E.find(cond, ridden); onResult({ id: msg.id, routes: r.routes, partial: r.partial }); if (!r.routes.length && !cond.mk) onResult({ id: msg.id, why: E.whyNone(cond, ridden).t }); onResult({ id: msg.id, sg: [] }); }, 30); }
function onResult(d) { if (!job || d.id !== job.id) return;
  if (d.why) { const h = results.get(job.key); if (h) h.why = d.why; ui.why = d.why; render(); return; }
  if (d.sg) { if (worker) worker.running = false; const h = results.get(job.key); if (h) h.sg = d.sg; ui.sg = d.sg; render(); return; }
  if (worker && d.routes.length >= 8) worker.running = false;
  const h = { routes: d.routes, partial: d.partial, sg: d.routes.length >= 8 ? [] : null }; if (results.size > 40) results.clear(); results.set(job.key, h); finish(h); }
function finish(h) {
  const j = job; if (!h.routes.length && j.near && j.tries < 3) { // 調整で0件になったら、乗換を増やす・一段短くする、の順にゆるめてみる
    const b = j.base || (j.base = { xfer: cond.xfer, len: cond.len }), t = [{ xfer: Math.min(20, b.xfer + 4) }, { xfer: b.xfer, len: Math.max(0, b.len - 1) }, { xfer: Math.min(20, b.xfer + 4), len: Math.max(0, b.len - 1) }][j.tries];
    setCond(Object.assign({}, b, t)); search(Object.assign({}, j, { tries: j.tries + 1, key: sKey(), eased: (t.len != null && t.len !== b.len ? '長さを「' + LENS[t.len] + '」' : '') + (t.xfer !== b.xfer ? (t.len != null && t.len !== b.len ? '、' : '') + '乗換を' + t.xfer + '回まで' : '') })); return; }
  if (!h.routes.length && j.near && j.before) { setCond(j.before); toast('その条件に合うルートはありませんでした'); search({ keep: j.near.id }); return; }
  ui.busy = false; ui.partial = h.partial; ui.sg = h.sg || []; ui.why = h.why || ''; h.routes.forEach((r) => rCache.set((cond.fast ? 'f:' : '') + r.id, r)); ui.rs = sorted(h.routes);
  const was = ui.cur, k = j.keep || (was && was.id), next = j.near ? closest(ui.rs, j.near) : ui.rs.find((r) => r.id === k) || (j.pin && was) || ui.rs[0] || null;
  save('last', { key: j.key, ids: h.routes.map((r) => r.id), partial: h.partial });
  const diff = (was && was.id) !== (next && next.id); ui.cur = next; if (diff) ui.row = null; render(); if (diff) map.show(next); // 先に画面を描いてから、見えている広さに合わせて路線図を動かす
  if (j.msg) toast(j.msg + (j.eased ? '（' + j.eased + 'にして探しました）' : ''), j.before && '元に戻す', () => { setCond(j.before); search({ keep: j.near && j.near.id }); });
  if (/^#\/route/.test(location.hash) && next) history.replaceState(null, '', '#/route/' + encodeURIComponent(next.id)); render(); }
function select(r) { if (r === ui.cur) return; const diff = !ui.cur || !r || ui.cur.id !== r.id; ui.cur = r; if (diff) { ui.row = null; map.show(r); } map.paint(); }

/* ===== 路線図 ===== */
const map = (() => {
  const cv = $('map'), g = cv.getContext('2d'); let W = 0, H = 0, dpr = 1, cam = null, anim = 0, prog = 1, pt = 0, C = {}, raf = 0;
  const F = "Murecho,'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif", calm = matchMedia('(prefers-reduced-motion:reduce)');
  const cols = () => { const s = getComputedStyle(document.documentElement), v = (n) => s.getPropertyValue('--' + n).trim(); C = { sea: v('sea'), land: v('land'), net: v('net'), netOff: v('net'), netTx: v('nettx'), seaTx: v('seatx'), reg: v('reg'), halo: v('halo'), ink: v('ink'), case: v('land'), ok: v('ok'), warn: v('wn'), here: v('here'), hereGlow: v('here') + '33' }; };
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { cols(); paint(); });
  function size() { const r = cv.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(3, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  // 上のパネル・シートに隠れていないところ
  function inset() { const wide = isW(), b = $('body').getBoundingClientRect(), t = $('top').getBoundingClientRect(), d = $('detail');
    if (wide) return { l: 384 + 20, r: (isW3() && !d.hidden ? 392 : 0) + 20, t: 24, b: 24 };
    const top = $('top').hidden || !t.height ? 20 : t.bottom; return { l: 14, r: 14, t: top, b: Math.max(60, H - b.top + 12) }; }
  // 「自分で引く」のボタンを、ルートの駅に重ならないほうの角に置く(スマホ)
  function corner(t) { const f = $('fab'); if (isW()) { f.style.left = ''; return; } const y1 = $('body').getBoundingClientRect().top, y0 = y1 - 66, on = ui.cur && view() === 'find' ? ui.cur.stops.map((s) => M.xy(s[0])).map((q) => [(q[0] - t.x) * t.k, (q[1] - t.y) * t.k]).filter((q) => q[1] > y0 - 8 && q[1] < y1 + 8) : [], n = (a, b) => on.filter((q) => q[0] > a - 56 && q[0] < b + 10).length, l = n(W - 156, W) > n(12, 156); f.style.left = l ? '12px' : ''; f.style.right = l ? 'auto' : '12px'; f.style.flexDirection = l ? 'row' : ''; }
  function target(bx, pd) { const i = inset(), w = Math.max(80, W - i.l - i.r), h = Math.max(80, H - i.t - i.b), px = Math.min(64, w * .12), py = Math.min(26, h * .07), bw = Math.max(bx[2] - bx[0], pd || 16), bh = Math.max(bx[3] - bx[1], pd || 16);
    const k = Math.min((w - px * 2) / bw, (h - py * 2) / bh, 13), cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2; return { k, x: cx - (i.l + w / 2) / k, y: cy - (i.t + h / 2) / k }; }
  function go(t, quick) { cancelAnimationFrame(anim); if (!cam || quick || calm.matches) { cam = t; return paint(); }
    const a = Object.assign({}, cam), t0 = performance.now(), mid = (v) => [v.x + W / 2 / v.k, v.y + H / 2 / v.k], ca = mid(a), cb = mid(t);
    const f = (n) => { const u = Math.min(1, (n - t0) / 420), e = 1 - Math.pow(1 - u, 3), k = a.k * Math.pow(t.k / a.k, e), c = [ca[0] + (cb[0] - ca[0]) * e, ca[1] + (cb[1] - ca[1]) * e]; cam = { k, x: c[0] - W / 2 / k, y: c[1] - H / 2 / k }; draw(); if (u < 1) anim = requestAnimationFrame(f); }; anim = requestAnimationFrame(f); }
  function show(r) { fit(); cancelAnimationFrame(pt); if (!r || calm.matches) { prog = 1; return paint(); } prog = 0; const t0 = performance.now(), T = 650; const f = (n) => { const u = Math.min(1, (n - t0) / T); prog = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; paint(); if (u < 1) pt = requestAnimationFrame(f); }; pt = requestAnimationFrame(f); }
  function fit(quick) { if (cam && !isW() && $('body').classList.contains('open')) return; const v = view(); let b = M.ALL; if (ui.moved) { ui.moved = false; render(); }
    if (v === 'ride' && ride && byId(ride.id)) { const r = byId(ride.id), p = ridePos(r); b = M.box(p.done ? [].concat(...M.legs(r).map((l) => l.pts)) : M.legs(r)[p.i].pts); }
    else if (v === 'make') { const s = E.steps(ui.mk.from, ui.mk.pcs, cond.ic); b = M.box(s ? [M.xy(s.at), M.xy(ui.mk.from)].concat(s.cands.map((c) => M.xy(c.to)), s.route ? s.route.hopSt.map(M.xy) : []) : [M.xy(ui.mk.from)]); }
    else if (ui.cur && v !== 'log') b = M.box([].concat(...M.legs(ui.cur).map((l) => l.pts)));
    else b = M.box([M.ALL.slice(0, 2), M.ALL.slice(2)].concat(v === 'log' ? ridden.flatMap((id) => { const r = byId(id); return r ? r.hopSt.map(M.xy) : []; }) : [M.xy(cond.from), M.xy(cond.to)])); // 遠くの駅(松本など)のときは、そこまで入れる
    const t = target(b); corner(t); go(t, quick); }
  function opts() { const v = view(), o = { w: W, h: H, v: cam, col: C, font: F, regions: true }, mark = {};
    if (v === 'ride' && ride && byId(ride.id)) { const r = byId(ride.id), p = ridePos(r); return Object.assign(o, { route: r, dim: p.done ? null : p.i, here: [p.i, p.f], regions: false }); }
    if (v === 'log') { const seen = new Set(), l = []; ridden.forEach((id) => { const r = byId(id); if (r) r.legs.forEach((x, i) => { for (let h = r.stopHop[i]; h < r.stopHop[i + 1]; h++) { const k = r.hopKeys[h]; if (!seen.has(k)) { seen.add(k); l.push({ c: x[3], pts: M.hopLine(Math.floor(k / 1000), k % 1000) }); } } }); }); return Object.assign(o, { rider: l }); }
    if (v === 'make') { const s = E.steps(ui.mk.from, ui.mk.pcs, cond.ic); if (s) return Object.assign(o, { trail: s.route ? M.legs(s.route) : [], cands: s.cands.map((c) => ({ to: c.to, ok: c.ok, pts: M.pcLine(c.pc) })), ends: s.at === ui.mk.from ? [ui.mk.from] : [ui.mk.from, s.at], regions: false }); }
    cond.mustSt.forEach((n) => { mark[n] = 'yes'; }); cond.noSt.forEach((n) => { mark[n] = 'no'; });
    return Object.assign(o, { route: ui.cur, prog, mark }, ui.cur ? {} : { ends: cond.from === cond.to ? [cond.from] : [cond.from, cond.to] }); }
  function draw() { if (!cam || !W) return; g.setTransform(dpr, 0, 0, dpr, 0, 0); M.draw(g, opts()); }
  function paint() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
  // 指・マウス: 1本で動かす、2本・ホイールで拡大、押すと駅や線
  const pts = new Map(); let moved = 0, last = 0;
  const movedNow = () => { if (!ui.moved) { ui.moved = true; render(); } }; // 動かしたら「全体を表示」のボタンを出す
  const zoom = (f, x, y) => { const k = Math.max(2, Math.min(34, cam.k * f)); cam = { k, x: cam.x + x / cam.k - x / k, y: cam.y + y / cam.k - y / k }; draw(); movedNow(); };
  cv.addEventListener('pointerdown', (e) => { cancelAnimationFrame(anim); try { cv.setPointerCapture(e.pointerId); } catch (x) {} pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; closePop(); });
  cv.addEventListener('pointermove', (e) => { const p = pts.get(e.pointerId); if (!p) return; const n = [e.clientX, e.clientY];
    if (pts.size === 1) { moved += Math.hypot(n[0] - p[0], n[1] - p[1]); if (moved > 6) { cam.x -= (n[0] - p[0]) / cam.k; cam.y -= (n[1] - p[1]) / cam.k; paint(); movedNow(); } }
    else { const o = [...pts.entries()].find((q) => q[0] !== e.pointerId)[1], d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(n[0] - o[0], n[1] - o[1]); moved = 99; if (d0 > 10) zoom(d1 / d0, (n[0] + o[0]) / 2, (n[1] + o[1]) / 2); cam.x -= (n[0] - p[0]) / 2 / cam.k; cam.y -= (n[1] - p[1]) / 2 / cam.k; }
    pts.set(e.pointerId, n); });
  const up = (e) => { if (!pts.delete(e.pointerId) || pts.size || e.type !== 'pointerup' || moved > 6) return;
    const now = Date.now(), x = e.clientX, y = e.clientY; if (now - last < 300) { last = 0; closePop(); return go({ k: Math.min(34, cam.k * 2), x: cam.x + x / cam.k - x / Math.min(34, cam.k * 2), y: cam.y + y / cam.k - y / Math.min(34, cam.k * 2) }); }
    last = now; tap([cam.x + x / cam.k, cam.y + y / cam.k], x, y); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); closePop(); if (e.ctrlKey || !e.deltaX || Math.abs(e.deltaY) > 30) zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0022)), e.clientX, e.clientY); else { cam.x += e.deltaX / cam.k; cam.y += e.deltaY / cam.k; paint(); } }, { passive: false });
  function tap(p, x, y) { const v = view(), tol = 20 / cam.k;
    if (v === 'make') { const s = E.steps(ui.mk.from, ui.mk.pcs, cond.ic); let b = null; s.cands.forEach((c) => { const q = M.xy(c.to), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < 34 / cam.k && (!b || d - (c.ok ? 6 / cam.k : 0) < b.d)) b = { c, d: d - (c.ok ? 6 / cam.k : 0) }; }); if (b && b.c.ok) { ui.mk.pcs.push(b.c.pc); render(); fit(); } else if (b) toast(b.c.to + 'へは行けない。' + b.c.why); return; }
    if (v !== 'find' && v !== 'route' && v !== 'list') return;
    const h = M.hit(p, tol, cam.k < 8.5); if (h) return openPop(h, x, y);
    const rg = Object.keys(M.REGION).find((n) => { const q = M.REGION[n]; return Math.abs(q[0] - p[0]) * cam.k < 42 && Math.abs(q[1] - p[1]) * cam.k < 24; }); if (rg) openPop({ reg: rg }, x, y); }
  addEventListener('resize', () => { size(); render(); fit(true); });
  document.fonts.addEventListener('loadingdone', paint);
  return { init() { cols(); size(); fit(true); document.fonts.load('800 14px Murecho', '横浜東神奈川').then(paint, () => {}); }, show, fit, paint, font: F, where: (q) => [(q[0] - cam.x) * cam.k, (q[1] - cam.y) * cam.k] }; // where: 地図の場所 → 画面の点(試験用)
})();

/* ===== 部品 ===== */
const I = { cond: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5', x: 'M6 6l12 12M18 6L6 18', swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4', mark: 'M6 4h12v16l-6-4.5L6 20z', share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6', pen: 'M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4', fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', find: 'M4 18c5 0 3-11 8-11s3 7 8 7M4 18h.01M20 14h.01', ride: 'M7 4h10a2 2 0 012 2v9a2 2 0 01-2 2H7a2 2 0 01-2-2V6a2 2 0 012-2zM5 11h14M8.5 14h.01M15.5 14h.01M8 17l-2 3M16 17l2 3', log: 'M5 12.5l4.5 4.5L19 7', more: 'M5 12h.01M12 12h.01M19 12h.01', chev: 'M9 5l7 7-7 7', back: 'M15 5l-7 7 7 7', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', down: 'M6 9l6 6 6-6', loc: 'M12 21s7-6.5 7-12a7 7 0 10-14 0c0 5.500 7 12 7 12zM12 11.500h.01' };
const ic = (n, w) => `<svg class="i" aria-hidden="true" viewBox="0 0 24 24"${w ? ` style="stroke-width:${w}"` : ''}><path d="${I[n]}"/></svg>`;
const ribbon = (r) => `<span class="rb" aria-hidden="true">${r.legs.map((l) => `<i style="flex:${Math.max(.5, l[5].km)} 1 0;background:${l[3]}"></i>`).join('')}</span>`;
const thumb = (r) => { const b = M.box([M.ALL.slice(0, 2), M.ALL.slice(2)].concat(...M.legs(r).map((l) => l.pts))); return `<svg class="th" aria-hidden="true" viewBox="${b[0] - 5} ${b[1] - 4} ${b[2] - b[0] + 10} ${b[3] - b[1] + 8}" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${M.netD}" style="stroke:var(--net)" stroke-width="1.3" opacity=".6"/>${M.legs(r).map((l) => `<path d="${M.pathD(l.pts)}" stroke="${l.c}" stroke-width="5"/>`).join('')}<circle cx="${M.xy(r.from)[0]}" cy="${M.xy(r.from)[1]}" r="4.600" style="fill:var(--ink)"/></svg>`; };
const tags = (r, i) => (r.gray ? '<span class="tag">グレー</span>' : '') + (odd(r) ? '<span class="tag">ふつうの大回りではない</span>' : '') + '';
const viaRow = (r, top) => `<span class="via"><span>${top || ''}${tags(r)}${esc(r.via)}</span>${rare(r) ? `<small>1時間1本×${rare(r)}</small>` : ''}</span>`;
const bigKm = (r) => `<span class="big"><b>${Math.round(r.km)}</b><i>km</i><span class="r"><span><small>時間</small>約${half(baseMin(r))}</span><span><small>乗換</small>${xf(r)}回</span></span></span>`;
const isSv = (id) => saved.some((s) => s.id === id);
const lenOf = (n) => { let w = 0; for (const c of n) w += /[ -~]/.test(c) ? .55 : 1; return w; };
const nmSize = (n) => { const l = lenOf(n); return l <= 3 ? 23 : l <= 4 ? 21 : l <= 5 ? 18 : l <= 6 ? 15.500 : l <= 7 ? 13.500 : 11.500; };
const okTxt = (r) => r.gray ? `<p class="warn">グレー：途中で通った${esc(r.to)}で最後に降りる「6の字」です。${esc(r.to)}を2回通るので、「重複しない」という決まりに合いません。Suicaでは乗れません。</p>` : odd(r) ? '<p class="warn">末期モード：同じ駅を、停まらずに2回通ります(線路は別)。正規の大回りにはなりません。</p>' : '';
const seg = (items, on, act) => `<div class="seg" role="group">${items.map((t, i) => `<button type="button" data-a="${act}" data-v="${i}" aria-pressed="${on === i}">${t}</button>`).join('')}</div>`;

/* ===== 「通る・通らない」を1つにまとめる(方面・路線・駅) ===== */
const KEYS = { reg: ['want', 'avoid'], line: ['mustLine', 'noLine'], st: ['mustSt', 'noSt'] };
const stateOf = (k, n) => (cond[KEYS[k][0]].includes(n) ? 'yes' : cond[KEYS[k][1]].includes(n) ? 'no' : '');
const WORD = { reg: ['行きたい', 'さけたい'], line: ['かならず乗る', '乗らない'], st: ['かならず通る', '通らない'] };
const passList = () => { const o = []; ['reg', 'line', 'st'].forEach((k) => KEYS[k].forEach((c, i) => cond[c].forEach((n) => o.push({ k, n, v: i ? 'no' : 'yes' })))); if (cond.noThru) o.push({ k: 'thru', n: '常磐線の直通', v: 'no' }); return o; };
function setPass(k, n, v, quiet) { const before = JSON.parse(JSON.stringify(cond)), r = ui.cur;
  if (k === 'thru') setCond({ noThru: v === 'no' });
  else { const [y, x] = KEYS[k], was = stateOf(k, n), o = { [y]: cond[y].filter((q) => q !== n), [x]: cond[x].filter((q) => q !== n) }; if (v && was !== v) o[v === 'yes' ? y : x].push(n); setCond(o); v = was === v ? '' : v; }
  const msg = k === 'thru' ? (v ? '直通をやめて、乗りかえる形にしました' : '直通も使うようにしました') : v ? n + (k === 'reg' ? (v === 'yes' ? 'に行くルートにしました' : 'をさけるルートにしました') : k === 'line' ? (v === 'yes' ? 'に乗るルートにしました' : 'に乗らないルートにしました') : v === 'yes' ? 'を通るルートにしました' : 'を通らないルートにしました') : n + 'の指定をはずしました';
  search(quiet ? {} : { near: r || undefined, msg, before }); }
const passBtns = (k, n) => `<button type="button" class="ab" data-a="pass" data-k="${k}" data-n="${esc(n)}" data-v="yes" aria-pressed="${stateOf(k, n) === 'yes'}">${WORD[k][0]}</button><button type="button" class="ab" data-a="pass" data-k="${k}" data-n="${esc(n)}" data-v="no" aria-pressed="${stateOf(k, n) === 'no'}">${WORD[k][1]}</button>`;
function openPop(h, x, y) { const p = $('pop'); let s = `<button type="button" class="x" data-a="popx" aria-label="閉じる">${ic('x')}</button>`;
  if (h.st) { const n = h.st, fixed = n === cond.from || n === cond.to;
    s += `<h3>${esc(n)}<small>${esc(YOMI[n] || '')}</small></h3>${fixed ? '' : `<div class="rw">${passBtns('st', n)}</div>`}<div class="rw">${n === cond.from ? '' : `<button type="button" class="ab" data-a="setfrom" data-n="${esc(n)}">ここから出発</button>`}${n !== cond.to && tkAny(cond.from, n) ? `<button type="button" class="ab" data-a="setto" data-n="${esc(n)}">ここまで ${tkAny(cond.from, n).fare}円</button>` : ''}</div>`; }
  else if (h.reg) s += `<h3>${esc(h.reg)}<small>方面</small></h3><div class="rw">${passBtns('reg', h.reg)}</div>`;
  else { const D = E.data.segs.find((q) => q.id === h.seg.id), ns = uniq(D.svc.map((q) => ((E.data.through || {})[q[0]] || {})[D.id] || E.data.svc[q[0]].n)); s += `<h3>${esc(D.st[0][0])}〜${esc(D.st[D.st.length - 1][0])}<small>${esc(D.line)}</small></h3><ul>${ns.map((n) => `<li class="rw"><span><i class="cd" style="background:${LCOL[n] || '#888'}"></i>${esc(n)}</span>${passBtns('line', n)}</li>`).join('')}</ul>`; }
  p.innerHTML = s; p.hidden = false; const w = p.offsetWidth, hh = p.offsetHeight, L = isW() ? 396 : 12; p.style.left = Math.max(L, Math.min(innerWidth - w - 12, x - w / 2)) + 'px'; p.style.top = (y + 22 + hh < innerHeight - 70 ? y + 22 : Math.max(12, y - hh - 22)) + 'px'; }
function closePop() { $('pop').hidden = true; }

/* ===== 画面 ===== */
const mW = matchMedia('(min-width:760px)'), m3 = matchMedia('(min-width:1180px)'), isW = () => mW.matches, isW3 = () => m3.matches;
const route0 = () => { const p = location.hash.replace(/^#\/?/, '').split('/'); let id = p.slice(1).join('/'); try { id = decodeURIComponent(id); } catch (e) {} return [({ '': 'home', search: 'list', saved: 'log', guide: 'more', detail: 'home', from: 'home', station: 'home' })[p[0]] || p[0], id]; };
const view = () => { const v = route0()[0]; return ['home', 'find', 'route', 'list', 'ride', 'log', 'make', 'more', 'show'].includes(v) ? (v === 'show' ? 'ride' : v) : 'home'; };
const html = new Map();
function put(el, s) { if (html.get(el) === s) return false; html.set(el, s); const sc = el.querySelector('.sc'), y = sc ? sc.scrollTop : 0; el.innerHTML = s; const n = el.querySelector('.sc'); if (n && el.dataset.v === view()) n.scrollTop = y; return true; }

const signHtml = () => { const t = tkOf(cond.from, cond.to) || { fare: 0 };
  const b = (n, a, l) => `<button type="button" data-a="${a}" aria-label="${l} ${esc(n)}。押すと変える"><b style="font-size:${nmSize(n)}px">${esc(n)}</b><small>${esc(YOMI[n] || '')}</small></button>`;
  return `<div class="sign">${b(cond.from, 'from', '出発駅')}<button type="button" class="sw" data-a="swap" aria-label="出発と到着を入れかえる">${ic('swap')}</button>${b(cond.to, 'to', '到着駅')}<div class="fare">${t.fare}<i>円</i><small>${cond.ic ? 'Suica' : 'きっぷ'}</small></div></div>`; };
const condMore = () => [cond.gray && 'グレーも出す', cond.mk && '末期モード', cond.fast && '速い列車を優先', cond.exp && '特急・グリーン', !cond.rare && '少ない路線なし', cond.prev && '前のルートを避ける'].filter(Boolean);
const chipHtml = () => { const more = condMore(), t = (s) => s.replace(/^0/, '');
  const c = (p, s) => `<button type="button" class="chip" data-a="cond" data-p="${p}">${s}</button>`;
  return `<div class="chips"><a href="#/" class="chip" aria-label="最初の画面（きっぷ）にもどる">${ic('back')}きっぷ</a><button type="button" class="chip m" data-a="cond" data-p="">${ic('cond')}条件</button>${passList().map((p) => `<button type="button" class="chip" data-a="unpass" data-k="${p.k}" data-n="${esc(p.n)}" aria-label="${esc(p.n)}の指定をはずす"><span class="${p.v}">${p.v === 'yes' ? '○' : '×'}</span>${esc(p.n)}${ic('x')}</button>`).join('')}${c('time', t(cond.start) + '〜' + t(cond.end))}${c('len', LENS[cond.len])}${c('xfer', '乗換' + cond.xfer + '回まで')}${more.map((m) => c('train', m)).join('')}</div>`; };
const sortSel = () => `<label class="sel">${SORTS[ui.sort]}${ic('down')}<select data-c="sort" aria-label="並べかえ">${SORTS.map((s, i) => `<option value="${i}"${i === ui.sort ? ' selected' : ''}>${s}</option>`).join('')}</select></label>`;
const emptyTx = () => ui.why || 'この条件に合うルートはありません';
const sgHtml = () => (ui.rs.length >= cond.keep && cond.keep < 64 && cond.len !== 3 ? `<button type="button" class="sg" data-a="more8">もっと出す<b>＋8件</b></button>` : '') + ui.sg.map((s, i) => `<button type="button" class="sg" data-a="sg" data-v="${i}">${esc(s.label)}<b>${s.o.from || s.o.to ? '' : '＋'}${s.g}件</b></button>`).join('');
const partial = () => (ui.partial ? '<p class="warn" style="padding:8px 0">探す数の上限に達したので、候補は一部です。条件をしぼると、ほかのルートも出ます。</p>' : '');
const idx = () => (ui.cur ? ui.rs.findIndex((r) => r.id === ui.cur.id) : -1);
const goBtn = (r) => `<button type="button" class="b2 sq" data-a="save" data-id="${esc(r.id)}" aria-pressed="${isSv(r.id)}" aria-label="保存">${ic('mark')}</button>`;

/* ===== 最初の画面: きっぷ・時間・方面を決めて、結果へ進む =====
   時刻と件数は後から書きこむ(時刻を選んでいる途中で入力欄を作りなおさないように) */
const HREG = [['群馬', 58, 50], ['栃木', 150, 24], ['茨城', 248, 52], ['埼玉', 106, 96], ['成田・銚子', 268, 120], ['房総', 214, 226], ['多摩', 56, 142], ['神奈川', 88, 214]]; // 略図(342×300)の上の場所
function paperTicket() { const d = today(), a = cond.from, b = cond.to, n = a.length + b.length, big = n <= 6, fs = big ? 30 : Math.max(11, Math.round(198 / n)), t = tkOf(a, b) || { fare: 0 };
  const st = (s, k, l) => { const e = !big ? .08 : s.length <= 2 ? 1 : .45; return `<button type="button" data-a="${k}" aria-label="${l} ${esc(s)}。押すと変える"><span style="letter-spacing:${e}em;margin-right:-${e}em">${esc(s)}</span></button>`; };
  return `<section class="tkw" aria-label="きっぷ"><div class="tic"><span class="band"></span><span class="t1">乗車券</span>
<span class="t2" style="font-size:calc(${fs}*var(--u))">${st(a, 'from', '出発駅')}<svg aria-hidden="true" viewBox="0 0 26 14" fill="currentColor"><path d="M0 5h16V0l10 7-10 7V9H0z"/></svg>${st(b, 'to', '到着駅')}</span>
<span class="t3">経由：${a === b ? '一周' : '－－－'}</span><span class="t4"><span><b>${d.getMonth() + 1}</b>月<b>${d.getDate()}</b>日当日限り有効</span><span class="yen">￥${t.fare}</span></span><span class="t5">下車前途無効</span>
<span class="t6"><span>${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}<br><b>00000-00</b></span><span>大回りジェネレータ発行</span></span></div>
<p class="note">駅名を押すと、出発駅・到着駅を変えられます${t.band ? `<br>営業キロ ${t.km}km（${t.band[0]}〜${t.band[1]}kmの区分）の${cond.ic ? 'IC' : 'きっぷ'}運賃です` : ''}</p></section>`; }
function regMap() { const o = E.xy(cond.from).map((v, i) => Math.max(8, Math.min(i ? 292 : 334, v))), p = (x, y) => `left:${x / 3.42}%;top:${y / 3}%`;
  return `<div class="rgm"><svg aria-hidden="true" viewBox="0 0 342 300">${HREG.map(([n, x, y]) => { const s = stateOf('reg', n); return s === 'yes' ? `<circle cx="${x}" cy="${y}" r="40" class="yes"/>` : ''; }).join('')}<path d="${E.netPath}"/><circle cx="${o[0].toFixed(1)}" cy="${o[1].toFixed(1)}" r="6" class="o"/></svg><b style="${p(Math.max(6, Math.min(270, o[0] + 7)), Math.max(0, o[1] - 24))}">${esc(cond.from)}</b>${HREG.map(([n, x, y]) => { const s = stateOf('reg', n); return `<button type="button" class="${s}" data-a="hreg" data-n="${esc(n)}" aria-pressed="${!!s}" aria-label="${esc(n)}${s ? '（' + (s === 'yes' ? '行きたい' : 'さけたい') + '）' : ''}" style="${p(x, y)}">${s === 'yes' ? '✓ ' : ''}${esc(n)}</button>`; }).join('')}</div>`; }
function homeHtml() { const rest = [LENS[cond.len], '乗換' + cond.xfer + '回まで'].concat(passList().filter((q) => q.k !== 'reg').map((q) => (q.v === 'yes' ? '○' : '×') + q.n), condMore()).join('・');
  const lk = (at, t, s) => `<${at} class="lk"><span>${t}<small>${esc(s)}</small></span>${ic('chev')}</${at.split(' ')[0]}>`, tm = (k, l) => `<label class="tmb"><b></b><input type="time" data-c="${k}" aria-label="${l}の時刻"></label>`;
  return `<div class="sc"><div class="hw"><div class="h1c"><header><h1>大回り</h1><p>きっぷ1枚で、どこまで遠回りする？</p><a href="#/log">保存したルート</a></header>${paperTicket()}
<section aria-label="使える時間" class="tmr"><h2>使える時間</h2><div>${tm('start', '出発')}<span>から</span>${tm('end', '帰着')}<span>まで</span><small></small></div></section></div>
<section class="h2c" aria-label="方面"><div class="rowh"><h2>どっち方面へ行く？</h2><div class="seg" role="group" aria-label="押したときの動き">${[['yes', '行きたい'], ['no', 'さけたい']].map((x) => `<button type="button" data-a="htap" data-v="${x[0]}" aria-pressed="${ui.tap === x[0]}">${x[1]}</button>`).join('')}</div></div>${regMap()}<p class="note">えらばなければ、方面はおまかせになります。</p></section>
<div class="h3c">${lk('button type="button" data-a="cond" data-p=""', '詳細条件', rest)}${lk('a href="#/make"', 'ルートを自分で作る', '路線図をなぞって組み立てる')}${lk('a href="kiosk.html"', '券売機モード', '券売機の画面で、きっぷを買う流れで探す')}</div>
<div class="h4c"><a class="go" href="#/find"></a></div></div></div>`; }
function drawHome(on) { const h = $('home'); h.hidden = !on; ['top', 'body', 'fab', 'map', 'detail'].forEach((k) => { $(k).inert = on; }); if (!on) return; h.dataset.v = 'home'; put(h, homeHtml());
  h.querySelectorAll('.tmb').forEach((l) => { const i = l.querySelector('input'), t = cond[i.dataset.c]; l.querySelector('b').textContent = t; if (i.value !== t && document.activeElement !== i) i.value = t; });
  const m = (t) => +t.slice(0, 2) * 60 + +t.slice(3), w = m(cond.end) - m(cond.start), n = ui.rs.length; h.querySelector('.tmr small').textContent = w > 0 ? dur(w) : '時刻を見直してください';
  h.querySelector('.go').innerHTML = ui.busy ? 'さがしています' : n ? `<b>${n}</b>ルートを見る` : `<span>0ルート<small>${esc(ui.why || '')}</small></span>`; }

const V = {};
// スマホの「さがす」: ルートを1枚ずつ横にめくる。めくると後ろの路線図も変わる
V.find = () => { const rs = ui.rs, i = idx(), r = ui.cur;
  if (!rs.length && !(r && i < 0)) return { c: 'find', h: ui.busy ? `<div class="grab"></div><div class="ph"><span>さがしています</span></div><div class="pg busy"><div class="rc" style="padding-bottom:22px"><span class="big"><b style="color:var(--bd)">---</b><i>km</i></span><span class="rb"></span><span class="via">&nbsp;</span></div></div>` : `<div class="grab"></div><div class="sc" style="padding:0 18px 14px"><p class="empty">${emptyTx()}</p>${sgHtml()}</div><div class="ft"><button type="button" class="go" data-a="cond" data-p="">条件を変える</button></div>` };
  const tail = i >= 0 && (sgHtml() || ui.partial) ? `<div style="max-height:142px;overflow:auto">${partial()}${sgHtml()}</div>` : '', cards = i >= 0 ? rs : [r].concat(rs);
  return { c: 'find' + (ui.busy ? ' busy' : ''), h: `<button type="button" class="grab" data-a="open" aria-label="旅程を開く"></button><div class="ph"><span id="cnt">${cntTx()}</span>${sortSel()}<a href="#/list" class="sel">${ic('list')}一覧</a></div>
<div class="sc"><div class="pg" id="pg">${cards.map((q) => `<button type="button" class="rc" data-a="open" data-r="${esc(q.id)}" aria-label="${Math.round(q.km)}kmのルートの旅程を開く">${bigKm(q)}${ribbon(q)}${viaRow(q)}</button>`).join('')}${tail}</div></div>
<div class="ft">${r ? goBtn(r) : ''}<button type="button" class="b2" data-a="open">旅程</button><button type="button" class="go" data-a="go">このルートで行く</button></div>` }; };
const cntTx = () => { const i = idx(), n = ui.rs.length; return ui.busy ? 'さがしています' : i < 0 ? '選んだルート' : `${i + 1}<span class="n"> / ${n}ルート</span>`; };
const rowHtml = (r, top) => `<button type="button" class="lr" data-a="pick" data-r="${esc(r.id)}" aria-current="${!!ui.cur && ui.cur.id === r.id}">${thumb(r)}<span><span class="big"><b>${Math.round(r.km)}</b><i>km</i><span class="r"><span>約${half(baseMin(r))}</span><span>乗換${xf(r)}回</span></span></span>${ribbon(r)}${viaRow(r, top)}</span></button>`;
V.list = () => ({ c: 'open', h: `<div class="grab"></div><div class="ph" style="padding-left:18px"><span>${ui.busy ? 'さがしています' : ui.rs.length + 'ルート'}</span>${sortSel()}${isW() ? '' : `<a href="#/find" class="sel" aria-label="一覧を閉じる">${ic('x')}</a>`}</div><div class="sc">${partial()}${ui.rs.length ? ui.rs.map((r) => rowHtml(r)).join('') : ui.busy ? '<div class="sk" style="height:88px;margin:12px 0"></div>'.repeat(3) : `<p class="empty">${emptyTx()}</p>`}${sgHtml()}</div>` });

const ticket = (r) => { const p = E.ticket(r.from, r.to, false), c = r.loop ? null : E.ticket(r.from, r.to, true), u = useIc(r), a = u && c ? c : p, b = u && c ? p : r.gray ? null : c, d = today();
  return `<section class="tkt" aria-label="買うきっぷ"><small>${u ? 'Suicaで入る' : '乗車券を買う'}</small><small style="text-align:right">${b && b.fare != null ? (u ? '紙のきっぷ ' : 'Suica ') + b.fare + '円' : ''}</small><b>${esc(r.from)} → ${esc(toTx(r.from, r.to))}</b><span class="y">${a ? a.fare : 0}円</span><small class="w">${d.getMonth() + 1}月${d.getDate()}日当日限り有効・途中で改札は出られない<br>経由：${esc(E.keiyu(r).join('・'))}</small></section>`; };
const ax = (c, h) => `<div class="l ax"><span></span><span class="rail"><i style="background:${c}"></i></span><div>${h}</div></div>`;
function itin(r) { const n = r.stops.length - 1; let h = '';
  r.stops.forEach((s, i) => { const k = 's' + i, end = i === 0 || i === n, on = ui.row === k;
    h += `<div class="s${i === 0 ? ' a' : ''}"><span class="km">${i ? s[1] : ''}</span><span class="rail">${i ? `<i class="u" style="background:${r.legs[i - 1][3]}"></i>` : ''}${i < n ? `<i class="d" style="background:${r.legs[i][3]}"></i>` : ''}<b></b></span><span class="nm"><b>${esc(s[0])}</b><small>${i === 0 ? '改札に入る' : i === n ? 'ここではじめて改札を出る' : ''}</small></span>${end ? '<span></span>' : `<button type="button" class="dots" data-a="row" data-v="${k}" aria-expanded="${on}" aria-label="${esc(s[0])}を変える">${ic('more', 3.4)}</button>`}</div>`;
    if (on) h += ax(r.legs[i][3], passBtns('st', s[0]));
    if (s[2]) h += `<div class="l"><span></span><span class="rail">${i < n ? `<i style="background:${r.legs[i][3]}"></i>` : ''}</span><span class="bd"><small>${esc(s[2])}</small></span><span></span></div>`;
    if (i < n) { const l = r.legs[i], x = l[5] || {}, kk = 'l' + i, o2 = ui.row === kk, ex = exOn(r).filter((e) => e.lg.includes(i));
      h += `<div class="l"><span></span><span class="rail"><i style="background:${l[3]}"></i></span><span class="bd"><b>${esc(line(l))}</b>　${esc(l[1])}<small>約${dur(l[2])}${x.tph ? '・' + E.tphTxt(x.tph) : ''}</small>${x.warn ? `<span class="warn">${esc(x.warn)}</span>` : ''}${ex.map((e) => `<span class="tag" style="color:#fff;background:${e.c}">${e.kind === 'g' ? 'グリーン車' : esc(e.name)}</span>`).join('')}</span><button type="button" class="dots" data-a="row" data-v="${kk}" aria-expanded="${o2}" aria-label="${esc(l[0])}を変える">${ic('more', 3.4)}</button></div>`;
      if (o2) h += ax(l[3], `${x.ln.length > 1 ? x.ln.map((n) => `<span class="abn">${esc(n)}</span>${passBtns('line', n)}`).join('') : passBtns('line', x.ln[0])}${l[0] === '常磐線' ? `<button type="button" class="ab" data-a="thru" aria-pressed="${cond.noThru}">直通をやめて乗りかえる</button>` : ''}<a class="ab" target="_blank" rel="noopener" href="https://transit.yahoo.co.jp/search/result?from=${encodeURIComponent(r.stops[i][0])}&amp;to=${encodeURIComponent(r.stops[i + 1][0])}">時刻を調べる</a>`); } });
  return `<section class="it" aria-label="旅程">${h}</section>`; }
V.route = (side) => { const r = ui.cur; if (!r) return { c: 'open', h: `<div class="grab"></div><div class="sc"><p class="empty">${ui.busy ? 'さがしています' : 'ルートを選んでください'}</p></div>` };
  const ov = E.overlap(r, ridden).list, a = baseMin(r), t = rtk(r);
  return { c: 'open', h: `<button type="button" class="grab" data-a="shut" aria-label="旅程を閉じる"></button><div class="sc">${side ? '' : `<div class="rowh" style="margin:0 -8px"><a href="#/find" class="ab" style="background:none;padding:0 8px 0 0">${ic(isW() ? 'back' : 'down')}${isW() ? '一覧' : '路線図'}</a><button type="button" class="ab" style="background:none" data-a="share">${ic('share')}共有</button></div>`}
<div class="rowh"><h1 class="h1">${esc(r.title.replace(/。$/, ''))}</h1>${side ? `<button type="button" class="ab" data-a="share" style="background:none;padding:0">${ic('share')}共有</button>` : ''}</div>${okTxt(r)}<div class="st4"><span>距離<b>${r.km}<i>km</i></b></span><span>時間<b><i>約</i>${half(a).replace(/時間/, '<i>時間</i>')}</b></span><span>乗換<b>${xf(r)}<i>回</i></b></span><span>きっぷの<b>${Math.round(r.km / (t.km || 1))}<i>倍</i></b></span></div>
${ticket(r)}${itin(r)}${exHtml(r)}
<div style="margin-top:20px;border-top:1px solid var(--bd)">${r.mk ? '' : `<button type="button" class="lk" data-a="mkfrom">${ic('pen')}<span>路線図で引きなおす<small>最後の区間から戻して、別の線につなぐ</small></span>${ic('chev')}</button>`}<button type="button" class="lk" data-a="rode" data-id="${esc(r.id)}" aria-pressed="${ridden.includes(r.id)}">${ic('log')}<span>${ridden.includes(r.id) ? '乗った記録あり' : 'このルートに乗った'}<small>${ridden.includes(r.id) ? '押すと取り消す' : '乗りつぶしの地図に線が付きます'}</small></span></button></div>
${ov.length ? `<p class="note" style="margin-top:12px">前に乗った区間：${esc(ov.join('、'))}</p>` : ''}</div>
<div class="ft">${goBtn(r)}<button type="button" class="go" data-a="go">このルートで行く</button></div>` }; };

// グリーン車・特急: 使う区間を選んで、料金を足す(条件で「特急・グリーン車」を入れたときだけ)
const kmOf = (r, a, e) => Math.round(r.legs.slice(a, e).reduce((s, l) => s + l[5].km, 0) * 10) / 10; // 実際に乗るkm(折り返しの分も入る)
const exItems = (r) => { const o = []; E.greenUnits(r).forEach((u) => o.push({ k: 'g' + u.i, kind: 'g', a: u.a, b: u.b, km: u.km, name: u.lines.join('・'), fee: E.greenFee(u.km, true), alt: '紙・車内 ' + yen(E.greenFee(u.km, false)), lg: Array.from({ length: u.j - u.i + 1 }, (_, x) => u.i + x), c: '#1F8F3A' }));
  (E.expOptions(r) || []).forEach((e) => { const lg = []; for (let k = 0; k < r.legs.length; k++) if (r.stopHop[k] < e.j && r.stopHop[k + 1] > e.i) lg.push(k); o.push({ k: 'x' + e.id + e.i + '-' + e.j, kind: 'e', a: e.a, b: e.b, km: e.km, name: e.n, note: e.note, fee: e.fee, alt: e.car ? '車内 ' + yen(e.car) : e.gf ? 'グリーン料金こみ・通常期' : e.k === 'B' ? '指定席・通常期' : '指定席', lg, c: e.c }); }); return o; };
const exOn = (r) => (cond.exp ? exItems(r).filter((x) => (ui.ex[r.id] || {})[x.k]) : []);
function exHtml(r) { if (!cond.exp) return ''; const it = exItems(r), on = exOn(r), s = ui.ex[r.id] || {}, sum = on.reduce((t, x) => t + x.fee, 0), f = rtk(r).fare;
  return `<h2 class="h2">グリーン車・特急を使う区間</h2>${it.map((x) => `<button type="button" class="ex" data-a="ex" data-v="${esc(x.k)}" aria-pressed="${!!s[x.k]}"><em style="background:${x.c}">${x.kind === 'g' ? 'グリーン' : '特急'}</em><span><b>${esc(x.a)} → ${esc(x.b)}</b><small>${esc(x.name)}　${x.km}km${x.note ? '<br>' + esc(x.note) : ''}</small></span><span style="text-align:right"><b>${yen(x.fee)}</b><small>${x.alt}</small></span></button>`).join('') || '<p class="note">このルートにはありません。</p>'}${it.length ? `<div class="rowh"><span class="note">運賃 ${yen(f)} ＋ 料金 ${yen(sum)}</span><b style="font-size:20px;font-weight:800">${yen(f + sum)}</b></div>` : ''}`; }

/* 乗る: ride = { id, at:乗りはじめ, leg:いま乗っている区間, la:その区間に乗った時刻, done }。乗りかえるたびに押してもらい、そこから数え直すので、待ち時間でずれない */
// いまの場所: { i: 何本目の列車か, f: その列車で進んだ割合(0〜1) }。GPSは、その列車が通る駅のならび(折り返しの分も入る)のうち、いちばん近いところ
function ridePos(r) { const n = r.legs.length, i = Math.max(0, Math.min(n - 1, ride.leg || 0)); if (ride.done) return { i: n - 1, f: 1, done: true };
  if (ui.pos) { let b = null; r.legs.forEach((l, k) => { const st = l[5].st, cum = [0], at = []; for (let h = 0; h + 1 < st.length; h++) { const a = E.ll(st[h]), c = E.ll(st[h + 1]), q = Math.cos(a[0] * Math.PI / 180) * 111.3, bx = (c[1] - a[1]) * q, by = (c[0] - a[0]) * 111.3, px = (ui.pos[1] - a[1]) * q, py = (ui.pos[0] - a[0]) * 111.3, t = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by || 1))), len = Math.hypot(bx, by); at.push([Math.hypot(px - t * bx, py - t * by) + Math.abs(k - i) * .8, cum[h] + len * t]); cum.push(cum[h] + len); }
      at.forEach((x) => { if (!b || x[0] < b.d) b = { d: x[0], k, f: x[1] / (cum[cum.length - 1] || 1) }; }); });
    if (b && b.d < 4) return { i: b.k, f: b.f, gps: true }; }
  return { i, f: Math.min(.98, Math.max(0, (Date.now() - (ride.la || ride.at)) / 60000) / Math.max(1, r.legs[i][2])) }; }
V.ride = () => { const r = ride && byId(ride.id);
  if (!r) { const sv = saved.map((s) => byId(s.id)).filter(Boolean); return { c: 'half', h: `<div class="grab"></div><div class="sc"><h1 class="h1" style="margin:6px 0 4px">まだ出発していません</h1><p class="note">ルートを選んで「このルートで行く」を押すと、次の乗換までをここで案内します。電波がなくても動きます。</p>${sv.length ? `<h2 class="h2">保存したルートで行く</h2>${sv.map((q) => rowHtml(q)).join('')}` : ''}</div>${sv.length ? '' : '<div class="ft"><a class="go" href="#/">ルートをさがす</a></div>'}` }; }
  const p = ridePos(r), i = p.i, l = r.legs[i], n = r.legs.length, nx = r.stops[i + 1], nl = r.legs[i + 1], tot = kmOf(r, 0, n), lk = l[5].km, run = kmOf(r, 0, i) + lk * p.f, rem = lk * (1 - p.f), y = YOMI[nx[0]] || '';
  if (p.done) return { c: 'half', h: `<div class="grab"></div><div class="sc"><h1 class="h1" style="margin:6px 0 12px">${esc(r.to)}に着きました</h1><p class="pct">${r.km}<i>km</i></p><p class="note" style="margin:8px 0 14px">${esc(r.from)}から ${rtk(r).fare}円で、${n}本の列車に乗りました。</p>${ribbon(r)}</div><div class="ft"><button type="button" class="b2" data-a="ridend">記録しない</button><button type="button" class="go" data-a="ridelog">乗った記録をつける</button></div>` };
  return { c: 'half ride', h: `<button type="button" class="grab" data-a="tall" aria-label="広げる・もどす"></button><div class="sc"><p class="note" style="display:flex;gap:8px;align-items:center;margin:0 0 8px;color:var(--tx)"><i class="cd" style="background:${l[3]}"></i><span style="flex:1"><b style="font-weight:800">${esc(line(l))}</b>　${esc(l[1])}</span></p>
<div class="sta" aria-label="${i === n - 1 ? '降りる駅' : '次に乗りかえる駅'} ${esc(nx[0])}"><div class="a"><small>${i === n - 1 ? 'ここで降りる' : '次に乗りかえる駅'}</small><b${lenOf(nx[0]) > 6 ? ' style="font-size:28px"' : ''}>${esc(nx[0])}</b><small>${esc(y)}</small></div><div class="bar"><i style="background:${l[3]}"></i><i style="background:${nl ? nl[3] : 'var(--bd)'}"></i></div><div class="z"><span>${esc(r.stops[i][0])}</span><span>${nl ? esc(r.stops[i + 2][0]) : '改札を出る'}</span></div></div>
<div class="ato">あと<b>${Math.round(rem)}</b>km<span class="t"><small>${p.gps ? '現在地から' : '時間からの見積もり'}</small>約${dur(Math.max(1, Math.round((1 - p.f) * l[2])))}</span></div>
${nl ? `<div class="nx"><i style="background:${nl[3]}"></i><span><small>${esc(nx[0])}で乗りかえ</small><b>${esc(line(nl))}</b>　${esc(nl[1])}<small>${nl[5] && nl[5].tph ? E.tphTxt(nl[5].tph) + '。' : ''}約${dur(nl[2])}乗る</small></span></div>${nl[5] && nl[5].warn ? `<p class="warn" style="margin-top:8px">${esc(nl[5].warn)}</p>` : ''}${nx[2] ? `<p class="note" style="margin-top:6px">${esc(nx[2])}</p>` : ''}` : ''}
<div class="pr">${ribbon(r)}<b style="left:${Math.max(2, Math.min(98, run / tot * 100))}%"></b></div><p class="note" style="display:flex;justify-content:space-between"><span>${Math.round(run)}km 走った</span><span>残り ${Math.round(tot - run)}km</span></p>
<h2 class="h2">このあと</h2>${r.stops.slice(i + 2).map((s, k) => `<div class="rowh" style="border-bottom:1px solid var(--bd)"><b style="font-weight:800">${esc(s[0])}</b><span class="note" style="flex:1">${r.legs[i + 2 + k] ? esc(line(r.legs[i + 2 + k])) + 'へ' : '改札を出る'}</span><span class="note">あと${Math.round(kmOf(r, 0, i + 2 + k) - run)}km</span></div>`).join('')}
<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">${i ? `<button type="button" class="ab" data-a="legback">1つ前の列車にもどす</button>` : ''}<a class="ab" href="#/route/${encodeURIComponent(r.id)}">旅程を見る</a><button type="button" class="ab" data-a="ridend">乗るのをやめる</button></div></div>
<div class="ft"><button type="button" class="b2" data-a="show">係員に見せる</button><button type="button" class="go" data-a="leg">${i === n - 1 ? '着いた' : '乗りかえた'}</button></div>` }; };

V.log = () => { const c = E.coverage(ridden), pc = c.all ? Math.round(c.km / c.all * 1000) / 10 : 0, on = c.lines.filter((l) => l.km > 0), t = ymd(today());
  const lost = saved.filter((s) => !byId(s.id)), sv = saved.map((s) => { const r = byId(s.id); return r ? rowHtml(r, s.date ? `<span class="tag" style="color:var(--ok);background:var(--sf2)">${+s.date.slice(5, 7)}/${+s.date.slice(8)}${s.date >= t ? 'に乗る' : 'に乗った'}</span>` : '') : ''; }).join('');
  return { c: 'half', h: `<button type="button" class="grab" data-a="tall" aria-label="広げる・もどす"></button><div class="sc"><div class="rowh" style="align-items:flex-end;margin:4px 0 10px"><p class="pct">${pc}<i>%</i></p><p class="note" style="text-align:right">乗った区間<br><b style="color:var(--tx);font-size:16px;font-weight:800">${c.km} / ${c.all}km</b></p></div>${on.length ? on.map((l) => `<div class="ln"><span>${esc(l.line)}</span><span class="t"><i style="width:${Math.min(100, l.km / l.all * 100).toFixed(1)}%"></i></span><span>${l.km}/${l.all}km</span></div>`).join('') : '<p class="note">乗りおわって「乗った記録をつける」を押すと、路線図に色が付いていきます。</p>'}
<h2 class="h2">保存したルート</h2>${lost.length ? `${lost.map((s) => `<p class="warn">${esc(E.whyNotId(s.id))}</p>`).join('')}<button type="button" class="ab" data-a="droplost">一覧から消す</button>` : ''}${sv || '<p class="note">まだありません。ルートのしおりのボタンで保存できます。</p>'}<p class="note" style="margin-top:14px">記録と保存は、この端末の中だけにあります。</p></div>` }; };

V.make = () => { const m = ui.mk, s = E.steps(m.from, m.pcs, cond.ic), r = s.route;
  return { c: 'half', h: `<button type="button" class="grab" data-a="tall" aria-label="広げる・もどす"></button><div class="sc"><div class="rowh"><h1 class="h1">いま ${esc(s.at)}</h1><span style="font-weight:800;font-size:18px">${r ? r.km : 0}km</span></div><p class="note">${r ? '乗換' + (r.legs.length - 1) + '回・約' + dur(E.rideMins(r)) + '。' : ''}路線図の緑の駅を押して、線をつないでいきます。</p>
<h2 class="h2">次の駅</h2>${s.cands.map((c, i) => `<button type="button" class="sr" data-a="mkgo" data-v="${i}"${c.ok ? '' : ' disabled'}><span>${esc(c.to)}<small>${esc(c.ok ? c.line + '（' + c.lines.join('・') + '）' : c.why)}</small></span><span class="d">${c.km}km</span></button>`).join('') || '<p class="note">この先に行ける区間はありません。1つ戻してください。</p>'}
${s.ends.length ? `<h2 class="h2">ここで終われる</h2>${s.ends.map((e, i) => [e, i]).sort((a, b) => a[0].fare - b[0].fare).map(([e, i]) => `<button type="button" class="sr" data-a="mkend" data-v="${i}"><span>${esc(e.n)}で降りる<small>ここまで${e.km}km${e.gray ? '。グレー（6の字）・紙のきっぷだけ' : e.loop ? '。一周・紙のきっぷだけ' : ''}</small></span><span class="y">${e.fare}円</span></button>`).join('')}` : ''}</div>
<div class="ft"><button type="button" class="b2" data-a="mkundo"${m.pcs.length ? '' : ' disabled'}>1つ戻す</button><button type="button" class="b2" data-a="mkclear"${m.pcs.length ? '' : ' disabled'}>最初から</button><a class="go" href="#/" style="background:var(--sf2);color:var(--tx)">やめる</a></div>` }; };

const RULE_IC = [['乗れる日', '買った日だけ。0時をすぎても、改札を出ずに乗りつづければ着く駅まで行ける', '入った日だけ'], ['出発した駅にもどる', '一周のきっぷを買う。いちばん短い一周は、神田・秋葉原・御茶ノ水', '大回りにならない。乗った分の運賃がかかる'], ['途中で改札を出たら', 'そこまで実際に乗った分の運賃になる', 'そこまでの運賃になる']];
V.more = () => ({ c: 'open pad', h: `<div class="grab"></div><div class="sc"><h1 class="h1">大回りの決まり</h1><p style="margin:8px 0 4px">東京近郊区間の中なら、どんな道で乗っても、運賃はいちばん安い道の分だけです。</p>${['東京近郊区間の中だけを通る', '同じ駅を2回通らない（停まらずに通りすぎた駅も数える）', '途中で改札を出ない', 'その日のうちに乗りおわる'].map((t) => `<p class="rowh" style="justify-content:flex-start;border-bottom:1px solid var(--bd);font-weight:700">${ic('log', 3)}<span style="flex:1">${t}</span></p>`).join('')}
<h2 class="h2">紙のきっぷとSuica</h2>${RULE_IC.map((x) => `<h3 style="font-size:15px;font-weight:800;margin:12px 0 2px">${x[0]}</h3><dl class="pi"><dt>紙</dt><dd>${x[1]}</dd><dt>Suica</dt><dd>${x[2]}</dd></dl>`).join('')}
<h2 class="h2">特急・グリーン車・新幹線</h2><dl class="pi"><dt>特急</dt><dd>乗車券のほかに、特急券がいる。1本ごとに1枚</dd><dt>グリーン車</dt><dd>乗車券のほかに、グリーン券がいる。改札を出ずに同じ向きへ乗りつぐなら1枚</dd><dt>新幹線</dt><dd>乗れない。東京近郊区間に入っていない</dd></dl>
<h2 class="h2">折り返してよい区間（特例）</h2><p class="note">この区間だけは、分岐駅の先まで行って、同じ線路をもどってもかまいません。その分は距離にも運賃にも入りません。</p>${E.rules.map((x) => `<h3 style="font-size:15px;font-weight:800;margin:12px 0 2px">${x[1]}<span class="note">　${x[0]}</span></h3><ul style="margin:0;padding-left:1.3em">${x[2].map((t) => `<li>${t}</li>`).join('')}</ul>`).join('')}
<h2 class="h2">6の字（グレー）</h2><p>途中で通った駅にもどって、そこで降りる道です。その駅を2回通るので、「重複しない」という決まりに合いません。条件の「グレーなルートも出す」を入れたときだけ出ます。東神奈川に停まらない列車で通りすぎて、もどって降りる道は、いつも出します。</p>
<h2 class="h2">もとの決まり</h2>${E.laws.map((x) => `<a class="lk" target="_blank" rel="noopener" href="${x[1]}"><span>${x[0]}<small>${x[2]}</small></span>${ic('chev')}</a>`).join('')}
<h2 class="h2">ほかの画面</h2><a class="lk" href="kiosk.html"><span>券売機モード<small>券売機の画面で、きっぷを買う流れで探す</small></span>${ic('chev')}</a><a class="lk" href="classic.html"><span>前の画面<small>条件・保存・記録は共通です</small></span>${ic('chev')}</a>
<p class="note" style="margin-top:14px">大回りジェネレータ v${VER}</p></div>` });

const FIT = () => (ui.moved ? `<button type="button" data-a="fit" aria-label="全体を表示">${ic('fit')}</button>` : '');
function render() {
  const [n0, id] = route0(), hm = view() === 'home', v = hm ? 'find' : view(), W = isW(), W3 = isW3(), find = v === 'find' || v === 'route' || v === 'list'; // 最初の画面のときも、下に「さがす」を描いておく(押したらすぐ出る)
  document.documentElement.className = (W ? 'wide' : '') + (W3 ? ' w3' : '') + (hm ? ' hm' : ''); drawHome(hm);
  if (v === 'make' && (!ui.mk || !E.steps(ui.mk.from, ui.mk.pcs, cond.ic))) ui.mk = { from: cond.from, pcs: [] };
  if (ui.mk) save('mk', ui.mk);
  put($('tabs'), [['#/', 'find', 'さがす'], ['#/ride', 'ride', '乗る'], ['#/log', 'log', 'きろく'], ['#/more', 'more', 'ほか']].map((t) => `<a href="${t[0]}"${(t[1] === v || (t[1] === 'find' && (find || v === 'make'))) ? ' aria-current="page"' : ''}${t[1] === 'ride' && ride ? ' class="on"' : ''}>${ic(t[1])}${t[2]}</a>`).join(''));
  const top = $('top'); top.hidden = W ? !find : v !== 'find'; if (!top.hidden) { const c = top.querySelector('.chips'), x = c ? c.scrollLeft : 0; if (put(top, signHtml() + chipHtml()) && x) top.querySelector('.chips').scrollLeft = x; }
  const side = W3 && find && !!ui.cur, b = $('body'), o = W && find && !(v === 'route' && !W3) ? V.list() : V[v]();
  b.className = o.c + (ui.tall ? ' open' : '') + (v === 'log' || v === 'ride' || v === 'make' ? ' pad' : ''); put(b, o.h); b.dataset.v = v;
  const d = $('detail'), wasH = d.hidden; d.hidden = !side; if (side) { put(d, V.route(true).h); d.dataset.v = v; }
  put($('fab'), find && !(v !== 'find' && !W) ? `<a href="#/make">${ic('pen')}自分で引く</a>${FIT()}` : v === 'make' || v === 'log' || v === 'ride' ? FIT() : '');
  const fb = $('fab'); fb.style.bottom = W ? '20px' : innerHeight - b.getBoundingClientRect().top + 12 + 'px'; if (W) fb.style.right = side ? '408px' : '12px';
  pager(); $('map').setAttribute('aria-label', ui.cur && find ? `路線図。${ui.cur.from}から${ui.cur.via}を回って${ui.cur.to}まで${ui.cur.km}km` : '路線図');
  if (n0 === 'show') openShow(); else $('show').hidden = true;
  const onRide = v === 'ride' && ride && !ride.done; if (onRide && !gps.t) gps.start(); if (!onRide && gps.t) gps.stop();
  if (wasH !== d.hidden) map.fit(); map.paint();
}
const gps = { t: 0, id: null, start() { this.t = setInterval(() => { render(); map.fit(); }, 20000); if (navigator.geolocation) this.id = navigator.geolocation.watchPosition((p) => { ui.pos = [p.coords.latitude, p.coords.longitude]; const r = ride && byId(ride.id); if (r) { const q = ridePos(r); if (q.gps && q.i > (ride.leg || 0)) { ride.leg = q.i; ride.la = Date.now(); save('ride', ride); } } if (view() === 'ride') render(); }, () => { ui.pos = null; }, { maximumAge: 30000 }); }, stop() { clearInterval(this.t); this.t = 0; if (this.id != null) navigator.geolocation.clearWatch(this.id); this.id = null; ui.pos = null; } };
// カードを横にめくったら、そのルートを路線図に出す
let pgT = 0, pgLock = 0;
function pager() { const pg = $('pg'); if (!pg || !pg.clientWidth) return; const i = Math.max(0, idx()), x = i * pg.clientWidth; if (Math.abs(pg.scrollLeft - x) > 4 && Date.now() > pgLock) pg.scrollLeft = x;
  if (pg.dataset.on) return; pg.dataset.on = 1; pg.addEventListener('scroll', () => { pgLock = Date.now() + 250; clearTimeout(pgT); pgT = setTimeout(() => { const n = Math.round(pg.scrollLeft / pg.clientWidth), r = ui.rs[n]; if (r && idx() >= 0 && r !== ui.cur) { select(r); const c = $('cnt'); if (c) c.innerHTML = cntTx(); html.delete($('body')); const s = $('body').querySelector('[data-a=save]'); if (s) { s.dataset.id = r.id; s.setAttribute('aria-pressed', isSv(r.id)); } } }, 90); }, { passive: true }); }

/* ===== 条件・駅をえらぶ ===== */
let modal = null;
function openModal(o) { modal = o; const m = $('modal'); m.hidden = false; m.className = o.full ? 'full' : ''; m.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(o.title)}"><div class="mh"><h2>${esc(o.title)}</h2><button type="button" class="x" data-a="mx" aria-label="閉じる">${ic('x')}</button></div>${o.head || ''}<div class="mb"></div>${o.foot ? '<div class="mf"></div>' : ''}</div>`; drawModal(); closePop(); }
function drawModal() { if (!modal) return; const m = $('modal'), b = m.querySelector('.mb'), y = b.scrollTop, op = [...b.querySelectorAll('details')].map((d) => d.open); b.innerHTML = modal.body(); [...b.querySelectorAll('details')].forEach((d, i) => { if (op[i]) d.open = true; }); b.scrollTop = y; if (modal.foot) m.querySelector('.mf').innerHTML = modal.foot(); }
function closeModal() { modal = null; $('modal').hidden = true; $('modal').innerHTML = ''; }
const sw = (k, t, s, w) => `<div class="op"><span>${t}${s ? `<small${w ? ' class="w"' : ''}>${s}</small>` : ''}</span><button type="button" class="tg" role="switch" data-a="sw" data-v="${k}" aria-checked="${!!cond[k]}" aria-label="${t}"></button></div>`;
const stp = (k, t, u, s) => `<div class="op"><span>${t}${s ? `<small>${s}</small>` : ''}</span><span class="stp"><button type="button" data-a="stp" data-v="${k}" data-d="-1" aria-label="${t}を減らす">−</button><span>${cond[k]}<i>${u}</i></span><button type="button" data-a="stp" data-v="${k}" data-d="1" aria-label="${t}を増やす">＋</button></span></div>`;
const PART = {
  time: () => `<h3 class="h2">使える時間</h3><div class="tm"><label>出発<input type="time" id="tS" data-c="start" value="${cond.start}"></label><label>帰着<input type="time" id="tE" data-c="end" value="${cond.end}"></label></div>`,
  len: () => `<h3 class="h2">長さ</h3>${seg(LENS, cond.len, 'len')}`,
  xfer: () => `<h3 class="h2">乗換</h3>${stp('xfer', '乗換の回数', '回まで')}${stp('xmin', '1回の乗換にかかる時間', '分')}${sw('meal', '食事の休憩を1回入れる', '30分。時間に収まるかの計算に使います')}`,
  pass: () => `<h3 class="h2">行きたい・さけたい方面</h3><div class="pk">${REGS.map((n) => { const s = stateOf('reg', n); return `<button type="button" class="ab" data-a="reg3" data-n="${esc(n)}" aria-pressed="${s === 'yes'}"${s === 'no' ? ' style="color:var(--wn);text-decoration:line-through"' : ''}>${s === 'yes' ? '○ ' : s === 'no' ? '× ' : ''}${esc(n)}</button>`; }).join('')}</div><p class="note" style="margin-top:6px">押すたびに、行きたい → さけたい → 指定なし。</p>
<h3 class="h2">路線・駅</h3><div class="pk">${passList().filter((p) => p.k !== 'reg').map((p) => `<button type="button" class="ab" data-a="unpass" data-k="${p.k}" data-n="${esc(p.n)}">${p.v === 'yes' ? '○' : '×'} ${esc(p.n)}${ic('x')}</button>`).join('')}<button type="button" class="ab" data-a="add">＋ 路線・駅を足す</button></div><p class="note" style="margin-top:6px">路線図の駅や線を押しても決められます。</p>`,
  tick: () => `<h3 class="h2">きっぷ</h3>${seg(['紙のきっぷ', 'Suica'], cond.ic ? 1 : 0, 'ic')}`,
  train: () => `<h3 class="h2">列車</h3>${sw('fast', '速い列車を優先する', '乗換がふえても、速い列車に乗りかえます')}${sw('exp', '特急・グリーン車を使う', '旅程で区間を選ぶと、料金を足します')}${sw('rare', '本数の少ない路線も使う', '1時間に1本以下の区間')}`,
  other: () => `<details style="margin-top:14px"><summary>そのほか<small>${PREVS[cond.prev]}・${cond.keep}件</small></summary><h3 class="h2">前に乗ったルート</h3>${seg(PREVS, cond.prev, 'prev')}${stp('keep', '出すルートの数', '件')}</details><details><summary>決まりの外のルート<small>${[cond.gray && 'グレー', cond.mk && '末期モード'].filter(Boolean).join('・') || '出さない'}</small></summary>${sw('gray', 'グレーなルートも出す', '途中で通った駅で最後に降りる「6の字」です。同じ駅を2回通るので、「重複しない」という決まりに合いません。紙のきっぷだけです。', 1)}${sw('mk', '末期モード', '線路がかぶらなければ、停まらずに通りすぎる駅は数えません。正規の大回りの決まりからは外れます。', 1)}</details>` };
const NAMES = { time: '時間', len: '長さ', xfer: '乗換', train: '列車' };
function openCond(p) { openModal({ kind: 'cond', title: p ? NAMES[p] || '条件' : '条件', full: !p, body: () => (p ? [p].concat(p === 'train' ? ['other'] : []) : ['time', 'len', 'pass', 'xfer', 'tick', 'train', 'other']).map((k) => PART[k]()).join(''), foot: () => `${p ? '' : '<button type="button" class="b2" data-a="reset">リセット</button>'}<button type="button" class="go" data-a="mx">${view() === 'home' ? '決める' : ui.busy ? 'さがしています' : ui.rs.length ? ui.rs.length + 'ルートを見る' : 'ルートなし'}</button>` }); }
const kana = (q) => q.trim().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const hit = (q) => { const k = kana(q); return (n) => !k || n.includes(q.trim()) || (YOMI[n] || '').startsWith(k); };
const noSt = () => `<p class="empty">${/新幹線|しんかんせん/.test(ui.q) ? '新幹線は東京近郊区間に入っていません' : '東京近郊区間に、その名前の駅はありません'}</p>`;
const qBox = (ph) => `<div style="padding:4px 20px 8px"><label class="vh" for="q">${ph}</label><input id="q" class="q" type="search" placeholder="${ph}" autocomplete="off" enterkeyhint="search" value=""></div>`;
function openFrom() { ui.q = ''; openModal({ kind: 'q', full: true, title: 'どこから出発する？', head: qBox('駅名・よみがな'), body: () => { const row = (n, s) => `<button type="button" class="sr" data-a="setfrom" data-n="${esc(n)}" aria-current="${n === cond.from}"><span>${esc(n)}<small>${esc(s || YOMI[n] || '')}</small></span>${E.isLoopStation(n) ? '<span class="d">一周もできる</span>' : ''}</button>`;
  if (ui.q.trim()) { const f = E.stations.map((s) => s.n).filter(hit(ui.q)).sort((a, b) => a.length - b.length).slice(0, 40); return f.map((n) => row(n)).join('') || noSt(); }
  return `<button type="button" class="sr" data-a="near">${ic('loc')}<span style="flex:1">いまいる場所の近く</span></button>${(ui.near || []).map((x) => row(x.n, '約' + x.km + 'km')).join('')}<h3 class="h2">主な駅</h3>${MAJOR.map((n) => row(n)).join('')}`; } }); }
const destsAll = () => { const l = E.dests(cond.from, cond.ic); return cond.ic ? l.concat(E.dests(cond.from, false).filter((d) => E.noIc(d.n) || E.noIc(cond.from)).map((d) => Object.assign(d, { paper: true }))) : l; };
function openTo() { ui.q = ''; openModal({ kind: 'q', full: true, title: cond.from + 'からどこまで買う？', head: qBox('駅名・よみがな'), body: () => { const f = hit(ui.q), g = []; destsAll().filter((d) => f(d.n)).sort((a, b) => a.fare - b.fare || a.km - b.km).forEach((d) => { const l = g[g.length - 1]; if (l && l.f === d.fare) l.l.push(d); else g.push({ f: d.fare, l: [d] }); });
  const row = (d) => `<button type="button" class="sr" data-a="setto" data-n="${esc(d.n)}" aria-current="${d.n === cond.to}"><span>${esc(d.n)}<small>${esc(YOMI[d.n] || '')}</small></span><span class="d">${d.paper ? '紙のきっぷ・' : ''}${d.km}km</span></button>`, lp = E.isLoopStation(cond.from) && !ui.q ? E.ticket(cond.from, cond.from, false) : null, n0 = ui.q.trim() ? 99 : 1;
  return `${lp ? `<button type="button" class="sr" data-a="loop"><span>ぐるっと一周<small>${esc(cond.from)}にもどる。紙のきっぷだけ</small></span><span class="y">${lp.fare}円</span></button>` : ''}${g.map((x, i) => (i < n0 ? `<h3 class="h2">${x.f}円で行ける${x.l.length}駅</h3>${x.l.map(row).join('')}` : `<details${x.l.some((d) => d.n === cond.to) ? ' open' : ''}><summary>${x.f}円<small>${esc(x.l.slice(0, 3).map((d) => d.n).join('・'))}${x.l.length > 3 ? ' ほか' + (x.l.length - 3) + '駅' : ''}</small></summary>${x.l.map(row).join('')}</details>`)).join('')}${g.length || lp ? '' : noSt()}`; } }); }
function openAdd() { ui.q = ''; openModal({ kind: 'q', full: true, back: 1, title: '通る・通らないを決める', head: qBox('路線・駅の名前'), body: () => { const f = hit(ui.q), r = (k, n, c) => `<div class="op"><span style="display:flex;align-items:center;gap:8px;flex:1">${c ? `<i class="cd" style="background:${c}"></i>` : ''}${esc(n)}</span>${passBtns(k, n)}</div>`, ls = E.lineOpts.filter((l) => !ui.q.trim() || l.n.includes(ui.q.trim())), st = (ui.q.trim() ? E.stations.map((s) => s.n).filter(f).slice(0, 40) : Object.keys(M.P)).filter((n) => n !== cond.from && n !== cond.to);
  return `${ls.length ? `<h3 class="h2">路線</h3>${ls.map((l) => r('line', l.n, l.c)).join('')}` : ''}${st.length ? `<h3 class="h2">駅</h3>${st.map((n) => r('st', n)).join('')}` : ''}${ls.length + st.length ? '' : noSt()}`; }, foot: () => '<button type="button" class="go" data-a="mback">決める</button>' }); }

/* ===== 係員に見せる ===== */
function openShow() { const r = (ride && byId(ride.id)) || ui.cur, el = $('show'); if (!r) { location.hash = '#/'; return; }
  const at = new Date(ride ? ride.at : Date.now()), rows = []; r.legs.forEach((l, i) => { const p = rows[rows.length - 1]; if (p && p.l === line(l)) p.m.push(r.stops[i][0]); else rows.push({ s: r.stops[i][0], l: line(l), c: l[3], m: [] }); });
  const bad = r.gray || odd(r), ck = [['すべて東京近郊区間の中', 1], r.gray ? [`${r.to}を、途中で1回通っている（6の字）`, 0] : odd(r) ? ['同じ駅を、停まらずに2回通る区間がある', 0] : ['同じ駅を2回通っていない' + (r.pass ? `（停まらずに通りすぎた${r.to}をのぞく）` : r.turns.length ? '（折り返しの特例の区間をのぞく）' : ''), 1], ['途中で改札を出ていない', 1]];
  el.innerHTML = `<div><header><p class="note">係員の方へ</p><h1>大回り乗車をしています</h1></header><section class="tkt"><small>${useIc(r) ? 'IC乗車券' : '乗車券'}</small><small style="text-align:right">運賃</small><b style="font-size:24px">${esc(r.from)} → ${esc(toTx(r.from, r.to))}</b><span class="y">${rtk(r).fare}円</span><small class="w">${at.getMonth() + 1}月${at.getDate()}日 ${ride ? pad(at.getHours()) + ':' + pad(at.getMinutes()) + ' ' : ''}${esc(r.from)}駅から入場</small></section>
<section><h2 class="h2" style="margin-top:0">乗車経路</h2><ol>${rows.map((x) => `<li><i style="background:${x.c}"></i><b>${esc(x.s)}</b><span>${esc(x.l)}${x.m.length ? `（${esc(x.m.join('・'))}経由）` : ''}</span></li>`).join('')}<li><i class="e"></i><b>${esc(r.to)}</b><span>ここで出場</span></li></ol>${r.stops.filter((s) => s[2]).map((s) => `<p class="note">${esc(s[2])}</p>`).join('')}</section>
<section><ul class="ck">${ck.map((c) => `<li${c[1] ? '' : ' class="ng"'}>${ic(c[1] ? 'log' : 'x', 3)}${esc(c[0])}</li>`).join('')}</ul>${bad ? '<p class="warn">ふつうの大回りの決まりから外れるところがあり、認められないことがあります。</p>' : ''}<p class="note" style="margin-top:6px">旅客営業規則 第157条第2項（大都市近郊区間内の選択乗車）</p></section><button type="button" class="b2" data-a="showx" style="margin-top:auto;background:#101417;color:#fff">閉じる</button></div>`; el.hidden = false; }

/* ===== 共有(画像) ===== */
async function shareRoute(r) { const t = `${r.from}→${toTx(r.from, r.to)} ${rtk(r).fare}円で${r.km}km。${r.via}`, url = location.href.split('#')[0] + '#/route/' + encodeURIComponent(r.id), W = 1080, H = 1500, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), F = map.font;
  const C = { sea: '#CFE0EA', land: '#F4F5F2', net: '#BCC3C6', netTx: '#66707A', seaTx: '#7FA3BA', reg: 'rgba(16,20,23,.14)', halo: 'rgba(244,245,242,.92)', ink: '#101417', case: '#F4F5F2', ok: '#0B7A4B', warn: '#AD3A05', here: '#E5002D', hereGlow: '#0000' };
  await document.fonts.load('800 40px Murecho', t).catch(() => {}); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.rect(0, 0, W, 1090); g.clip(); const b = M.box([].concat(...M.legs(r).map((l) => l.pts))), k = Math.min((W - 260) / Math.max(20, b[2] - b[0]), 950 / Math.max(20, b[3] - b[1])); M.draw(g, { w: W, h: 1090, v: { k, x: (b[0] + b[2]) / 2 - W / 2 / k, y: (b[1] + b[3]) / 2 - 545 / k }, col: C, font: F, route: r, fs: 2.1, lw: 2, regions: true }); g.restore();
  let x = 64; const tot = kmOf(r, 0, r.legs.length); r.legs.forEach((l) => { const w = l[5].km / tot * (W - 128 - (r.legs.length - 1) * 5); g.fillStyle = l[3]; g.fillRect(x, 1132, w, 26); x += w + 5; });
  const tx = (s, x2, y, sz, w, c, al) => { g.font = `${w} ${sz}px ${F}`; g.fillStyle = c || '#101417'; g.textAlign = al || 'left'; g.fillText(s, x2, y); };
  tx(String(r.km), 60, 1300, 130, 800); const kw = g.measureText(String(r.km)).width; tx('km', 70 + kw, 1300, 44, 700); tx(`${rtk(r).fare}円で ${r.from} → ${toTx(r.from, r.to)}`, W - 64, 1238, 40, 800, null, 'right'); tx(`約${half(baseMin(r))}・乗換${xf(r)}回`, W - 64, 1298, 36, 700, '#566067', 'right');
  let v = r.stops.slice(1, -1).map((s) => s[0]).join('・'), sz = 36; g.font = `700 ${sz}px ${F}`; while (g.measureText(v).width > W - 128 && sz > 22) { sz--; g.font = `700 ${sz}px ${F}`; } tx(v, 64, 1376, sz, 700); tx(r.gray ? 'グレーなルート（6の字）' : 'teri-jr.github.io/Tr/oomawari', 64, 1448, 26, 500, '#566067');
  const blob = await new Promise((s) => cv.toBlob(s, 'image/png')), file = new File([blob], `oomawari-${r.from}-${r.to}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], text: t + ' ' + url }).catch(() => {});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); if (navigator.clipboard) navigator.clipboard.writeText(t + ' ' + url).catch(() => {}); toast('画像を保存して、リンクをコピーしました'); }

/* ===== 操作 ===== */
let toT = 0; function toast(m, b, f) { const t = $('toast'); t.textContent = m; if (b) { const x = document.createElement('button'); x.type = 'button'; x.textContent = b; x.onclick = () => { t.hidden = true; f(); }; t.appendChild(x); } const bt = $('body').getBoundingClientRect().top; t.style.bottom = isW() || modal ? '' : (view() === 'find' ? innerHeight - bt + 10 : 136) + 'px'; t.hidden = false; clearTimeout(toT); toT = setTimeout(() => { t.hidden = true; }, b ? 7000 : 3200); }
const icToast = (ic0) => { if (ic0 && !cond.ic) toast(icNo(cond.from, cond.to) + 'はSuicaで乗り降りできないので、紙のきっぷにしました'); };
const near = (o) => { setCond(o); search(); drawModal(); render(); };
const A = {
  hreg: (d) => { setPass('reg', d.n, ui.tap, true); render(); }, htap: (d) => { ui.tap = d.v; render(); },
  from: openFrom, to: openTo, add: openAdd, popx: closePop, mx: closeModal, mback: () => openCond(''), fit: () => map.fit(), share: () => ui.cur && shareRoute(ui.cur), row: (d) => { ui.row = ui.row === d.v ? null : d.v; render(); }, tall: () => { ui.tall = !ui.tall; render(); map.fit(); },
  swap() { if (cond.from === cond.to || !tkAny(cond.to, cond.from)) return; near({ from: cond.to, to: cond.from }); },
  cond: (d) => openCond(d.p), pass: (d) => { closePop(); setPass(d.k, d.n, d.v, !!modal); drawModal(); render(); }, unpass: (d) => { setPass(d.k, d.n, '', true); if (d.k !== 'thru' && stateOf(d.k, d.n)) { KEYS[d.k].forEach((c) => { cond[c] = cond[c].filter((x) => x !== d.n); }); near({}); } drawModal(); render(); },
  thru: () => setPass('thru', '', cond.noThru ? '' : 'no'), reg3: (d) => { const s = stateOf('reg', d.n), f = (k) => cond[k].filter((x) => x !== d.n); near(s === '' ? { want: f('want').concat(d.n) } : s === 'yes' ? { want: f('want'), avoid: f('avoid').concat(d.n) } : { avoid: f('avoid') }); },
  setfrom(d) { closePop(); const c = d.n === cond.from; if (!c) { const t = d.n === cond.to ? cond.from : cond.to; const ic0 = cond.ic; near({ from: d.n, to: tkAny(d.n, t) && t !== d.n && tkAny(d.n, t).fare <= 210 ? t : '' }); icToast(ic0); } if (modal) openTo(); },
  setto(d) { const ic0 = cond.ic; closePop(); closeModal(); near({ to: d.n }); icToast(ic0); }, loop() { closeModal(); near({ ic: false, to: cond.from }); },
  near() { if (!navigator.geolocation) return toast('この端末では位置情報を使えません'); navigator.geolocation.getCurrentPosition((p) => { ui.near = E.nearest(p.coords.latitude, p.coords.longitude, 5); drawModal(); }, () => toast('現在地を取れませんでした'), { maximumAge: 60000, timeout: 10000 }); },
  len: (d) => near({ len: +d.v }), ic: (d) => { const g0 = cond.gray, no = d.v === '1' && icNo(cond.from, cond.to); if (no) return toast(no + 'はSuicaで乗り降りできません'); near({ ic: d.v === '1' }); if (g0 && !cond.gray) toast('Suicaでは6の字に乗れないので、グレーなルートを出すのをやめました'); }, prev: (d) => near({ prev: +d.v }), sw: (d) => { const ic0 = cond.ic; near({ [d.v]: !cond[d.v] }); if (ic0 && !cond.ic) toast('6の字はSuicaでは乗れないので、紙のきっぷに切りかえました'); }, reset: () => near(Object.assign({}, DEF, { from: cond.from, to: cond.to })),
  stp(d) { const l = { xfer: [0, 20, 1], keep: [8, 64, 8], xmin: [0, 60, 5] }[d.v]; near({ [d.v]: Math.max(l[0], Math.min(l[1], cond[d.v] + +d.d * l[2])) }); },
  more8: () => near({ keep: Math.min(64, cond.keep + 8) }), sg: (d) => near(ui.sg[+d.v].o),
  open: (d) => { const r = d.r && ui.rs.find((x) => x.id === d.r); if (r) select(r); if (ui.cur) location.hash = '#/route/' + encodeURIComponent(ui.cur.id); }, shut: () => { location.hash = '#/find'; },
  pick(d) { const r = ui.rs.find((x) => x.id === d.r) || byId(d.r); if (!r) return; const f = view(); if (f === 'ride' || f === 'log' || !isW()) { location.hash = '#/route/' + encodeURIComponent(r.id); return; } if (!isW3()) { select(r); location.hash = '#/route/' + encodeURIComponent(r.id); return; } select(r); render(); const s = $('detail').querySelector('.sc'); if (s) s.scrollTop = 0; },
  save(d) { const id = d.id; if (isSv(id)) { saved = saved.filter((s) => s.id !== id); toast('保存をやめました'); } else { saved.unshift({ id, at: Date.now(), date: null }); toast('保存しました。「きろく」から開けます'); } save('saved', saved); render(); },
  go() { const r = ui.cur; if (!r) return; ride = { id: r.id, at: Date.now(), leg: 0, la: Date.now() }; save('ride', ride); const s = saved.find((x) => x.id === r.id); if (s) { s.date = ymd(today()); save('saved', saved); } location.hash = '#/ride'; },
  leg() { const r = byId(ride.id), i = ridePos(r).i; if (i >= r.legs.length - 1) ride.done = true; else { ride.leg = i + 1; ride.la = Date.now(); } save('ride', ride); render(); map.fit(); }, legback() { ride.leg = Math.max(0, (ride.leg || 0) - 1); ride.la = Date.now(); save('ride', ride); render(); map.fit(); },
  ridend() { ride = null; save('ride', null); render(); map.fit(); }, ridelog() { if (!ridden.includes(ride.id)) ridden = ridden.concat(ride.id); save('ridden', ridden); ride = null; save('ride', null); location.hash = '#/log'; toast('乗った区間に色が付きました'); },
  droplost() { saved = saved.filter((s) => byId(s.id)); save('saved', saved); render(); },
  rode(d) { ridden = ridden.includes(d.id) ? ridden.filter((x) => x !== d.id) : ridden.concat(d.id); save('ridden', ridden); toast(ridden.includes(d.id) ? '乗った記録をつけました' : '記録を取り消しました'); render(); },
  show: () => { location.hash = '#/show'; }, showx: () => { location.hash = '#/ride'; }, ex(d) { const o = ui.ex[ui.cur.id] || (ui.ex[ui.cur.id] = {}); o[d.v] = !o[d.v]; render(); },
  mkfrom() { const p = E.piecesOf(ui.cur.id); if (!p) return; ui.mk = { from: p.from, pcs: p.pcs.slice(0, -1).map((x) => x.slice()), base: ui.cur.id }; location.hash = '#/make'; },
  mkgo(d) { const s = E.steps(ui.mk.from, ui.mk.pcs, cond.ic), c = s.cands[+d.v]; if (c && c.ok) { ui.mk.pcs.push(c.pc); $('body').querySelector('.sc').scrollTop = 0; render(); map.fit(); } }, mkundo() { ui.mk.pcs.pop(); render(); map.fit(); }, mkclear() { ui.mk = { from: ui.mk.from, pcs: [] }; render(); map.fit(); },
  mkend(d) { const s = E.steps(ui.mk.from, ui.mk.pcs, cond.ic), e = s.ends[+d.v], r = e && E.buildRoute(ui.mk.from, e.n, e.pcs, { gray: true, fast: cond.fast }); if (!r) return toast('このルートは組み立てられませんでした'); rCache.set((cond.fast ? 'f:' : '') + r.id, r); location.hash = '#/route/' + encodeURIComponent(r.id); } };
document.addEventListener('click', (e) => { if (e.target === $('modal')) return closeModal(); const b = e.target.closest('[data-a]'); if (b && !b.disabled && A[b.dataset.a]) A[b.dataset.a](b.dataset); });
document.addEventListener('click', (e) => { if (e.target.matches('.tmb input') && e.target.showPicker && matchMedia('(pointer:fine)').matches) try { e.target.showPicker(); } catch (x) {} }); // PCでは、時刻の文字のどこを押しても選べるように
document.addEventListener('change', (e) => { const k = e.target.dataset.c; if (k === 'sort') { ui.sort = +e.target.value; save('sort', ui.sort); ui.rs = sorted(ui.rs); if (ui.rs[0]) select(ui.rs[0]); render(); } else if ((k === 'start' || k === 'end') && /^\d\d:\d\d$/.test(e.target.value)) { setCond({ [k]: e.target.value }); search(); render(); } });
document.addEventListener('input', (e) => { if (e.target.id === 'q') { ui.q = e.target.value; drawModal(); $('modal').querySelector('.mb').scrollTop = 0; } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (modal) closeModal(); else if (!$('pop').hidden) closePop(); else if (view() === 'route') location.hash = '#/find'; } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !modal && !/INPUT|SELECT/.test(e.target.tagName) && view() !== 'ride' && view() !== 'home' && ui.rs.length) { const r = ui.rs[idx() + (e.key === 'ArrowRight' ? 1 : -1)]; if (r) { select(r); render(); } } });
// シートのつまみ: 上に引くと旅程、下に引くと路線図
{ let y0 = null, el = null; const b = $('body'); b.addEventListener('pointerdown', (e) => { const h = e.target.closest('.grab,.ph'); if (h && !isW() && !e.target.closest('select,a')) { y0 = e.clientY; el = h; } }); addEventListener('pointerup', (e) => { if (y0 == null) return; const d = e.clientY - y0; y0 = null; if (Math.abs(d) < 24) return; const v = view(); if (d < 0) { if (v === 'find') A.open({}); else if (!b.classList.contains('open')) A.tall(); } else if (v === 'route' || v === 'list') A.shut(); else if (ui.tall) A.tall(); }); }

let lastV = '';
function onHash() { const [n, id] = route0(), was = lastV; lastV = view(); closePop(); closeModal(); ui.tall = false;
  if (n === 'route') { const r = byId(id); if (r) { if ((r.from !== cond.from || r.to !== cond.to) && tkOf(r.from, r.to, false)) { if (!tkOf(r.from, r.to)) cond.ic = false; setCond({ from: r.from, to: r.to }); ui.cur = null; ui.rs = []; select(r); search({ pin: true, keep: r.id }); } else select(r); } else if (id) { const w = E.whyNotId(id); location.replace('#/'); return toast(w); } }
  render(); if (was === 'home' && lastV === 'find' && ui.cur) map.show(ui.cur); else map.fit(); } // 最初の画面から来たら、路線図に線を引いて見せる
addEventListener('hashchange', onHash);
[mW, m3].forEach((m) => m.addEventListener('change', () => { render(); map.fit(true); }));

/* ===== はじめ ===== */
{ const l = load('last', null), k = sKey(); // 前と同じ条件なら、前の結果をすぐ出す
  if (l && l.key === k && l.ids && l.ids.length) { const rs = l.ids.map((id) => byId(id)).filter(Boolean); if (rs.length === l.ids.length) { results.set(k, { routes: rs, partial: l.partial, sg: rs.length >= 8 ? [] : null }); ui.rs = sorted(rs); ui.partial = l.partial; ui.cur = ui.rs[0]; } }
  if (!location.hash && ride && !ride.done && Date.now() - ride.at < 20 * 3600e3 && byId(ride.id)) history.replaceState(null, '', '#/ride'); // 乗っている途中なら、その画面から
  render(); map.init(); onHash(); if (!ui.rs.length || !results.get(sKey()) || !results.get(sKey()).sg) search({ keep: ui.cur && ui.cur.id, pin: route0()[0] === 'route' }); }

/* ===== 新しい版のお知らせ・オフライン ===== */
const isNewer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkVersion() {
  try { const r = await fetch('changelog.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const j = await r.json();
    if (j[0] && isNewer(j[0].version, VER)) toast('新しいバージョンがあります', '更新', () => location.reload()); } catch (e) {}
}
if (location.protocol.startsWith('http')) { checkVersion(); setInterval(checkVersion, 600000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); }
