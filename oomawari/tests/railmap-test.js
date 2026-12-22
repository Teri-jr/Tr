// 路線図(railmap.js)に、data.js の分岐駅と辺がぜんぶ載っているかを確かめる。node oomawari/tests/railmap-test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), dir = path.join(__dirname, '..');
const box = {}; box.self = box; vm.createContext(box); vm.runInContext(fs.readFileSync(path.join(dir, 'data.js'), 'utf8') + '\n' + fs.readFileSync(path.join(dir, 'rules.js'), 'utf8') + '\n' + fs.readFileSync(path.join(dir, 'engine.js'), 'utf8'), box);
const E = box.OOMAWARI, R = require('../railmap.js'); let ok = 0; const bad = [], t = (c, m) => { if (c) ok++; else bad.push(m); };
E.nodes.forEach((n) => t(R.P[n], '分岐駅の置き場所がない: ' + n)); Object.keys(R.P).forEach((n) => t(E.isNode(n), '分岐駅ではない: ' + n));
const ids = new Set(E.data.segs.map((s) => s.id)); Object.keys(R.BEND).forEach((k) => t(ids.has(k), '知らない辺: ' + k));
if (!bad.length) { const M = R.create(E); E.stations.forEach((s) => t(M.xy(s.n), '路線図にない駅: ' + s.n));
  M.seg.forEach((g) => g.pts.slice(1).forEach((p, i) => { const a = g.pts[i], dx = Math.abs(p[0] - a[0]), dy = Math.abs(p[1] - a[1]); t(dx < 1e-9 || dy < 1e-9 || Math.abs(dx - dy) < 1.01, `45度きざみでない: ${g.id} ${a} → ${p}`); }));
  const c = { from: '横浜', to: '東神奈川', ic: true, start: '07:00', end: '20:00', len: 2, xfer: 8, xmin: 15, meal: true, rare: true, want: [], avoid: [], mustLine: [], noLine: [], mustSt: [], noSt: [], keep: 8 };
  const rs = [c, { ...c, from: '新宿', to: '代々木' }, { ...c, from: '東京', to: '神田' }, { ...c, from: '川崎', to: '鶴見' }].flatMap((x) => E.find(x, []).routes); t(rs.some((r) => r.stops.some((s, i) => s[0] !== r.hopSt[r.stopHop[i]])), '折り返しのあるルートを確かめていない');
  rs.forEach((r) => { const L = M.legs(r); r.stops.slice(1, -1).forEach((s, i) => { const p = L[i].pts[L[i].pts.length - 1], q = M.xy(s[0]); t(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6, '乗り換える駅まで線が届いていない: ' + s[0] + ' ' + r.id); }); t(L.length === r.legs.length && L.every((l) => l.pts.length > 1), 'ルートの線がない: ' + r.id); L.slice(1).forEach((l, i) => { const a = L[i].pts[L[i].pts.length - 1], b = l.pts[0]; t(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, 'ルートの線が切れている: ' + r.id + ' ' + i); }); }); }
bad.slice(0, 30).forEach((m) => console.log('NG ' + m)); console.log(`${ok} 項目が通過、${bad.length} 項目が失敗`); process.exit(bad.length ? 1 : 0);
