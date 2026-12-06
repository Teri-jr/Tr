// StudyLine の「乗換」タブの計算(画面とは別。node でも動かせる: node tests/transit.test.js)
// 時刻はすべて「その日の 0:00 からの分」(24:10 なら 1450)。必要時間は秒で持つ。
(function (root) {
  'use strict';

  // 急ぎモード。必要時間は「ふつう」の値 × 倍率(手で入れた値があればそれを使う)
  const MODES = [
    { id: 'slow', label: 'ゆっくり', mult: 1.5 },
    { id: 'normal', label: 'ふつう', mult: 1 },
    { id: 'fast', label: '急ぐ', mult: 0.7 },
    { id: 'rush', label: 'めっちゃ急ぐ', mult: 0.5 },
  ];
  const MODE_IDS = MODES.map(m => m.id);
  const multOf = mode => (MODES.find(m => m.id === mode) || MODES[1]).mult;
  const DEFAULT_NEED = 180; // 全駅一律 3分(ふつう)
  const MIN_NEED = 60; // 補正しても 1分より短くはしない
  const STREAK_OK = 3; // 「余裕」が 3回続いたら −10秒
  const STD = '標準';

  // 時刻表の文字を読む。1行に1本でも、1行に何本でもよい。
  //   「7:05 特急」「7:12普通」「7時30分 快特」「25:10 普通」。種別を省くと ''(乗車時間は「標準」を使う)
  function parseTimes(text) {
    const out = [];
    const re = /(\d{1,2})\s*[:：時]\s*(\d{2})\s*分?\s*([^\s\d,、:：/／]*)/g;
    for (const line of String(text || '').split(/\n/)) {
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        const h = +m[1], mi = +m[2];
        if (h > 29 || mi > 59) continue;
        out.push({ t: h * 60 + mi, type: (m[3] || '').trim().slice(0, 8) });
      }
    }
    out.sort((a, b) => a.t - b.t || a.type.localeCompare(b.type));
    return out.filter((x, i) => !i || x.t !== out[i - 1].t || x.type !== out[i - 1].type);
  }
  // 読んだ時刻表を、編集欄に戻す文字に
  const timesText = list => (list || []).map(x => `${fmt(x.t)}${x.type ? ' ' + x.type : ''}`).join('\n');
  const fmt = min => { const m = Math.round(min); return `${Math.floor(m / 60)}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`; };
  // 時刻表に出てくる種別の一覧(出てくる順)
  const typesOf = tt => { const s = []; for (const k of ['wd', 'hol']) for (const x of (tt && tt[k]) || []) if (x.type && !s.includes(x.type)) s.push(x.type); return s; };

  // 土日は「土休日」の時刻表(なければ平日と同じ)
  const dayKind = date => { const d = date.getDay(); return d === 0 || d === 6 ? 'hol' : 'wd'; };
  const trainsOf = (tt, kind) => (kind === 'hol' && tt && tt.hol && tt.hol.length ? tt.hol : (tt && tt.wd) || []);

  // 乗車時間(分): 種別ごとの値 → なければ「標準」
  function rideMin(leg, type) {
    const r = (leg && leg.ride) || {};
    if (type && r[type] != null && r[type] !== '') return +r[type];
    return +(r[STD] || 0);
  }

  // 乗換駅の必要時間(秒)
  function needSec(st, mode) {
    st = st || {};
    if (st.over && st.over[mode] != null) return Math.max(MIN_NEED, st.over[mode]);
    const base = st.base != null ? st.base : DEFAULT_NEED;
    return Math.max(MIN_NEED, Math.round(base * multOf(mode) / 10) * 10);
  }
  // 余裕(秒)の色分け: 1分以下 = ギリ(赤) / 2〜3分 = ふつう(黄) / 4分以上 = 余裕(緑)
  function marginCat(sec) {
    const m = Math.floor(sec / 60);
    return m <= 1 ? 'tight' : m <= 3 ? 'mid' : 'ok';
  }
  const CAT_LABEL = { tight: 'ギリ', mid: 'ふつう', ok: '余裕' };

  // 1本の乗換(ある電車の到着 arr に対して、次の時刻表のどれにつなぐか)。乗れる・乗れないは決めず、
  // 到着の時刻より後に出るいちばん早い電車と、その1本後を出す
  function connect(arr, trains, need) {
    const j = trains.findIndex(x => x.t >= arr);
    if (j < 0) return null;
    const mk = tr => { const avail = tr.t - arr, margin = avail * 60 - need; return { train: tr, avail, margin, cat: marginCat(margin) }; };
    return { ...mk(trains[j]), idx: j, alt: trains[j + 1] ? mk(trains[j + 1]) : null };
  }

  // ルートの見通しを作る
  //   route: { legs: [{ tt, ride }], xfers: [駅名], walk: 家から乗る駅までの分, dest: 着く駅 }
  //   o: { nowMin, kind, mode, pick(0 = 今から乗れるいちばん早い電車、+1 で1本後), tts(時刻表 id → 時刻表), stations(駅名 → 設定) }
  function plan(route, o) {
    const legs = (route && route.legs) || [];
    if (!legs.length) return null;
    const ttOf = id => (o.tts || {})[id];
    const first = trainsOf(ttOf(legs[0].tt), o.kind);
    if (!first.length) return { empty: true };
    const walk = +route.walk || 0;
    let i0 = first.findIndex(x => x.t - walk >= o.nowMin);
    if (i0 < 0) i0 = first.length; // 今日はもう無い
    const i = Math.max(0, Math.min(first.length - 1, i0 + (o.pick || 0)));
    const res = { legs: [], xfers: [], walk, idx: i, base: i0, count: first.length, past: i < i0, none: i0 >= first.length && !o.pick };
    let tr = first[i];
    res.leave = tr.t - walk;
    res.untilLeave = res.leave - o.nowMin;
    for (let k = 0; k < legs.length; k++) {
      const leg = legs[k], ride = rideMin(leg, tr.type), arr = tr.t + ride;
      const tt = ttOf(leg.tt) || {};
      res.legs.push({ dep: tr.t, type: tr.type, ride, arr, ttName: tt.name || '', ttId: leg.tt, to: k < legs.length - 1 ? (route.xfers || [])[k] || '' : route.dest || '' });
      if (k === legs.length - 1) { res.arrive = arr; break; }
      const station = (route.xfers || [])[k] || '';
      const need = needSec((o.stations || {})[station], o.mode);
      const nextTrains = trainsOf(ttOf(legs[k + 1].tt), o.kind);
      const c = connect(arr, nextTrains, need);
      res.xfers.push({ station, arr, need, mode: o.mode, ...(c || { lost: true }) });
      if (!c) { res.broken = true; break; }
      tr = c.train;
    }
    if (res.arrive != null) res.total = res.arrive - res.leave;
    return res;
  }

  // 乗換の結果(ok = 余裕 / tight = ギリ / miss = 無理)で必要時間を少しずつ直す。
  //   無理 +30秒 / ギリ +10秒 / 余裕が 3回続いたら −10秒。いちばん短くて 1分。
  //   使っていたモードの値を直す(手で入れた値ならその値、そうでなければ「ふつう」の値を倍率で戻して直す)
  function applyResult(st, mode, res, info) {
    st.hist = st.hist || [];
    const before = needSec(st, mode);
    let d = 0;
    if (res === 'miss') { d = 30; st.streak = 0; }
    else if (res === 'tight') { d = 10; st.streak = 0; }
    else { st.streak = (st.streak || 0) + 1; if (st.streak >= STREAK_OK) { d = -10; st.streak = 0; } }
    const after = Math.max(MIN_NEED, before + d);
    const delta = after - before;
    if (delta) {
      if (st.over && st.over[mode] != null) st.over[mode] = after;
      else {
        const m = multOf(mode), base = st.base != null ? st.base : DEFAULT_NEED;
        st.base = Math.max(Math.ceil(MIN_NEED / m), base + Math.round(delta / m));
      }
    }
    st.hist.push({ at: (info && info.at) || Date.now(), res, mode, before, after: needSec(st, mode), route: (info && info.route) || '' });
    if (st.hist.length > 200) st.hist.splice(0, st.hist.length - 200);
    return { before, after: needSec(st, mode) };
  }
  function histStats(st) {
    const h = (st && st.hist) || [];
    const c = { ok: 0, tight: 0, miss: 0 };
    for (const x of h) if (c[x.res] != null) c[x.res]++;
    return { n: h.length, ...c };
  }
  // 「3分10秒」など
  const secTxt = s => { s = Math.round(s); const neg = s < 0; s = Math.abs(s); const m = Math.floor(s / 60), r = s % 60; return (neg ? '−' : '') + (m ? `${m}分` : '') + (r || !m ? `${r}秒` : ''); };

  const api = { MODES, MODE_IDS, DEFAULT_NEED, MIN_NEED, STREAK_OK, STD, CAT_LABEL, parseTimes, timesText, typesOf, dayKind, trainsOf, rideMin, needSec, marginCat, connect, plan, applyResult, histStats, secTxt, fmt };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Transit = api;
})(typeof window !== 'undefined' ? window : globalThis);
