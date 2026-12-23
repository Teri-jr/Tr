'use strict';
/* 券売機モードの動き(見た目は kiosk.html)。ルートの探しかたはアプリ(app.js)と同じで、search-worker.js に同じ形の条件を渡す。ちがうのは見せかただけ。
   上から順に: 保存と小道具 / 音と案内の声 / 機械の置きかた / お金ときっぷの口の絵 / 状態と画面の切りかえ / 探す / 計算(運賃・きっぷ) / 画面ごとの中身 / 押したときの動き / 支払いと発券 */
const E = OOMAWARI, VER = ((document.querySelector('script[src^="kiosk.js"]') || {}).src || '').split('v=')[1] || '';
const $ = (id) => document.getElementById(id), scr = $('scr'), foot = $('foot'), pan = $('pan'), wal = $('wal'), hand = $('hand');

/* ===== 保存と小道具 ===== */
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem('oomawari.' + k)); return v == null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem('oomawari.' + k, JSON.stringify(v)); } catch (e) {} };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yen = (n) => (n == null || isNaN(n) ? '－－－' : n.toLocaleString('ja-JP')), pad = (n) => String(n).padStart(2, '0');
const wide = (s) => String(s).replace(/[0-9,]/g, (c) => (c === ',' ? '，' : String.fromCharCode(c.charCodeAt(0) + 0xFEE0)));
const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i), sum = (a) => a.reduce((x, y) => x + y, 0);
const km1 = (v) => String(Math.round(v * 10) / 10), half10 = (n) => Math.floor(n / 2 / 10) * 10;
const WD = '日月火水木金土', dayAt = (k) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + k); };
const md = (d) => (d.getMonth() + 1) + '月' + d.getDate() + '日', mdw = (d) => md(d) + '（' + WD[d.getDay()] + '）';
const toMin = (t) => { const m = /^(\d\d):(\d\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : NaN; }, toHm = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const durT = (m) => '約' + (m >= 60 ? Math.floor(m / 60) + '時間' : '') + (m % 60 ? (m % 60) + '分' : '');
const LENS = ['〜100km', '〜300km', '300km〜', '最長'], REGS = E.data.regions, GREEN = E.data.green.svc;
const APP0 = { from: '横浜', to: '東神奈川', start: '07:00', end: '20:00', len: 2, xfer: 8, xmin: 15, meal: true, rare: true, mustLine: [], noLine: [], mustSt: [], noSt: [], prev: 0 };
const APPC = Object.assign({}, APP0, load('cond', {})), RIDDEN = load('ridden', []); // アプリで最後に使った条件
if (!E.has(APPC.from)) APPC.from = APP0.from; if (!E.has(APPC.to)) APPC.to = APP0.to;
// 券売機のかなボタンには小さい字がないので、よみの小さい字は大きい字にそろえる
const BIG = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ' };
const yomi = (y) => String(y || '').replace(/[ぁぃぅぇぉっゃゅょゎ]/g, (c) => BIG[c]), plainKana = (t) => t.normalize('NFD').replace(/[\u3099\u309a]/g, ''); // 清音・濁音・半濁音は区別しないで探す
const ALL = E.stations.map((x) => ({ n: x.n, y: plainKana(yomi(x.y)) })), dCache = {};
const destsOf = (f) => (dCache[f] = dCache[f] || E.dests(f, false).map((x) => ({ n: x.n, y: plainKana(yomi(x.y)), fare: x.fare, km: x.km })));

/* ===== 音と案内の声 ===== */
let actx = null;
const audio = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; } catch (e) { return null; } };
function tone(f, t0, len, vol, type) { const c = audio(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0; o.type = type || 'sine'; o.frequency.value = f; o.connect(g); g.connect(c.destination);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); if (type === 'hold') g.gain.setValueAtTime(vol, t + len - 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.start(t); o.stop(t + len + 0.01); }
// 「ピッ」: 実機の録音を測ると 2906.9Hz のほぼ純粋な正弦波で、約0.11秒
function beep() { const c = audio(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.value = 2906.9; o.connect(g); g.connect(c.destination);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.004); g.gain.setValueAtTime(0.16, t + 0.095); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.115); o.start(t); o.stop(t + 0.12); }
const clink = (t0) => { tone(4300 + Math.random() * 500, t0, 0.16, 0.05); tone(6900 + Math.random() * 600, t0 + 0.012, 0.12, 0.03); tone(5200, t0 + 0.07, 0.12, 0.025); };
function noise(t0, len, f, vol, pulse) { const c = audio(); if (!c) return; const n = Math.floor(c.sampleRate * len), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) { const p = pulse ? ((i / c.sampleRate * pulse) % 1 < 0.45 ? 1 : 0.15) : 1; d[i] = (Math.random() * 2 - 1) * p * Math.min(1, i / 400, (n - i) / 900); }
  const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 0.8; g.gain.value = vol; s.connect(q); q.connect(g); g.connect(c.destination); s.start(c.currentTime + t0); }
// 案内の声(ブラウザの音声合成。使えない端末では何もしない)。支払いを終えたその操作の中でしゃべり始めないと、スマホでは鳴らないことがある
const synth = window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
let voiceOn = true, primed = false; try { voiceOn = localStorage.getItem('oomawari-kiosk-voice') !== '0'; } catch (e) {}
function say(t, vol) { if (!synth || (!voiceOn && vol !== 0)) return; try { if (synth.resume) synth.resume(); const u = new SpeechSynthesisUtterance(t); u.lang = 'ja-JP'; if (vol === 0) u.volume = 0; const v = synth.getVoices(), j = v.find((x) => /^ja[-_]JP/i.test(x.lang)) || v.find((x) => /^ja/i.test(x.lang)); if (j) u.voice = j; synth.speak(u); } catch (e) {} }
const hush = () => { try { if (synth) synth.cancel(); } catch (e) {} };
['pointerdown', 'touchend', 'click'].forEach((n) => document.addEventListener(n, () => { if (!primed && synth) { primed = true; say('。', 0); } }, true)); // iPhone は最初の1回を操作の中で鳴らしておく

/* ===== 機械の置きかた =====
   大きい画面: 選ぶあいだは画面に寄り、支払い・受け取りでは口まで見えるように引く。横長で背が低いスマホは、口だけに寄る。
   スマホのたて(cp): 上に画面、支払いのときは下に口。どちらも端末の幅に合わせる */
let cp = false, tight = false;
const phase = () => (S.scr === 'pay' ? 'pay' : S.scr === 'refund' ? 'take' : S.scr === 'issue' ? (S.out ? 'take' : 'print') : 'pick');
const put = (el, x, y, k) => { el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(4)})`; };
function fit() {
  const sa = getComputedStyle($('sa')), T = parseFloat(sa.paddingTop) || 0, L = parseFloat(sa.paddingLeft) || 0, W = innerWidth - L - (parseFloat(sa.paddingRight) || 0), H = innerHeight - T - (parseFloat(sa.paddingBottom) || 0), was = cp, ph = phase(); let cut = false; // W・H はノッチとホームバーをよけた大きさ
  cp = W < 620 && H > W; tight = !cp && H < 480; document.body.classList.toggle('cp', cp);
  wal.className = (S.scr === 'pay' ? 'on ' : '') + (cp || (W - 1620 * H / 1860) / 2 < 214 && !tight ? 'bt' : 'sd') + (H < 480 || (cp && H < 600) ? ' mini' : '') + (S.busyPay ? ' go' : '');
  if (cp) { const k = W / 780, VH = H / k, h = ph === 'pick' ? VH : Math.min(VH * 0.5, { pay: 520, print: 640, take: 330 }[ph]); scr.style.height = (h - 20) + 'px'; put($('top'), L, T, k);
    const dock = ph === 'pay' ? wal.offsetHeight + 14 : 0, room = H - h * k - dock;
    if (ph === 'take') { const q = Math.min(W / 1000, room / 460); put(pan, L + W / 2 - 560 * q, T + h * k + (room > 780 * q ? (room - 780 * q) / 2 : (room - 440 * q) / 2 - 345 * q), q); } // きっぷとおつりの口に寄る
    else { const q = Math.min(W / 1560, room / 780); put(pan, L + (W - 1620 * q) / 2, T + (ph === 'pick' ? H + 50 : h * k + Math.max(0, (room - 780 * q) / 2)), q); } }
  else { scr.style.height = ''; let k, x, y;
    if (ph === 'pick' || (tight && ph === 'print')) { k = Math.min(W / 1370, H / 1080); x = (W - 1620 * k) / 2; y = 0; if (H > 1860 * k) y = (H - 1860 * k) / 2; }
    else if (tight) { const w = W - (ph === 'pay' ? 224 : 0), t = ph === 'take'; k = Math.min(w / (t ? 1000 : 1540), H / (t ? 470 : 780)); x = w / 2 - (t ? 550 : 810) * k; y = -(1080 + (t ? 320 : 0)) * k; }
    else { const d = ph === 'pay' && wal.className.includes('bt') ? wal.offsetHeight + 16 : 0; k = Math.min(W / 1620, (H - d) / 1860); x = (W - 1620 * k) / 2; wal.style.setProperty('--r', Math.max(14, x - 244) + 'px'); y = Math.max(0, (H - d - 1860 * k) / 2); }
    put($('top'), L + x, T + y, k); put(pan, L + x, T + y + 1079 * k, k); cut = 1460 * k > W; }
  document.body.classList.toggle('cut', cut); document.body.classList.toggle('low', tight && ph === 'pick' && W - 1620 * H / 1080 > 230);
  hand.style.setProperty('--z', Math.min(1.7, (W - 32) / 360, (H - 190) / 240).toFixed(3));
  if (was !== cp) paint();
}
addEventListener('resize', () => { document.body.classList.add('now'); fit(); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('now'))); });

/* ===== お金ときっぷの口の絵(1620×780)。画面の中の案内の絵にも同じものを使う ===== */
const tx = (x, y, s, t, o) => `<text x="${x}" y="${y}" font-size="${s}" ${o || ''}>${t}</text>`;
const PANEL = `<symbol id="pnl" viewBox="0 0 1620 780"><g font-family="'BIZ UDPGothic',sans-serif" fill="#3A3D40">
<path d="M0 0H1620V690Q1620 780 1530 780H90Q0 780 0 690Z" fill="url(#pA)"/><path d="M0 0H1620V9H0Z" fill="#fff" opacity=".6"/>
<g fill="#666B70"><rect x="90" y="18" width="430" height="31" rx="3"/><rect x="90" y="54" width="430" height="31" rx="3"/><rect x="560" y="18" width="440" height="67" rx="3"/></g>
<g fill="#F2F2EF">${tx(102, 41, 20, 'クレジットカード・Suica')}${tx(508, 41, 17, 'Card・Suica', 'text-anchor="end"')}${tx(102, 77, 20, 'きっぷ・磁気定期券')}${tx(508, 77, 17, 'Ticket', 'text-anchor="end"')}${tx(582, 48, 23, '紙幣')}${tx(582, 72, 17, 'Bill')}${tx(680, 48, 20, '紙幣はまとめて挿入できます')}${tx(680, 72, 16, 'Insert some bills at one time')}</g>
<rect x="1056" y="18" width="474" height="67" rx="8" fill="none" stroke="#9B9B96" stroke-width="2"/>${tx(1070, 52, 32, '硬貨', 'font-weight="700"')}${tx(1072, 75, 15, 'Coin')}${tx(1150, 45, 15, '硬貨はまとめて')}${tx(1150, 66, 15, '投入できます')}
${[[1296, 500], [1358, 100], [1418, 50], [1478, 10]].map((c) => `<circle cx="${c[0]}" cy="51" r="25" fill="none" stroke="#5A5D60" stroke-width="2.5"/>` + tx(c[0], 58, 20, c[1], 'text-anchor="middle"')).join('')}
<path d="M84 104H1012V640H84Z" fill="#C6C5BF"/><path d="M84 104H1012V118H84Z" fill="#9E9D97" opacity=".7"/>
<rect x="96" y="112" width="400" height="232" rx="22" fill="url(#pB)"/><rect x="684" y="112" width="322" height="232" rx="22" fill="url(#pB)"/><rect x="496" y="150" width="188" height="194" fill="#D6D5CF"/>
<path d="M470 100H716V128Q716 214 593 214Q470 214 470 128Z" fill="url(#pD)" stroke="#A8A7A1" stroke-width="2"/>
<g fill="none" stroke="#F2CB12" stroke-width="13"><path d="M112 322V196Q112 180 128 180H468"/><path d="M700 322V196Q700 180 716 180H1000"/><path d="M534 226V322M646 226V322"/></g>
${tx(120, 150, 22, 'クレジットカード・Suica', 'font-weight="700"')}${tx(1000 - 270, 152, 27, '紙幣', 'font-weight="700"')}${tx(800, 150, 15, 'Bill')}
<g fill="none" stroke="#5A5D60" stroke-width="1.5">${[[866, 128], [934, 128], [866, 148], [934, 148]].map((p) => `<rect x="${p[0]}" y="${p[1]}" width="62" height="17"/>`).join('')}</g>${[[897, 142, 10000], [965, 142, 5000], [897, 162, 2000], [965, 162, 1000]].map((p) => tx(p[0], p[1], 14, p[2], 'text-anchor="middle"')).join('')}
<rect x="124" y="206" width="118" height="120" rx="16" fill="#D9D8D2" stroke="#B5B4AE" stroke-width="2"/>
<rect x="250" y="206" width="214" height="118" rx="5" fill="#0E0F11"/><path d="M286 246L357 230L428 246L446 308H400Q392 286 357 286Q322 286 314 308H268Z" fill="#54779B"/><path d="M286 250L357 236L428 250L433 272H281Z" fill="#EEF2F5"/>${tx(357, 263, 17, 'カード', 'text-anchor="middle" fill="#2B4B6B"')}
<rect x="716" y="206" width="278" height="120" rx="5" fill="#0E0F11"/><rect x="748" y="226" width="214" height="88" rx="4" fill="#54779B"/><path d="M762 278V246L855 232L948 246V278Z" fill="none" stroke="#fff" stroke-width="3"/>${tx(855, 268, 28, '￥', 'text-anchor="middle" fill="#fff"')}<rect x="756" y="280" width="198" height="28" fill="#EEF2F5"/>${tx(855, 301, 19, '重ねて入れられます', 'text-anchor="middle" fill="#2B4B6B"')}
<rect x="104" y="366" width="414" height="66" rx="6" fill="#DEDDD8" stroke="#B0AFA9" stroke-width="2"/>${tx(120, 393, 24, 'きっぷ・磁気定期券', 'font-weight="700"')}${tx(120, 410, 13, 'Ticket · Commuter Pass')}<path d="M364 378H386V412H392V422H364Z" fill="none" stroke="#5A5D60" stroke-width="2"/><rect x="402" y="374" width="78" height="50" rx="4" fill="#1A0708" stroke="#6A6A66" stroke-width="2"/>${tx(486, 421, 18, '枚')}
<rect x="556" y="366" width="450" height="66" rx="6" fill="#DEDDD8" stroke="#B0AFA9" stroke-width="2"/>${tx(790, 397, 29, 'おつり', 'text-anchor="middle" font-weight="700"')}${tx(790, 418, 15, 'Change', 'text-anchor="middle"')}
<path d="M70 660L104 632H1006L1024 758Q1024 764 1016 764H64Q56 764 58 756Z" fill="#2B2B2F"/><path d="M58 750L64 764H1016L1023 750Z" fill="#161618"/>
<path d="M104 452H518L534 620Q534 668 486 668H132Q104 668 104 630Z" fill="url(#pB)" stroke="#ABAAA4" stroke-width="2"/><path d="M182 508H448L486 566L448 620H182L132 566Z" fill="#CFCEC8"/>
<path d="M556 452H1006V566H620V620H556Z" fill="url(#pB)" stroke="#ABAAA4" stroke-width="2"/>
<g fill="none" stroke="#F2CB12" stroke-width="14"><path d="M118 600V486Q118 464 140 464H482Q504 464 504 486V600"/><path d="M572 560V486Q572 464 594 464H1002"/></g>
<rect x="190" y="520" width="250" height="36" rx="6" fill="#0C0C0E"/><rect x="180" y="528" width="14" height="38" rx="4" fill="#1A1A1D"/><rect x="436" y="528" width="14" height="38" rx="4" fill="#1A1A1D"/>
<rect x="640" y="486" width="340" height="42" rx="4" fill="#0C0C0E"/><rect x="654" y="502" width="312" height="7" rx="3" fill="#2C2C30"/>
<rect x="122" y="678" width="196" height="72" rx="4" fill="#6E8FAD"/><path d="M158 690H284V712Q240 700 220 712Q190 722 158 712Z" fill="#141517"/><path d="M206 716H262V742H206Z" fill="#fff"/><path d="M274 740V716M266 724L274 714L282 724" fill="none" stroke="#fff" stroke-width="5"/>
<path d="M542 652H626Q636 652 638 662V732L626 748H548Q538 748 538 738V662Q538 652 542 652Z" fill="#F3D31B" stroke="#1B1B1B" stroke-width="3"/>${tx(588, 676, 20, 'おつり', 'text-anchor="middle" fill="#111"')}${tx(588, 698, 20, '取り忘れ', 'text-anchor="middle" fill="#111"')}${tx(588, 720, 20, '注 意', 'text-anchor="middle" fill="#111"')}<path d="M540 727H637L626 746H548Q540 746 540 738Z" fill="#111"/>${tx(588, 742, 14, 'Caution', 'text-anchor="middle" fill="#F3D31B"')}
<rect x="700" y="582" width="256" height="158" rx="22" fill="#17171A" stroke="#3C3C42" stroke-width="3"/><path d="M718 606Q718 596 730 596H926Q938 596 938 606V622H718Z" fill="#33333A"/>
<path d="M962 566Q1000 560 1000 600V716Q1000 742 974 742Q956 742 956 716Z" fill="#fff" opacity=".22" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
<path d="M1048 118Q1048 104 1062 104H1530Q1544 104 1544 118Q1544 344 1296 344Q1048 344 1048 118Z" fill="#26272A" stroke="#8F8E88" stroke-width="3"/><path d="M1084 128H1508Q1500 292 1296 292Q1092 292 1084 128Z" fill="#141517"/><path d="M1300 292L1508 128H1300Z" fill="#33353A" opacity=".7"/>
<path d="M1070 138Q1084 318 1296 318Q1508 318 1522 138" fill="none" stroke="#F2CB12" stroke-width="14"/><rect x="1284" y="146" width="26" height="92" rx="4" fill="#B8A88C"/><rect x="1294" y="138" width="6" height="108" fill="#222"/>
<path d="M1060 392Q1180 340 1310 392V690H1060Z" fill="#D3D2CC" stroke="#ABAAA4" stroke-width="2"/><rect x="1090" y="414" width="190" height="226" rx="10" fill="#7C7E82" stroke="#F2CB12" stroke-width="9"/>
${['1', '2', '3', '4', '5', '6', '7', '8', '9', '＊', '0', '＃'].map((c, i) => { const x = 1104 + (i % 3) * 56, y = 426 + Math.floor(i / 3) * 52; return `<rect x="${x}" y="${y}" width="50" height="44" rx="6" fill="${i === 9 ? '#EE9AC0' : i === 11 ? '#5FD0B8' : '#F3F3F1'}" stroke="#55575B" stroke-width="2"/>` + tx(x + 25, y + 32, 28, c, 'text-anchor="middle" fill="#222"'); }).join('')}${tx(1130, 664, 18, '訂正', 'text-anchor="middle"')}${tx(1242, 664, 18, '確定', 'text-anchor="middle"')}
<rect x="1346" y="384" width="196" height="306" rx="10" fill="#CBCAC4" stroke="#ABAAA4" stroke-width="2"/><rect x="1364" y="402" width="160" height="126" rx="6" fill="#1B1C1F"/>${tx(1444, 562, 18, 'QRコード', 'text-anchor="middle"')}
</g></symbol>`;
const DEFS = '<defs><linearGradient id="pA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4E3DE"/><stop offset=".6" stop-color="#D6D5CF"/><stop offset="1" stop-color="#B9B8B1"/></linearGradient><linearGradient id="pB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EBEAE6"/><stop offset="1" stop-color="#D0CFC9"/></linearGradient><linearGradient id="pD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D2D1CB"/><stop offset=".75" stop-color="#F3F2EF"/><stop offset="1" stop-color="#C2C1BB"/></linearGradient></defs>';
pan.innerHTML = `<svg viewBox="0 0 1620 780" aria-hidden="true">${DEFS}${PANEL}<use href="#pnl" width="1620" height="780"/></svg><div id="cin"></div><div id="led" role="status"></div><div id="lamp"></div><div id="out" role="button" tabindex="0" aria-label="きっぷを取る" data-a="take"></div><div id="tray" role="button" tabindex="0" aria-label="おつりを取る" data-a="change"></div><div id="hint">おとりください ▼</div>`;
const SEG = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'], SP = { a: 'M5 2H20', b: 'M22 5V17', c: 'M22 23V35', d: 'M5 38H20', e: 'M3 23V35', f: 'M3 5V17', g: 'M5 20H20' };
function led(n) { $('led').innerHTML = (n == null ? '  ' : pad(Math.min(99, n))).split('').map((c) => `<svg viewBox="0 0 25 40" stroke-width="4.4" stroke-linecap="round">${Object.keys(SP).map((k) => `<path d="${SP[k]}" stroke="${c !== ' ' && SEG[c].includes(k) ? '#FF2F4B' : '#3A1016'}"/>`).join('')}</svg>`).join(''); $('led').setAttribute('aria-label', n == null ? '' : n + '枚'); }
// 画面の中の案内の絵。on: 'pay' は入れる所、'take' は取り出す所をオレンジの枠で囲む
function guide(on) { const a = (c, x, y, dy, body) => `<g transform="translate(${x} ${y})"><g class="${c}" style="--y:${dy}px">${body}</g></g>`;
  return `<svg viewBox="-60 -120 1740 900" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="M200 -120H1420V-40H200Z" fill="#8CA4B8"/><path d="M0 -40H1620V10H0Z" fill="#BEBDB8"/><use href="#pnl" width="1620" height="780"/>` + (on === 'pay'
    ? (S.paid ? '' : `<rect class="ho" x="90" y="100" width="410" height="250"/>`) + `<rect class="ho" x="684" y="100" width="326" height="250"/><rect class="ho" x="1036" y="96" width="520" height="256"/>`
      + (S.paid ? '' : a('an', 258, 330, -70, '<rect width="94" height="150" rx="8" fill="#EDEFEE" stroke="#888" stroke-width="2"/><path d="M1 78L93 34V9Q93 1 85 1H9Q1 1 1 9Z" fill="#23A455"/>') + a('an3', 364, 330, -70, '<rect width="94" height="150" rx="8" fill="#F7F7F5" stroke="#888" stroke-width="2"/><text x="0" y="0" font-size="32" fill="#333" transform="translate(36 24) rotate(90)">CARD</text>'))
      + a('an2', 756, 300, -60, '<rect width="196" height="250" fill="#F1F0EA" stroke="#777" stroke-width="3"/><rect x="16" y="16" width="164" height="218" fill="none" stroke="#999" stroke-width="3"/><text x="98" y="150" font-size="80" text-anchor="middle" fill="#222" transform="rotate(180 98 122)">￥</text>')
      + [['an', '#E3C25C', 1130, 44], ['an2', '#B9BDC4', 1226, 38], ['an3', '#B9BDC4', 1316, 34], ['an4', '#B06A36', 1408, 38]].map((c) => a(c[0], c[2], 60, 110, `<circle r="${c[3]}" fill="${c[1]}" stroke="#555" stroke-width="2"/>` + (c[3] === 34 ? '<circle r="9" fill="#26272A"/>' : ''))).join('')
    : (S.slot ? `<rect class="ho" x="92" y="440" width="456" height="330"/>` : '') + (S.chgOut ? `<rect class="ho" x="562" y="440" width="456" height="330"/>` : '') + (S.slot ? a('an', 225, 500, 60, '<rect width="180" height="190" fill="#DDEEE5" stroke="#8AA" stroke-width="3"/><path d="M104 0H128V190H104Z" fill="#8FD0C2"/>') : '')) + '</svg>'; }

/* ===== 状態と画面の切りかえ =====
   S が状態のすべて。go() で次の画面へ(いまの状態を nav に積む)、back() で1つ前の状態にそのまま戻る。set() は同じ画面の書きかえ */
let NEAR = { n: APPC.from, how: 'none' }, located = false;
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
function init() { const t = toMin(APPC.start); return { scr: 'top', modal: null, wait: false, mode: 'oo', from: null, to: null, day: (t >= 0 ? t : 420) < nowMin() ? 1 : 0, hour: t >= 0 ? Math.max(5, Math.floor(t / 60)) : 7, min: t >= 0 ? Math.floor(t % 60 / 10) * 10 : 0, tmode: 'dep', adult: 1, child: 0, dir: 0, len: Math.min(3, Math.max(0, APPC.len | 0)), gray: false, app: true,
  noL: [], noS: [], via: [], kana: '', ktgt: 'from', cpage: 0, page: 0, found: [], relax: '', route: null, buy: 'only', sel: {}, seat: 'free', ret: 'one', rdir: 'go', paid: 0, card: '', rcpt: false, out: false, chg: 0, note: '' }; }
let S = init(), nav = [], mono = false;
function go(name, o) { nav.push(Object.assign({}, S, { wait: false, modal: null })); Object.assign(S, { modal: null, wait: false }, o, { scr: name }); paint(true); fit(); }
function set(o) { Object.assign(S, o); paint(); }
function back() { if (S.wait) return stopSearch(); if (S.modal) return set({ modal: null }); const p = nav.pop(); S = p || init(); paint(true); fit(); }
function reset() { stopSearch(true); clearIssue(); hand.className = ''; hush(); S = init(); nav = []; paint(true); fit(); }

let lay = null, quietTill = 0; // quietTill: 切りかわってすぐのあいだは押しても効かない(すばやく2回押すと、次の画面のボタンまで押してしまうため)
function paint(fade) {
  const V = SCREENS[S.scr], noFoot = S.scr === 'issue' || S.scr === 'refund', html = V();
  if (fade || !lay || lay.dataset.s !== S.scr) { const old = lay, first = !old; lay = document.createElement('div'); lay.className = 'lay' + (first ? '' : ' in'); lay.dataset.s = S.scr; lay.innerHTML = html; scr.insertBefore(lay, foot);
    if (old) { old.style.pointerEvents = 'none'; old.setAttribute('aria-hidden', 'true'); setTimeout(() => old.remove(), 100); quietTill = Date.now() + 240; } }
  else morph(lay, html);
  const d = new Date();
  morph(foot, (noFoot ? '' : (S.scr === 'top' ? '' : B('x', 'cancel', '取消') + (S.scr === 'pay' ? '' : B('o', 'back', '前画面に戻る'))) + B('m', 'mono', mono ? 'カラー表示' : '白黒表示')) + `<time>${md(d)}<br>${d.getHours()}時${pad(d.getMinutes())}分</time>`);
  let ov = $('ov'); const h = S.wait ? WAIT : S.modal ? MODALS[S.modal]() : '';
  if (!h) { if (ov) ov.remove(); } else { if (!ov) { ov = document.createElement('div'); ov.id = 'ov'; ov.className = 'ov'; scr.appendChild(ov); } morph(ov, h); }
  if (S.scr === 'pay') wallet();
}
// 変わったところだけを書きかえる(押している色・スクロールの位置・動いている絵をそのまま残すため)
function morph(live, html) { const t = document.createElement('div'); t.innerHTML = html; mo(live, t); }
function mo(a, b) { const x = [...a.childNodes], y = [...b.childNodes];
  y.forEach((n, i) => { const o = x[i]; if (!o) { a.appendChild(n); return; } if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) { a.replaceChild(n, o); return; }
    if (n.nodeType === 3) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (o.classList.contains('p')) n.classList.add('p');
    for (const q of [...o.attributes]) if (!n.hasAttribute(q.name)) o.removeAttribute(q.name);
    for (const q of n.attributes) if (o.getAttribute(q.name) !== q.value) o.setAttribute(q.name, q.value);
    mo(o, n); });
  for (let i = y.length; i < x.length; i++) a.removeChild(x[i]); }

/* ===== 探す(search-worker.js の中で。探しているあいだも画面は止まらない) ===== */
let worker = null, job = 0, pend = null; const cache = new Map();
function ask(c) { const key = JSON.stringify(c); if (cache.has(key)) return Promise.resolve(cache.get(key));
  return new Promise((ok) => { const id = ++job, done = (r) => { cache.set(key, r); pend = null; ok(r); }, here = () => setTimeout(() => done(E.find(c, RIDDEN).routes), 60);
    pend = { id, stop: () => { if (worker) { worker.terminate(); worker = null; } } };
    if (worker === null) { try { worker = new Worker('search-worker.js?v=' + VER); } catch (e) { worker = false; } }
    if (!worker) return here();
    worker.onmessage = (e) => { if (e.data.id === id && e.data.routes) done(e.data.routes); }; worker.onerror = () => { worker = false; here(); };
    worker.postMessage({ id, c, ridden: RIDDEN, more: false }); }); }
let seekNo = 0;
// 見つからないときは、乗換をふやす → 一段短くする → 方面をおまかせ、の順にゆるめる(ゆるめたことは画面に出す)
async function seek(c) { const no = ++seekNo, tries = [[{}, '']];
  tries.push([{ xfer: 16 }, '乗換を16回まで']); if (c.len > 0) tries.push([{ len: c.len - 1 }, '長さを「' + LENS[c.len - 1] + '」']);
  if (c.want.length) tries.push([{ want: [] }, '方面をおまかせ'], [{ want: [], len: Math.max(0, c.len - 1), xfer: 16 }, '方面をおまかせ・長さを短め・乗換を16回まで']);
  for (const t of tries) { const r = await ask(Object.assign({}, c, t[0])); if (no !== seekNo) return null; if (r.length) return { routes: r, relax: t[1] ? t[1] + 'にして探しました。' : '' }; }
  return { routes: [], relax: '' }; }
function stopSearch(quiet) { seekNo++; if (pend) { pend.stop(); pend = null; } if (S.wait && !quiet) set({ wait: false }); }
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// 「しばらくお待ちください」を出してから進む。実機の問い合わせに合わせて、早く終わっても ms までは待つ
async function waitThen(ms, work, next) { const no = ++seekNo; set({ wait: true }); const t0 = Date.now(), p = work ? work() : null, n2 = seekNo; const r = p ? await p : null; if (p && !r) return; await pause(Math.max(0, ms - (Date.now() - t0))); if (!S.wait || seekNo !== n2 || (!p && no !== seekNo)) return; next(r); }

const appConds = () => { const a = [], q = (l, t) => { if (l && l.length) a.push(t + ' ' + l.join('・')); }; if (APPC.mk) a.push('末期モード'); q(APPC.mustSt, '通る駅'); q(APPC.mustLine, '乗る路線'); q(APPC.noSt, '通らない駅'); q(APPC.noLine, '乗らない路線'); if (APPC.rare === false) a.push('本数の少ない路線は使わない'); if (APPC.noThru) a.push('常磐線の直通は使わない'); if (APPC.prev) a.push('乗った区間を避ける'); return a; };
// 探す条件(アプリと同じ形)。時刻は「出発」ならその時刻から、「到着」ならその時刻まで
function condOf() { const t = S.hour * 60 + S.min, A = S.app ? APPC : Object.assign({}, APP0, { xmin: APPC.xmin, meal: APPC.meal }), a = toMin(APPC.start), b = toMin(APPC.end), dep = S.tmode === 'dep', keep = (x, y) => uniq((x || []).concat(y));
  return Object.assign({}, A, { from: S.from, to: S.to, ic: !S.gray && S.from !== S.to, want: S.dir ? [REGS[S.dir - 1]] : [], avoid: [], len: S.len, gray: S.gray, keep: 16, noLine: keep(A.noLine, S.noL), noSt: keep(A.noSt, S.noS), mustSt: keep(A.mustSt, S.via.filter((n) => n !== S.from && n !== S.to)), xfer: Math.max(12, A.xfer || 0),
    start: toHm(dep ? t : a < t ? a : Math.max(300, t - 780)), end: toHm(dep ? (b > t ? b : Math.min(1439, t + 780)) : t) }); }

/* ===== 計算(運賃・特急券・グリーン券・きっぷ) ===== */
const lineOf = (l) => (l[5] && l[5].disp) || l[0];
const grLegs = (r) => r.legs.map((l, i) => (GREEN.includes(l[0]) ? i : -1)).filter((i) => i >= 0);
// グリーン車は、改札を出ずに続けて乗る区間をまとめて1枚にする(保土ケ谷〜東京〜千葉は1枚)。中央線快速はほかの線と通しにできない
function grUnits(r) { const u = [], cu = (k) => r.legs[k][0] === '中央線快速'; grLegs(r).forEach((i) => { const w = u[u.length - 1]; if (w && w[1] === i - 1 && !cu(i) && !cu(w[1]) && !r.stops[i][2]) w[1] = i; else u.push([i, i]); }); return u; }
const exLegs = (r, e) => r.stopHop.slice(0, -1).map((h, k) => (h < e.j && r.stopHop[k + 1] > e.i ? k : -1)).filter((k) => k >= 0);
const dirs = () => (S.ret === 'one' ? ['go'] : S.mode === 'normal' || S.rdir === 'both' ? ['go', 'back'] : [S.rdir]);
function options() { const r = S.route, out = []; if (!r || S.buy === 'only') return out;
  dirs().forEach((d) => { const f = d === 'go', way = S.ret === 'round' ? (f ? '行き　' : '帰り　') : '', add = (key, l0, l1, a, b, km, fee, name, sub, paper, i, j) => out.push({ key: d + key, d, l0, l1, i, j, a: f ? a : b, b: f ? b : a, km, fee, name, sub, paper, way });
    if (S.buy === 'exp') E.expOptions(r).forEach((e, n) => { const g = exLegs(r, e), fee = E.expFee(e.km, false); add('x' + n, g[0], g[g.length - 1], e.a, e.b, e.km, fee, e.n, e.n + '　' + e.km + 'km　' + yen(fee) + '円', 0, e.i, e.j); });
    else grUnits(r).forEach(([l0, l1]) => { const km = Math.round(sum(r.legs.slice(l0, l1 + 1).map((l) => l[5].km)) * 10) / 10, fee = E.greenFee(km, true); add('g' + l0, l0, l1, r.stops[l0][0], r.stops[l1 + 1][0], km, fee, '普通列車グリーン車', uniq(r.legs.slice(l0, l1 + 1).map(lineOf)).join('・') + '　' + km + 'km　Suica ' + yen(fee) + '円', E.greenFee(km, false)); }); });
  return out; }
const picked = () => options().filter((o) => S.sel[o.key]);
const fareOf = (a, b, ic) => { const t = a && b ? E.ticket(a, b, !!ic) : null; return t && t.fare != null ? t.fare : null; };
const fareNow = () => fareOf(S.from, S.to), icNow = () => (S.from === S.to || (S.route && S.route.gray) ? null : fareOf(S.from, S.to, true)); // 6の字と一周は Suica では乗れない
function total() { const f = fareNow() || 0, two = S.ret === 'round' ? 2 : 1, ch = S.buy === 'green' ? (x) => x : half10; // こどもは半額(グリーン料金はおとなと同じ)
  return (f * S.adult + half10(f) * S.child) * two + sum(picked().map((o) => o.fee * S.adult + ch(o.fee) * S.child)); }
const plainVia = (a, b) => { const q = a !== b ? E.plain(a, b) : null; return q ? E.keiyu(q).join('・') : '－－－'; };
function tickets() { const r = S.route, D = dayAt(S.day), f = fareNow(), day = { d: D.getDate(), m: D.getMonth() + 1 }, k = E.keiyu(r), kei = k.join('・'), rev = k.slice().reverse().join('・'), normal = S.mode === 'normal', t = [];
  const ride = (a, b, via, w) => t.push({ ti: '乗車券', a, b, via: '経由：' + via + (w || ''), day, tail: '日当日限り有効', y: f, c: f == null ? null : half10(f), no: '下車前途無効' });
  if (S.ret === 'one') ride(S.from, S.to, kei); else { ride(S.from, S.to, normal || S.rdir !== 'back' ? kei : plainVia(S.from, S.to), '　（ゆき）'); ride(S.to, S.from, normal || S.rdir !== 'go' ? rev : plainVia(S.to, S.from), '　（かえり）'); }
  picked().forEach((o) => t.push(S.buy === 'green' ? { ti: 'Suicaグリーン券', a: o.a, b: o.b, via: o.name + '　' + o.km + 'km', day, tail: '日当日1回限り有効', y: o.fee, c: o.fee, no: '紙のきっぷ・車内は' + yen(o.paper) + '円' } : { ti: o.name + '　特急券', a: o.a, b: o.b, via: (S.seat === 'free' ? '座席未指定' : '指定席') + '　' + o.km + 'km', day, tail: '日', y: o.fee, c: half10(o.fee), no: S.seat === 'free' ? '空いている席に座れます' : '' }));
  const out = []; t.forEach((x) => { for (let i = 0; i < S.adult; i++) out.push(Object.assign({}, x)); for (let i = 0; i < S.child; i++) out.push(Object.assign({}, x, { y: x.c, kid: true })); });
  const N = new Date(), iss = N.getFullYear() + '.' + String(N.getMonth() + 1).padStart(2, '-') + '.' + String(N.getDate()).padStart(2, '-');
  return out.map((x, i) => Object.assign(x, { iss, st: S.from, no2: 50601 + i })); }
const chars = (s) => [...s].map((c) => `<span>${esc(c)}</span>`).join('');
function tkHtml(t) { const nm = (s, w, c) => { const n = [...s].length, x = Math.min(1, w / (n * 26.5)); return `<div class="nm ${c}" style="--x:${x.toFixed(3)};width:${(w / x).toFixed(1)}px">${chars(s)}</div>`; };
  const v = t.via, L = v.length, two = L > 25, fs = !two ? 12.5 : L <= 62 ? 10.5 : 8.6, cap = Math.floor(316 / fs) * 2 - 1, vt = two && L > cap ? v.slice(0, cap - 1) + '…' : v;
  return `<div class="tk" role="img" aria-label="${esc(t.ti + ' ' + (t.kid ? 'こども ' : '') + t.a + 'から' + t.b + ' ' + yen(t.y) + '円')}">${t.kid ? '<div class="kd">小</div>' : ''}<div class="ti"><u>${t.ti === '乗車券' ? '乗 車 券' : esc(t.ti)}</u></div>${nm(t.a, 116, 'n1')}<svg class="ar" viewBox="0 0 24 18"><path d="M0 6.5H13V1L23 9L13 17V11.5H0Z" fill="#1A1A1A"/></svg>${nm(t.b, 128, 'n2')}
<div class="vi" style="top:${two ? 93 : 98}px;font-size:${fs}px;line-height:1.25;white-space:${two ? 'normal' : 'nowrap'}">${esc(vt)}</div><div class="dt" style="top:119px"><b>${t.day.m}</b>月<b>${t.day.d}</b>${t.tail}</div><div class="pr2" style="top:${two ? 120 : 112}px">￥${yen(t.y)}</div><div class="no">${esc(t.no)}</div>
<div class="i1">${t.iss}</div><div class="i2">${esc(t.st)}駅ＶＦ1発行</div><div class="i3">${t.no2}-01 (2-　)</div><div class="i4">C1</div><div class="ho2"></div></div>`; }
const rcHtml = (r) => `<div class="tk rc2" role="img" aria-label="領収書 ${yen(r.y)}円"><div class="a">${chars('領収書')}</div><div style="left:24px;top:52px;letter-spacing:.28em">Receipt</div><div style="left:190px;right:22px;top:58px;border-bottom:1.5px solid #222;text-align:right;font-size:15px">様</div><div style="left:24px;top:69px">領収年月日</div><div style="left:114px;top:72px">${r.iss}</div><div style="left:38px;top:86px">金　額</div><div style="left:112px;top:87px;font-size:19px">￥${yen(r.y)}</div><div class="sm3" style="right:22px;top:80px">登録番号：T0000000000000</div><div class="sm3" style="right:22px;top:97px">税10%</div>
<div style="left:48px;top:117px">上記金額確かに領収いたしました</div><div style="left:24px;top:138px">購入商品　　　乗車券類</div><div style="left:26px;top:154px">（10127　${r.n}枚）</div><div style="left:24px;top:171px">〇〇旅客鉄道株式会社</div><div style="left:24px;top:192px">${esc(r.st)}駅ＶＦ1発行　20128-02</div><div class="st2">印紙税申告納<br>付につき〇〇<br>税務署承認済</div></div>`;

/* ===== 画面ごとの中身 ===== */
const B = (c, a, t, o) => { o = o || {}; return `<button type="button" class="${c}${o.on ? ' on' : ''}${o.off ? ' off' : ''}" data-a="${a}"${o.v != null ? ` data-v="${esc(o.v)}"` : ''}${o.off ? ' disabled' : ''}${o.on != null ? ` aria-pressed="${!!o.on}"` : ''}${o.al ? ` aria-label="${esc(o.al)}"` : ''}>${t}</button>`; };
const HD = (a, b, c, l2, chip) => `<div class="hd"><h1>${a}<b>${b}</b>${c}${l2 ? '<br>' + l2 : ''}</h1>${chip === false ? '' : B('chip', 'sum', 'ここまでの<br>入力内容')}</div>`;
const NT = (t) => `<p class="nt">${t || ''}</p>`, NEXT = (a, t, off, pre) => `<div class="nx"><span>${pre || 'よろしければ'}</span><i></i>${B('g', a, t, { off })}</div>`;
const WAIT = '<div class="wt" role="status"><strong>しばらくお待ちください</strong><div aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><p>問い合わせ中です</p></div>';
const TRAIN = (c) => `<svg width="56" height="78" viewBox="0 0 56 78" fill="none" stroke="${c}" stroke-width="4" aria-hidden="true"><path d="M8 66V22Q8 4 28 4Q48 4 48 22V66Z"/><path d="M19 8V44H37V8M8 44H19M37 44H48M14 66L10 75M42 66L46 75"/></svg>`;
const people = () => `大人${S.adult}人　こども${S.child}人`, dayT = () => mdw(dayAt(S.day)) + (['本日', '明日'][S.day] || '');
const todaysDir = () => { const d = new Date(); return (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % REGS.length; };
// 駅と路線の縦の並び。seg: 特急・グリーン車を使う区間、h: 1駅ぶんの高さ
function tline(r, o) { o = o || {}; const seg = (i) => (o.seg || []).find((x) => x.l0 <= i && i <= x.l1), n = r.legs.length;
  return `<div class="tl${o.wd ? ' wd' : ''}"${o.h ? ` style="--h:${o.h}px"` : ''}>` + r.stops.map((s, i) => { const g = i < n && seg(i); return `<div>${esc(s[0])}${i < n ? `<span>${g ? `<em class="${S.buy === 'exp' || g.ex ? 'cE' : 'cG'}">${S.buy === 'exp' || g.ex ? '特急' : 'グリーン'}</em>` : ''}${esc((o.top && !i ? 'ＪＲ東日本線（東京近郊区間）\n' : '') + (g && g.name && (S.buy === 'exp' || g.ex) ? g.name : lineOf(r.legs[i])))}</span>` : ''}</div>`; }).join('') + '</div>'; }
function mapSvg(r, big) { const p = r.hopSt.map((n) => E.xy(n)), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), m = big ? 34 : 14; let x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m, y1 = Math.max(...ys) + m; const asp = big ? 1.12 : 0.86, w = Math.max(x1 - x0, (y1 - y0) * asp, 60), h = w / asp; x0 = (x0 + x1 - w) / 2; y0 = (y0 + y1 - h) / 2; const z = w / (big ? 560 : 190), en = [r.stops[0][0], r.stops[r.stops.length - 1][0]];
  return `<svg class="map" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" role="img" aria-label="${esc(r.from + 'から' + r.to + 'の路線図')}"><path class="n" style="stroke-width:${1.6 * z}" d="${E.netPath}"/>${r.legs.map((l) => `<path class="l" style="stroke-width:${6 * z}" stroke="${l[3]}" stroke-linejoin="round" stroke-linecap="round" d="${l[4]}"/>`).join('')}${r.stops.map((s, i) => { const q = E.xy(s[0]), e = !i || i === r.stops.length - 1; return `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(e ? 7 : 4.4) * z}" style="stroke-width:${2.6 * z}"/>`; }).join('')}${big ? r.stops.map((s, i) => { const q = E.xy(s[0]), lf = q[0] > x0 + w * 0.62; return i === r.stops.length - 1 && en[0] === en[1] ? '' : `<text x="${(q[0] + (lf ? -10 : 10) * z).toFixed(1)}" y="${(q[1] + (i === r.stops.length - 1 ? -8 : 7) * z).toFixed(1)}" text-anchor="${lf ? 'end' : 'start'}" style="font-size:${19 * z}px;stroke-width:${5 * z}">${esc(s[0])}</text>`; }).join('') : ''}</svg>`; }
const spanT = (r) => { const s = E.spanMins(r, APPC), a = Math.floor(s[0] / 60), b = Math.round(s[1] / 60); return b > a ? '約' + a + '〜' + b + '時間' : durT(s[1]); };
const minsT = (r) => durT(E.rideMins(r) + (r.legs.length - 1) * 5);
const perPage = () => (cp ? 1 : 2);
const savedList = () => load('saved', []).map((x) => { const r = E.routeById(x.id); return r ? Object.assign(r, { date: x.date }) : null; }).filter(Boolean);

// ふつうの経路: 乗車券だけ・特急を使う・グリーン車を使う、を別々の経路として並べる(実機の経路選択と同じ)
function variants(r) { const v = [{ buy: 'only', sel: {}, fee: 0, seg: [] }]; if (!r) return [];
  E.expOptions(r).forEach((e, n) => { const g = exLegs(r, e); v.push({ buy: 'exp', sel: { ['gox' + n]: true }, fee: E.expFee(e.km, false), tag: '特急 ' + e.n + '　' + e.a + '⇒' + e.b, seg: [{ l0: g[0], l1: g[g.length - 1], name: e.n, ex: true }] }); });
  const u = grUnits(r); if (u.length) { const sel = {}; let fee = 0; u.forEach(([a, b]) => { sel['gog' + a] = true; fee += E.greenFee(sum(r.legs.slice(a, b + 1).map((l) => l[5].km)), true); }); v.push({ buy: 'green', sel, fee, tag: '普通列車グリーン車', seg: u.map(([a, b]) => ({ l0: a, l1: b })) }); }
  return v; }

const SIGN = `<div class="sg">カードの表を上にして<br>矢印の方向にお入れください<svg viewBox="0 0 240 92" aria-hidden="true"><g stroke="#8A8A8A" stroke-width="1.5"><rect x="4" y="6" width="52" height="80" rx="5" fill="#F7F7F5"/><rect x="66" y="6" width="52" height="80" rx="5" fill="#EDEFEE"/><rect x="128" y="6" width="52" height="80" rx="5" fill="#4F7FB2"/></g><text font-size="17" fill="#333" transform="translate(23 20) rotate(90)">CARD</text><path d="M67 46L117 22V11Q117 7 113 7H71Q67 7 67 11Z" fill="#23A455"/><path d="M140 12V80" stroke="#1C3550" stroke-width="9"/><path d="M212 6L234 34H221V86H203V34H190Z" fill="#F0A02C"/></svg></div>`; // カードの入れかたの札

const SCREENS = {
  top: () => { const his = load('kiosk', []), sv = load('saved', []), d = todaysDir(); return `<div class="hd t"><h1>大回りジェネレータ　券売機モード<span>v${VER}</span></h1></div><div class="bd"><div class="mn">
${B('w sh h3', 'quick', TRAIN('#2C8C7C') + `<span><strong>前回と同じ区間</strong><small>${esc(APPC.from)} ⇒ ${esc(APPC.to)}</small></span>`)}${B('w sh h3', 'today', TRAIN('#D2574A') + `<span><strong>${esc(REGS[d])}方面の大回り</strong><small>きょうのおすすめ・${esc(APPC.from)}から</small></span>`)}
${B('b big', 'buy', '<strong>きっぷを買う</strong><hr><span>大回り・乗車券・特急券・グリーン券</span>')}
${B('w h3', 'saved', `<strong>きっぷを受け取る</strong><small>アプリで保存したルート（${sv.length}件）</small>`)}${B('w h3', 'his', `<strong>買ったきっぷを見る</strong><small>${his.length ? esc(his[0].d + '　' + his[0].a + '⇒' + his[0].b) : 'まだありません'}</small>`)}
${B('w h2', 'help', '<strong>ご案内</strong><small>大回りのきまり</small>')}${B('w h2', 'voice', `<strong>案内の声</strong><small>${synth ? (voiceOn ? '入（押すと切）' : '切（押すと入）') : 'この端末では出ません'}</small>`)}${B('w h2', 'app', '<strong>アプリに戻る</strong><small>路線図で探す</small>')}</div></div>`; },
  menu: () => `${HD('', '購入するきっぷ', 'を', 'お選びください', false)}<div class="bd"><div class="mn b2">
${B('b big se', 'oo', '<div class="l1"><svg width="66" height="72" viewBox="0 0 24 27" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M15.5 16l6 8" stroke-width="4"/></svg><strong>大回り検索</strong><em>から購入</em></div><hr><div class="l2">出発駅・到着駅と条件を指定して検索</div>')}
<div class="band">大回りの長さを指定して購入</div>${LENS.map((l, i) => B('w', 'oolen', `<strong>${l}</strong><small>${['半日くらい', '日帰りの1日', '朝から晩まで', 'いちばん遠回り'][i]}</small>`, { v: i })).join('')}
<div class="band">その他のきっぷを購入</div>${B('w', 'normal', '<strong>乗車券のみ</strong><small>ふつうの経路</small>')}${B('w', 'saved', '<strong>保存したルート</strong><small>アプリで保存</small>')}</div></div>`,
  form: () => { const row = (n, v, a, un, t) => `<div class="fr"><span>${n}</span><div${un ? ' class="un"' : ''}>${v}</div><em>${B(un ? 'bl' : 'b', a, t || (un ? '入力' : '変更'), { al: n + (un ? 'を入力' : 'を変更') })}</em></div>`, f = S.from && S.to ? fareNow() : null, ap = appConds(), t = S.from && S.to && E.ticket(S.from, S.to, false);
    return HD('ご利用になる', '区間・日時・人数', 'を', 'お選びください') + NT(!S.from ? '先に出発駅を入力してください。' : !S.day && S.hour * 60 + S.min < nowMin() ? '本日の' + pad(S.hour) + ':' + pad(S.min) + 'は、もう過ぎています。' : '') + `<div class="bd"><div class="fm">
${row('出発駅', S.from ? esc(S.from) : '出発駅を指定してください ▶▶▶', 'inFrom', !S.from)}${row('到着駅', S.to ? esc(S.to === S.from ? S.to + '（一周）' : S.to) + (t ? `<small>きっぷ ${yen(f)}円・まっすぐ行くと${km1(t.km)}km</small>` : '') : '到着駅を指定してください ▶▶▶', 'inTo', !S.to)}
${row('利用日時', `${dayT()}<span>${pad(S.hour)}:${pad(S.min)}</span><span class="tagb">${S.tmode === 'dep' ? '出発' : '到着'}</span>`, 'm:time')}${row('人数', people(), 'm:ppl')}
<p class="cap">▼追加条件を指定する場合は入力してください。</p>${row('条件', `<p><small>方面を</small>${S.dir ? esc(REGS[S.dir - 1]) : 'おまかせ'}</p><p><small>長さを</small>${LENS[S.len]}</p><p><small>グレー（6の字）を</small>${S.gray ? '出す' : '出さない'}</p>`, 'm:cond')}
${S.via.length ? row('経由駅', esc(S.via.join('・')), 'm:cond') : ''}${ap.length ? row('アプリの<br>条件', S.app ? `<p style="font-size:24px">${esc(ap.join('、'))}</p>` : '<p style="font-size:26px;opacity:.7">使わない</p>', 'useApp', false, S.app ? '外す' : '使う') : ''}${NEXT('search', '検索', !(S.from && S.to))}</div></div>`; },
  date: () => { let h = [0, 1].map((k) => { const d = dayAt(k); return B('d', 'day', `<strong>${k ? '明日' : '本日'}</strong><span>${d.getDate()}日(${WD[d.getDay()]})</span>`, { v: k }); }).join('');
    for (let k = 2; k < 7; k++) { const d = dayAt(k), mo = k === 2 || d.getDate() === 1; h += B(mo ? 'b mo' : 'b', 'day', mo ? `${d.getMonth() + 1}月<br>${d.getDate()}(${WD[d.getDay()]})` : `${d.getDate()}<br>(${WD[d.getDay()]})`, { v: k }); }
    return HD('', '乗車日', 'を', 'お選びください', false) + `<div class="bd"><div class="dy">${h}${B('b lt', 'later', md(dayAt(7)) + '以降')}</div></div>`; },
  cal: () => { const s = dayAt(7).getDay(); let h = [...WD].map((w) => `<span>${w}</span>`).join('') + '<i></i>'.repeat(s); for (let k = 7; k <= 30; k++) { const d = dayAt(k); h += B('b', 'day', (k === 7 || d.getDate() === 1 ? `<small>${d.getMonth() + 1}月</small>` : '') + d.getDate(), { v: k, al: mdw(d) }); } return HD('', '乗車日', 'を', 'お選びください', false) + `<div class="bd"><div class="cal">${h}</div></div>`; },
  ppl: () => { const man = (w, h, c) => `<svg class="${c || ''}" width="${w}" height="${h}" viewBox="0 0 20 40"><circle cx="10" cy="7" r="7"/><path d="M1 40V24a9 9 0 0 1 18 0V40Z"/></svg>`, one = (a, c, k) => { const mx = a && c; return B('b' + (k ? ' ' + k : ''), 'people', `<p${mx ? ' class="mx"' : ''}>${mx ? `大人　　${a}人\n<u>こども　${c}人</u>` : a ? `大人　${a}人` : `<u>こども　${c}人</u>`}</p><div>${man(k ? 84 : 31, k ? 168 : 62).repeat(a)}${man(25, 48, 'k').repeat(c)}</div>`, { v: a + ',' + c, al: (a ? '大人' + a + '人' : '') + (c ? 'こども' + c + '人' : '') }); };
    return HD('', 'ご利用人数', 'を', 'お選びください', false) + `<div class="bd"><div class="pl">${one(1, 0, 'b1')}${one(2, 0)}${one(3, 0)}${one(1, 1)}${one(1, 2)}${one(0, 1)}${one(2, 1)}${one(2, 2)}${B('b ot', 'm:ppl', 'その他の人数')}</div></div>`; },
  // 駅をえらぶ。出発駅は当駅(位置情報)と前に使った駅、到着駅(大回り)は運賃がいちばん安い駅を先に出す
  pick: () => { const fr = S.ktgt === 'from'; let h;
    if (fr) { const o = uniq([APPC.from].concat(load('kiosk', []).map((x) => x.a), ['横浜', '東京', '新宿'])).filter((n) => n !== NEAR.n && E.has(n)).slice(0, 3); h = `<p class="cap">▼当駅から</p><div class="g3">${B('b', 'st', esc(NEAR.n), { v: NEAR.n })}</div><p class="sm">${{ gps: '位置情報からいちばん近い駅です', none: '位置情報を調べています…', deny: '位置情報が使えないので、前に使った駅を出しています', far: '近くに対応する駅がないので、前に使った駅を出しています' }[NEAR.how]}</p><p class="cap" style="margin-top:26px">▼そのほかの駅から</p><div class="g3">${o.map((n) => B('b', 'st', esc(n), { v: n })).join('')}</div>`; }
    else { const d = destsOf(S.from), low = d.length ? Math.min(...d.map((x) => x.fare)) : 0, l = d.filter((x) => x.fare === low).slice(0, 9); h = `<p class="cap">▼いちばん安いきっぷ（${yen(low)}円）で行ける駅</p><div class="g3">${l.map((x) => B('b', 'st', `${esc(x.n)}<small>${km1(x.km)}km</small>`, { v: x.n })).join('')}${E.isLoopStation(S.from) ? B('b', 'st', `${esc(S.from)}<small>一周・${yen(fareOf(S.from, S.from))}円</small>`, { v: S.from }) : ''}</div><p class="sm" style="margin-top:10px">大回りは、近い駅までのきっぷで遠回りできます。</p>`; }
    return HD('乗車券の', fr ? '出発駅' : '到着駅', 'をお選びください', '', S.mode === 'oo') + `<div class="bd"><div class="pk">${h}<div class="el"><span>この中にない場合はこちら</span><i></i>${B('b', 'other', 'その他の駅')}</div></div></div>`; },
  kana: () => { const rows = ['あかさたなはまやらわ', 'いきしちにひみゆりを', 'うくすつぬふむよるん', 'えけせてねへめ゛れ　', 'おこそとのほも゜ろー'], n = hits().length, disp = [...S.kana].map((c) => { const d = c.normalize('NFD'); return d.length > 1 ? d[0] + (d[1] === '\u3099' ? '゛' : '゜') : c; }).join(''), none = !S.kana;
    return HD(S.ktgt === 'via' ? '' : '乗車券の', { from: '出発駅名', to: '到着駅名', via: '経由駅名' }[S.ktgt], 'を入力してください', '', S.mode === 'oo') + `<div class="bd"><div class="kn"><div class="ki"><span>入力例：東京　→とうきよう<br>　　　　新大阪→しんおおさか</span><output>${esc(disp)}<i></i></output>${none ? '' : B('r', 'fix', '訂正')}</div>
<div class="ky">${rows.map((r, i) => [...r].map((c) => (c === '　' ? '<i></i>' : B('b' + (i ? '' : ' a') + ('゛゜ー'.includes(c) ? ' t' + (none ? ' q' : '') : ''), 'key', c, { v: c }))).join('')).join('')}</div>
<div class="km">${none ? '' : `<span>入力した文字で始まる駅は${n}駅該当します。<br>${n ? '次の文字を入力するか「表示」を押してください。' : '「訂正」を押して入力しなおしてください。'}</span><i></i>${B('g', 'show', '表示', { off: !n })}`}</div></div></div>`; },
  cand: () => { const h = hits(), P = cp ? 8 : 9, n = Math.max(1, Math.ceil(h.length / P)), g = Math.min(S.cpage, n - 1);
    return HD(S.ktgt === 'via' ? '' : '乗車券の', { from: '出発駅', to: '到着駅', via: '経由駅' }[S.ktgt], 'をお選びください', '', S.mode === 'oo') + NT('・駅名の入力を間違えた場合には「入力しなおす」を押してください。<br>・ご希望の駅がない場合には係員のいる窓口でおたずねください。') + `<div class="bd"><div class="cd">${B('r rd', 'redo', '入力しなおす')}<div class="cg">${h.slice(g * P, g * P + P).map((x) => B('b' + (x.n.length > 5 ? ' l' : ''), 'st', esc(x.n), { v: x.n })).join('')}</div><div class="pg">${B('b', 'cp', '▲前を見る', { v: g - 1, off: g < 1 })}<span>${g + 1}/${n}<small>ページ</small></span>${B('b', 'cp', '次を見る▼', { v: g + 1, off: g >= n - 1 })}</div></div></div>`; },
  routes: () => { const N = S.mode === 'normal', L = N ? variants(S.found[0]) : S.found, P = perPage(), n = Math.max(1, Math.ceil(L.length / P)), g = Math.min(S.page, n - 1), here = L.slice(g * P, g * P + P), adj = S.noL.length + S.noS.length;
    const card = (x, i) => { const no = g * P + i, r = N ? S.found[0] : x, f = fareOf(r.from, r.to), ic = r.from === r.to || r.gray ? null : fareOf(r.from, r.to, true), fee = N ? x.fee : 0, tag = N ? x.tag : [S.mode === 'saved' ? r.from + ' ⇒ ' + (r.to === r.from ? '一周' : r.to) + (r.date ? '（' + r.date.replace(/^\d+-0?(\d+)-0?(\d+)$/, '$1月$2日') + 'に乗った）' : '') : '', r.mk ? '末期モード（正規の大回りではありません）' : '', r.gray ? 'グレー（6の字）・紙のきっぷだけ' : ''].filter(Boolean).join('　'), k = r.legs.length;
      return `<div class="ca"><header>${N ? `<span>所要時間</span><strong>${minsT(r)}</strong><span>乗換 ${k - 1}回</span>` : `<span>距離</span><strong>${km1(r.km)}km</strong><span>${spanT(r)}・乗換${k - 1}回</span>`}${tag ? `<b>${esc(tag)}</b>` : ''}</header><div class="in">${tline(r, N ? { seg: x.seg, wd: k < 5, top: true } : { h: Math.max(41, Math.min(62, Math.floor(((cp ? 560 : 400) - (tag ? 26 : 0)) / k))) })}${N ? '' : `<div class="mp">${mapSvg(r)}${B('b', 'detail', '路線図', { v: no, al: '路線図で見る' })}</div>`}</div>
<footer><p>${fee ? '運賃・料金目安' : '運賃目安'}<small>（大人１人片道）</small></p><div>${yen(f == null ? null : f + fee)}円${ic && !fee ? `<small>IC ${yen(ic)}円</small>` : ''}</div>${B('g', 'choose', '選択', { v: no })}</footer></div>`; };
    const none = S.mode === 'saved' ? ['保存したルートはありません', 'アプリで「保存」したルートがここに出ます。'] : N ? ['この区間の経路が見つかりませんでした', ''] : ['条件に合う大回りが見つかりませんでした', (S.noL.length + S.noS.length ? '「経路を手直しする」をリセットするか、' : '') + (S.via.length ? '前の画面で「経由駅」を外すか、' : '') + (S.app && appConds().length ? '前の画面で「アプリの条件」を外すか、' : '') + '長さ・方面・時刻を変えてください。'];
    return (S.mode === 'saved' ? HD('', '保存したルート', 'を', 'お選びください', false) : HD('ご利用になる', N ? '経路' : '大回りの経路', 'を', 'お選びください', !N)) + NT(S.relax ? esc(S.relax) : '') + `<div class="bd"><div class="rt">${B('', 'pg', '前へ<br>←', { v: g - 1, off: g < 1 })}<div class="cs">${here.length ? here.map(card).join('') : `<div class="ca" style="align-items:center;justify-content:center;gap:16px;padding:20px;font-size:30px;text-align:center;grid-column:1/-1">${none[0]}<small style="font-size:22px">${none[1]}</small></div>`}</div>${cp ? `<span class="n">${L.length ? g + 1 + ' / ' + n : ''}</span>` : ''}${B('', 'pg', '次へ<br>→', { v: g + 1, off: g >= n - 1 })}</div>
<div class="rm"><p>●経路を十分にご確認のうえ、選択してください。<br>●すべての経路が該当しない場合は、<em>取消ボタン</em>を押してから係員のいる窓口におたずねください。</p>${cp || L.length <= P ? '' : `<span class="n">${g + 1}/${n}ページ</span>`}${S.mode === 'oo' ? B('b', 'm:adj', adj ? '手直し中（' + adj + '）' : '経路を手直しする') : ''}</div></div>`; },
  kind: () => { const r = S.route, ex = uniq(E.expOptions(r).map((e) => e.n)), gr = grUnits(r).length, op = (a, t, s) => `<div class="op"><div>${t}${s ? `<small>${esc(s)}</small>` : ''}</div>${B('b', 'kind', '選択', { v: a, al: t.replace(/<[^>]+>/g, '') + 'を選択' })}</div>`;
    return HD('目的地まで', 'どの列車', 'を利用しますか') + `<div class="bd"><div class="ch"><div class="ls" style="padding:20px 0">${ex.length ? op('exp', '<b>特急</b>を利用する区間がある', ex.join('・') + '。乗車券と一緒に特急券を買います。') : ''}${gr ? op('green', '普通列車の<b>グリーン車</b>を利用する', '乗車券と一緒にグリーン券を買います。') : ''}${op('only', '<b>普通列車のみ</b>利用する', '乗車券だけを買います。')}</div></div></div>`; },
  ret: () => { const N = S.mode === 'normal', op = (a, t, s) => `<div class="op"><div>${t}${s ? `<small>${s}</small>` : ''}</div>${B('b', 'ret', '選択', { v: a, al: t + 'を選択' })}</div>`;
    return HD('', '次の中から', '', 'お選びください') + `<div class="bd"><div class="ch"><div class="fr2"><h2>${esc(S.from)}　⇒　${esc(S.to)}</h2><div class="ls">${op('one', '行きのきっぷのみ購入する')}${N ? op('both', '帰りのきっぷも購入する', '行きと同じ区間の乗車券が購入できます。') : op('go', '帰りのきっぷも購入する', '行きは大回り、帰りはまっすぐ') + op('back', '帰りを大回りにする', '行きはまっすぐ、帰りは大回り') + op('both', '行きも帰りも大回りにする', '帰りは同じ道を逆にまわります。')}</div></div></div></div>`; },
  legs: () => { const L = options(), n = picked().length, g = S.buy === 'green'; return HD(g ? 'グリーン車に乗る' : '特急に乗る', '区間', 'を', 'お選びください') + NT(g ? 'グリーン料金は、続けて乗る区間を1枚にまとめて計算します（Suicaの料金）。' : '特急券は区間ごとに発券します。料金と停車駅は目安です。') + `<div class="bd"><div class="ch" style="padding-bottom:14px"><div class="ls sc" style="flex:1;padding:4px 0 12px;gap:16px">${L.map((o) => `<div class="op"><div>${o.way}${esc(o.a)} ⇒ ${esc(o.b)}<small>${esc(o.sub)}</small></div>${B('b', 'leg', S.sel[o.key] ? '選択中' : '選択', { v: o.key, on: !!S.sel[o.key] })}</div>`).join('')}${g ? '' : `<div class="op"><div>席</div><div class="se" style="flex:none">${B('b', 'seat', '指定席', { v: 'res', on: S.seat === 'res' })}${B('b', 'seat', '座席未指定', { v: 'free', on: S.seat === 'free' })}</div></div>`}</div>${NEXT('legsOk', '次へ', !n, n ? '' : '1つ以上えらんで')}</div></div>`; },
  conf: () => { const r = S.route, N = S.mode === 'normal', P = picked(), rd = S.ret === 'round', ic = icNow(), f = fareNow(), W = [];
    if (r.mk) W.push('末期モードのルートです。正規の大回りではありません。'); if (r.gray) W.push('6の字のルートです。係員の判断で認められないことがあります。Suicaでは乗れません。'); const rare = uniq(r.legs.filter((l) => l[5] && l[5].rare).map(lineOf)); if (rare.length) W.push('本数の少ない列車があります：' + rare.join('・')); (r.turns || []).forEach((t) => W.push((t.to || t.at) + 'で折り返します。改札は出ないでください。'));
    const rows = [['選択区間', esc(S.from + '⇒' + S.to) + (S.from === S.to ? '（一周）' : rd ? '（往復）' : '（片道）')], ['乗車日', dayT()], ['人　数', people()]]; if (!N) rows.push(['大回り', `${km1(r.km)}km　${spanT(r)}${rd ? '<br>' + { go: '行きで大回り', back: '帰りで大回り', both: '行きも帰りも' }[S.rdir] : ''}`]);
    if (P.length) rows.push([S.buy === 'green' ? 'グリーン' : `<span>特急券<small>${S.seat === 'free' ? '座席未指定' : '指定席'}</small></span>`, `<p>${P.map((o) => `<i>${esc((o.way + (S.buy === 'exp' ? o.name : '')).trim())}</i> <i>${esc(o.a + '⇒' + o.b)}</i> <i>${yen(o.fee)}円</i>`).join('<br>')}</p>`]);
    const k = r.legs.length, room = (cp ? innerHeight / (innerWidth / 780) - 1010 : 610) - 30, h = Math.max(44, Math.min(66, Math.floor(room / k)));
    const L = N ? `<div class="st"><p style="top:0">${esc(S.from)}</p><svg width="22" height="${cp ? 210 : 330}" viewBox="0 0 22 ${cp ? 210 : 330}" fill="none" stroke="var(--rail)" stroke-width="4">${rd ? `<path d="M11 0V${cp ? 208 : 328}M3 12L11 2L19 12M3 ${cp ? 198 : 318}L11 ${cp ? 208 : 328}L19 ${cp ? 198 : 318}"/>` : `<path d="M11 0V${cp ? 208 : 328}M3 ${cp ? 196 : 316}L11 ${cp ? 208 : 328}L19 ${cp ? 196 : 316}"/>`}</svg><span>${rd ? '往復' : '片道'}${P.length ? '<br>' + uniq(P.map((o) => (S.buy === 'exp' ? '特急 ' + esc(o.name) : 'グリーン車') + '　' + esc(o.a + '⇒' + o.b))).slice(0, 4).join('<br>') : ''}</span><p style="top:${cp ? 250 : 372}px">${esc(S.to)}</p></div>` : `<div class="jr sc">${tline(r, { h, seg: P.filter((o) => o.d === (S.rdir === 'back' && rd ? 'back' : 'go')) })}<div class="bk">乗車券<br>${S.from === S.to ? '一周' : rd ? '&lt;往復&gt;' : '&lt;片道&gt;'}</div></div>`;
    return HD('よろしければ', '確認', 'を', '押してください') + `<div class="bd"><div class="cf"><div class="L"><h2>乗車券</h2>${L}</div><div class="R"><div class="sc" style="flex:1;display:flex;flex-direction:column"><dl class="tb">${rows.map((x) => `<dt>${x[0]}</dt><dd${x[1].startsWith('<p>') ? ' class="mn2"' : ''}>${x[1]}</dd>`).join('')}</dl><div class="gi">ご案内<ul><li>途中下車はできません。</li>${N ? '' : '<li>当日中に、同じ駅を2回通らずに乗ります。</li>'}${W.map((w) => `<li class="wn">${esc(w)}</li>`).join('')}</ul></div></div><div class="sm2"><small>${ic && !rd ? '運賃をICで払うと' + yen(ic) + '円' : ''}</small>合計<b>${yen(f == null ? null : total())}</b>円</div>${NEXT('ok', '確認', f == null)}</div></div></div>`; },
  pay: () => { const t = total(); return `<div class="hd"><h1><b>現金</b>または<b>カード</b>をお入れください<br><span class="s2" style="font-size:.84em">紙幣と硬貨をお使いになる場合は、<b style="font-weight:400">硬貨から先に</b>お入れください</span></h1></div>` + NT(S.paid ? '' : (cp ? '' : 'ICカードのお取り扱いは1枚までになります。<br>') + 'ICカードの残額でお支払いの場合も、きっぷの運賃（10円単位）で取り扱います。') + `<div class="bd"><div class="py"><table class="am">${S.paid ? `<tr><th>投入金額</th><td>${wide(yen(S.paid))}円</td></tr>` : ''}<tr><th>購入金額</th><td>${wide(yen(t))}円</td></tr></table><div class="il">${guide('pay')}${S.paid || cp ? '' : SIGN}</div></div></div>`; },
  refund: () => `<div class="hd"><h1>お取り消しになりました<br>${S.chgOut ? '<b>お金</b>をお受け取りください' : ''}</h1></div><div class="bd"><div class="is"><div class="il">${guide('take')}</div></div></div>`,
  issue: () => { const t = S.total, am = `<table class="am"><tr><th>投入金額</th><td>${S.card ? 'カード' : wide(yen(S.paid)) + '円'}</td></tr><tr><th>購入金額</th><td>${wide(yen(t))}円</td></tr><tr><th>おつり</th><td>${wide(yen(S.chg))}円</td></tr></table>`, rc = `<div class="rc">必要なお客さまは押してください。<i></i>${B('b' + (S.rcpt ? ' dn' : ''), 'rcpt', '領収書')}<small>宛名の記入が必要なお客さまは<br>係員にお申し出ください。</small></div>`;
    if (S.out) return `<div class="hd"><h1><b>${[S.slot, S.chgOut ? 'おつり' : ''].filter(Boolean).join('・') || 'ありがとうございました'}</b>${S.slot || S.chgOut ? 'を<br>お受け取りください' : ''}</h1></div>` + NT('ご利用ありがとうございました。<br>きっぷの記載内容をよくお確かめください。') + `<div class="bd"><div class="is"><div class="il">${guide('take')}</div></div></div>`;
    const r = S.route, k = S.tks.length; return `<div class="hd"><h1>発券中です　しばらくお待ちください<br><span class="s2" style="font-size:.86em"><b style="font-weight:400">領収書</b>をご希望のお客さまは<b style="font-weight:400">領収書ボタン</b>を押してください</span></h1></div><div class="bd"><div class="is"><div class="up">${am}${rc}</div><div class="ad"><section style="background:#F8D21C"><small>遠まわりの計画は、</small><strong>たのしい寄り道の<br>大回りジェネレータで！</strong></section><section style="background:linear-gradient(#F6D32E 38%,#F2A53A 38%)"><small>「このルートに乗った」で</small><strong style="color:#fff;-webkit-text-stroke:2px #B8551A">乗りつぶしが貯まる！</strong></section><section style="background:#0F6B3B;color:#fff"><small>きょうの旅は</small><strong>${S.mode === 'normal' ? esc(S.from) + ' ⇒ ' + esc(S.to) : km1(r.km) + 'km　' + spanT(r)}</strong><small>よい旅を。</small></section></div><p class="pr">${S.cnt ? S.cnt + ' / ' + (k + (S.rcpt ? 1 : 0)) + ' 枚目を発券しています' : '\u00A0'}</p></div></div>`; },
};
const DG = (t, body, ft) => `<div class="dg" role="dialog" aria-label="${t.replace(/<[^>]+>/g, '')}"><h2>${t}</h2><div class="sc">${body}</div><footer>${ft}</footer></div>`;
const OKF = `<s></s><span>よろしければ</span>${B('g', 'close', '決定')}`, CLOSE = `<s></s>${B('o', 'close', 'とじる')}`, chips = (a, L, cur, c) => `<div class="fx">${L.map((x) => B('b' + (c ? ' ' + c : ''), a, esc(x[1]), { v: x[0], on: x[0] === cur })).join('')}</div>`;
const MODALS = {
  time: () => { const ds = []; for (let k = 0; k < 7; k++) { const d = dayAt(k); ds.push([k, ['本日', '明日'][k] || d.getMonth() + 1 + '/' + d.getDate() + '(' + WD[d.getDay()] + ')']); } if (S.day > 6) ds.push([S.day, md(dayAt(S.day))]); const hs = []; for (let i = 4; i < 24; i++) hs.push([i, i]);
    return DG('利用日時<small>をお選びください</small>', `<section><h3>乗車日</h3>${chips('s:day', ds, S.day).replace(/<\/div>$/, B('b', 'later', md(dayAt(7)) + '以降') + '</div>')}</section><section><h3>時</h3>${chips('s:hour', hs, S.hour, 'sq')}</section><section><h3>分</h3>${chips('s:min', [0, 10, 20, 30, 40, 50].map((x) => [x, pad(x)]), S.min, 'sq')}</section><section><h3>時刻は</h3>${chips('s:tmode', [['dep', '出発する時刻'], ['arr', '到着する時刻']], S.tmode)}</section>`, OKF); },
  ppl: () => DG('人数<small>をお選びください</small>', ['adult', 'child'].map((k) => `<section class="stp"><span style="width:130px">${k === 'adult' ? '大人' : 'こども'}</span>${B('b', 'step', '－', { v: k + ',-1', al: '減らす' })}<output>${S[k]}</output>${B('b', 'step', '＋', { v: k + ',1', al: '増やす' })}<span>人</span></section>`).join(''), `<s></s><span>よろしければ</span>${B('g', 'pplOk', '決定')}`),
  cond: () => DG('追加条件<small>をお選びください</small>', `<section><h3>方面</h3>${chips('s:dir', [[0, 'おまかせ']].concat(REGS.map((r, i) => [i + 1, r + '方面'])), S.dir)}</section><section><h3>長さ</h3>${chips('s:len', LENS.map((l, i) => [i, l]), S.len)}</section><section><h3>経由駅（3駅まで。押すと外れます）</h3><div class="fx">${S.via.map((n) => B('b', 'viaX', '× ' + esc(n), { v: n, on: true })).join('')}${S.via.length < 3 ? B('b', 'viaAdd', '駅を追加') : ''}</div></section><section><h3>グレーなルート（6の字。紙のきっぷだけ。係員の判断が分かれます）</h3>${chips('s:gray', [[0, '出さない'], [1, '出す']], S.gray ? 1 : 0)}</section>`, OKF),
  adj: () => { const L = uniq(S.noL.concat(...S.found.slice(0, 16).map((r) => r.legs.map((l) => l[0])))), T = uniq(S.noS.concat(...S.found.slice(0, 16).map((r) => r.stops.slice(1, -1).map((x) => x[0])))), on = (a, v) => a.includes(v); // 候補にある路線・乗りかえ駅
    return DG('経路<small>の手直し</small>', `<p style="margin-top:12px">外したい路線・駅を押して「探しなおす」を押してください。もう一度押すと戻ります。</p><section><h3>乗らない路線</h3><div class="fx">${L.map((n) => B('b', 'adjL', (on(S.noL, n) ? '× ' : '') + esc(n), { v: n, on: on(S.noL, n) })).join('')}</div></section><section><h3>通らない駅</h3><div class="fx">${T.map((n) => B('b', 'adjS', (on(S.noS, n) ? '× ' : '') + esc(n), { v: n, on: on(S.noS, n) })).join('')}</div></section>`, `${B('o', 'adjNo', 'やめる')}${B('b', 'adjClr', 'リセット')}<s></s>${B('g', 'adjGo', '探しなおす').replace('class="g"', 'class="g" style="width:250px"')}`); },
  sum: () => DG('ここまでの入力内容', `<dl class="tb" style="margin-top:14px">${[['区間', (S.from || '－') + ' ⇒ ' + (S.to || '－')], ['利用日時', mdw(dayAt(S.day)) + ' ' + pad(S.hour) + ':' + pad(S.min) + (S.tmode === 'dep' ? ' 出発' : ' 到着')], ['人数', people()], ['条件', (S.dir ? REGS[S.dir - 1] + '方面' : '方面おまかせ') + '・' + LENS[S.len] + (S.via.length ? '・経由 ' + S.via.join('・') : '') + (S.gray ? '・グレーも出す' : '')], ['経路', S.route ? km1(S.route.km) + 'km　' + S.route.via : '－']].map((x) => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>`, CLOSE),
  detail: () => { const r = S.found[S.det]; return DG('経路の詳細', `<div class="mp2" style="padding-top:12px">${mapSvg(r, true)}<div><dl class="kv"><dt>距離</dt><dd><b>${km1(r.km)}</b>km</dd><dt>時間</dt><dd>${spanT(r)}</dd><dt>乗換</dt><dd>${r.legs.length - 1}回</dd><dt>経由</dt><dd style="font-size:22px">${esc(E.keiyu(r).join('・'))}</dd>${r.rare ? '<dt>注意</dt><dd style="font-size:22px">1時間に1本ほどの列車があります</dd>' : ''}</dl></div></div>`, `${B('o', 'close', '前画面に戻る')}<s></s>${B('g', 'choose', '選択', { v: S.det })}`); },
  help: () => DG('係員のご案内', `<section><h3>大回り乗車のきまり</h3><p>・同じ駅を2回通らない（一筆書きになる）ルートで乗ります。<br>・きっぷは、出発駅から到着駅までのいちばん安い運賃です。<br>・改札の外には出られません。出ると、そこで旅は終わりです。<br>・その日のうちに到着駅まで行きます。きっぷもSuicaも当日限りです。<br>・改札や車内でたずねられたら、乗っているルートを見せてください。</p></section><section><h3>この券売機について</h3><p>大回りジェネレータの中の、買い物のまねができる券売機です。お金はかからず、出てくるきっぷでは乗れません。</p></section>`, CLOSE),
};

/* ===== 駅名の入力 ===== */
const DK = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ', た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' }, HD2 = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
const poolOf = () => (S.ktgt === 'from' ? ALL : S.ktgt === 'via' ? ALL.filter((x) => x.n !== S.from && x.n !== S.to && !S.via.includes(x.n)) : S.mode === 'normal' ? ALL.filter((x) => x.n !== S.from) : destsOf(S.from));
function hits(k) { k = plainKana(k == null ? S.kana : k); return k ? poolOf().filter((x) => x.y.startsWith(k)).sort((a, b) => a.y.length - b.y.length || (a.y < b.y ? -1 : 1)) : []; }
// 候補が2駅までしぼれたら、自動で候補の画面に移る(実機の動画では、17駅・10駅ではそのまま、2駅になったところで移っていた)
function typed(k) { set({ kana: k, cpage: 0 }); const n = hits(k).length; if (n === 1 || n === 2) go('cand', { cpage: 0 }); }
function station(n) { // 駅が決まったとき
  if (S.mode === 'normal') { if (S.ktgt === 'from') return go('kana', { from: n, to: null, ktgt: 'to', kana: '' });
    return waitThen(400, null, () => { const r = E.plain(S.from, n); go('routes', { to: n, found: r ? [r] : [], page: 0, relax: '' }); }); }
  // 大回り: 出発駅が決まったら続けて到着駅へ。どちらも決まったら条件の画面に戻る(途中の画面は「前画面に戻る」の道から消す)
  const via = S.ktgt === 'via'; while (nav.length && S.scr !== 'form') { const p = nav.pop(); if (p.scr === 'form') { S = Object.assign({}, S, { scr: 'form' }); } }
  if (via) return set({ via: uniq(S.via.concat(n)).slice(0, 3), kana: '', modal: 'cond', ktgt: 'to' }), paint(true), fit();
  if (S.ktgt === 'from') { const ok = S.to && (n === S.to ? E.isLoopStation(n) : destsOf(n).some((x) => x.n === S.to)); Object.assign(S, { from: n, to: ok ? S.to : null, kana: '', noL: [], noS: [] }); if (!ok) return go('pick', { ktgt: 'to' }); }
  else Object.assign(S, { to: n, kana: '', noL: [], noS: [] });
  paint(true); fit(); }
function locate() { if (located) return; located = true; const no = (h) => { NEAR = { n: APPC.from, how: h }; if (S.scr === 'pick') set({}); }; if (!navigator.geolocation) return no('deny');
  navigator.geolocation.getCurrentPosition((p) => { const r = E.nearest(p.coords.latitude, p.coords.longitude, 1)[0]; if (!r || r.km > 40) return no('far'); NEAR = { n: r.n, how: 'gps' }; if (S.scr === 'pick') set({}); }, () => no('deny'), { timeout: 10000, maximumAge: 600000 }); }

/* ===== 押したときの動き ===== */
const decided = (o) => { const r = o.route || S.route; go(grUnits(r).length || E.expOptions(r).length ? 'kind' : r.from === r.to ? 'conf' : 'ret', o); }; // ルートが決まったあと
const form = (o) => go('form', Object.assign({ mode: 'oo', from: null, to: null, route: null, found: [], noL: [], noS: [], via: [], page: 0 }, o));
const research = () => waitThen(2250, () => seek(condOf()), (r) => { const o = { wait: false, found: r.routes, relax: r.relax, page: 0, route: null }; if (S.scr === 'routes') { Object.assign(S, o); paint(true); } else go('routes', o); }); // 大回りは▶が5つ出るくらいまで待つ(2.25秒)。もっとかかればその分続く
const A = {
  cancel: () => (S.scr === 'pay' && S.paid ? refund() : S.scr === 'refund' || S.scr === 'issue' ? 0 : reset()), back, mono: () => { mono = !mono; scr.classList.toggle('mono', mono); set({}); }, close: () => set({ modal: null }), sum: () => set({ modal: 'sum' }), help: () => { if (S.scr !== 'pay' && S.scr !== 'issue' && !S.wait) set({ modal: 'help' }); },
  buy: () => go('menu'), oo: () => form(), oolen: (v) => form({ len: +v }), quick: () => form({ from: APPC.from, to: APPC.to }), today: () => { const d = destsOf(APPC.from)[0]; form({ from: APPC.from, to: APPC.from === APPC.to || !d ? APPC.to : d.n, dir: todaysDir() + 1 }); },
  saved: () => go('routes', { mode: 'saved', found: savedList(), page: 0, relax: '', route: null }), normal: () => { locate(); go('date', { mode: 'normal', from: null, to: null, route: null, buy: 'only', sel: {} }); },
  his: () => { const h = load('kiosk', []); if (h.length) showHand(h[0], h); }, voice: () => { voiceOn = !voiceOn; try { localStorage.setItem('oomawari-kiosk-voice', voiceOn ? '1' : '0'); } catch (e) {} if (voiceOn) say('案内の声が出ます。'); else hush(); set({}); }, app: () => { location.href = 'index.html'; },
  inFrom: () => { locate(); go('pick', { ktgt: 'from' }); }, inTo: () => { if (!S.from) return A.inFrom(); go('pick', { ktgt: 'to' }); }, other: () => go('kana', { kana: '' }), st: station, useApp: () => set({ app: !S.app }), search: () => research(),
  day: (v) => { if (S.mode === 'oo') { back(); set({ day: +v, modal: 'time' }); } else go('ppl', { day: +v }); }, later: () => go('cal'), people: (v) => { const p = v.split(','); const o = { adult: +p[0], child: +p[1] }; if (S.mode === 'saved') decided(o); else go('pick', Object.assign(o, { ktgt: 'from' })); }, step: (v) => { const p = v.split(','), o = p[0] === 'adult' ? 'child' : 'adult'; set({ [p[0]]: Math.min(9, Math.max(S[o] ? 0 : 1, S[p[0]] + +p[1])) }); }, pplOk: () => { if (S.scr !== 'ppl') return set({ modal: null }); S.modal = null; if (S.mode === 'saved') decided({}); else go('pick', { ktgt: 'from' }); },
  key: (c) => { const k = S.kana, l = k.slice(-1), b = l.normalize('NFD')[0]; if (c === '゛' || c === '゜') { const m = c === '゛' ? DK : HD2, n = m[b]; if (n) typed(k.slice(0, -1) + (n === l ? b : n)); return; } if (c === 'ー' && !k) return; if (k.length < 10) typed(k + c); },
  fix: () => { const l = S.kana.slice(-1), b = l.normalize('NFD')[0]; set({ kana: S.kana.slice(0, -1) + (b !== l ? b : '') }); }, show: () => waitThen(400, null, () => go('cand', { cpage: 0 })), redo: () => { back(); set({ kana: '' }); }, cp: (v) => set({ cpage: +v }),
  pg: (v) => { set({ page: +v }); lay.querySelectorAll('.tl').forEach((e) => { e.scrollTop = 0; }); }, detail: (v) => set({ det: +v, modal: 'detail' }),
  choose: (v) => { if (S.mode === 'normal') { const x = variants(S.found[0])[+v]; return go('ret', { route: S.found[0], buy: x.buy, sel: x.sel, seat: 'free', ret: 'one' }); }
    const r = S.found[+v]; Object.assign(S, { modal: null }); const o = { route: r, from: r.from, to: r.to, buy: 'only', sel: {}, ret: 'one' }; if (S.mode === 'saved') go('date', o); else decided(o); },
  kind: (v) => { const o = { buy: v, sel: {} }; if (S.from === S.to) go(v === 'only' ? 'conf' : 'legs', o); else go('ret', o); },
  ret: (v) => { const sel = Object.assign({}, S.sel), N = S.mode === 'normal'; if (N) Object.keys(S.sel).forEach((k) => { if (k.startsWith('go')) { if (v === 'both') sel['back' + k.slice(2)] = true; } else if (v !== 'both') delete sel[k]; }); go(!N && S.buy !== 'only' ? 'legs' : 'conf', { ret: v === 'one' ? 'one' : 'round', rdir: v === 'one' ? 'go' : v, sel: N ? sel : {} }); },
  leg: (v) => { const s = Object.assign({}, S.sel), L = options(), o = L.find((x) => x.key === v); if (s[v]) delete s[v]; else { if (S.buy === 'exp') L.forEach((x) => { if (x.d === o.d && x.i < o.j && x.j > o.i) delete s[x.key]; }); s[v] = true; } set({ sel: s }); /* 同じ所を走る特急は、どれか1つだけ */ }, seat: (v) => set({ seat: v }), legsOk: () => go('conf'),
  viaAdd: () => go('kana', { ktgt: 'via', kana: '' }), viaX: (v) => set({ via: S.via.filter((n) => n !== v) }),
  adjL: (v) => set({ noL: S.noL.includes(v) ? S.noL.filter((x) => x !== v) : S.noL.concat(v) }), adjS: (v) => set({ noS: S.noS.includes(v) ? S.noS.filter((x) => x !== v) : S.noS.concat(v) }), adjNo: () => set({ modal: null, noL: S.adj0.noL, noS: S.adj0.noS }), adjClr: () => set({ noL: [], noS: [] }), adjGo: () => { S.modal = null; research(); },
  ok: () => waitThen(S.mode === 'normal' ? 400 : 900, null, () => go('pay', { paid: 0, card: '' })), rcpt, take, change, coin: money, hisn: (v) => { const h = load('kiosk', []); showHand(h[+v], h); }, home: () => { hand.className = ''; reset(); }, handx: closeHand,
};
function act(el) { const a = el.dataset.a, v = el.dataset.v, m = /^(\w):(\w+)$/.exec(a); if (m && m[1] === 'm') { if (m[2] === 'adj') S.adj0 = { noL: S.noL, noS: S.noS }; return set({ modal: m[2] }); } if (m && m[1] === 's') return set({ [m[2]]: m[2] === 'tmode' ? v : m[2] === 'gray' ? v === '1' : +v }); if (A[a]) A[a](v, el); }
// 押しているあいだは色を反転する。短く押しても見えるように、最低0.12秒は残す
let held = null, heldAt = 0; const letGo = () => { const b = held; if (!b) return; held = null; setTimeout(() => b.classList.remove('p'), Math.max(0, 120 - (Date.now() - heldAt))); };
scr.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; letGo(); held = b; heldAt = Date.now(); b.classList.add('p'); }, true);
['pointerup', 'pointercancel', 'scroll'].forEach((n) => addEventListener(n, letGo, true));
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const inScr = scr.contains(b); if (inScr && Date.now() < quietTill) return; if (inScr) beep();
  if (S.wait && b.dataset.a !== 'cancel') return; if (inScr) setTimeout(() => act(b), 60); else act(b); }); // 画面のボタンは、押した色が見えてから動く
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute('role') === 'button') { e.preventDefault(); act(e.target); } });

/* ===== 支払いと発券 ===== */
const MONEY = [['bl b10', 10000, '10000'], ['bl b5', 5000, '5000'], ['bl b1', 1000, '1000'], ['cn c500', 500, '500'], ['cn c100', 100, '100'], ['cn c50', 50, '50'], ['cn c10', 10, '10']];
function wallet() { const t = total(), rest = Math.max(0, t - S.paid); morph(wal, `<h2><span>さいふ</span><b>${S.paid ? 'あと ' : ''}${yen(rest)}円</b></h2>` + MONEY.map((m) => `<button type="button" class="${m[0]}" data-a="coin" data-v="${m[1]}" aria-label="${m[2]}円を入れる">${m[2]}</button>`).join('') + (S.paid ? '' : `<button type="button" class="cr" data-a="coin" data-v="ic">ICカード</button><button type="button" class="cr cc" data-a="coin" data-v="cc">クレジットカード</button>`)); }
const at = (x, y) => { const m = new DOMMatrix(getComputedStyle(pan).transform); return [m.a * x + m.e, m.d * y + m.f, m.a]; }; // 口の絵の中の場所 → 端末の px
function fly(el, x, y, sc) { const r = el.getBoundingClientRect(), p = at(x, y), c = el.cloneNode(true); c.removeAttribute('data-a'); c.classList.add('fly'); c.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; document.body.appendChild(c);
  const an = c.animate([{ transform: 'none' }, { transform: `translate(${p[0] - r.left - r.width / 2}px,${p[1] - r.top - r.height / 2 - 26}px) scale(${sc})`, offset: 0.75 }, { transform: `translate(${p[0] - r.left - r.width / 2}px,${p[1] - r.top - r.height / 2}px) scale(${sc * 0.8})`, opacity: 0 }], { duration: 480, easing: 'cubic-bezier(.3,.1,.3,1)' }); an.onfinish = () => c.remove(); }
let payT = null, prT = [];
function money(v, el) { if (S.scr !== 'pay' || S.busyPay) return; const t = total(), k = at(0, 0)[2] * 2.2;
  if (v === 'ic' || v === 'cc') { fly(el, 357, 280, Math.min(1, k)); noise(0.3, 0.3, 1400, 0.05); S.busyPay = true; S.card = v; talk(false); payT = setTimeout(() => { $('cin').className = 'on' + (v === 'cc' ? ' cr' : ''); paid(t); }, 520); fit(); return; }
  const bill = +v >= 1000; if (bill) { fly(el, 855, 262, Math.min(1.2, k)); noise(0.35, 0.4, 900, 0.06); } else { fly(el, 1297, 190, Math.min(1, k)); clink(0.38); }
  S.paid += +v; if (S.paid >= t) { S.busyPay = true; talk(S.paid > t); payT = setTimeout(() => paid(t), 2000); fit(); } set({}); }
const later = (s, f) => prT.push(setTimeout(f, s * 1000));
let said2 = false;
function talk(cash) { hush(); said2 = false; S.spoke = cash; say((cash ? 'おつりやきっぷ' : 'きっぷ') + 'の取り忘れにご注意ください。領収書をご希望のお客様は領収書ボタンを押してください。'); }
// 1枚目が出るまで3.5秒、1枚ごとに2.4秒(実機に近い長さ)。枚数が多いときは、ぜんぶで15秒くらいに収まるように速くする
const PT0 = 3.5; let PTI = 2.4;
function paid(t) { const tks = tickets(), chg = S.card ? 0 : S.paid - t; nav = []; Object.assign(S, { tks, total: t, chg, cnt: 0, out: false, taken: false, chgOut: false, rcpt: false, busyPay: false, scr: 'issue', rcN: null }); paint(true); fit(); led(null); $('out').innerHTML = ''; PTI = Math.max(0.7, Math.min(2.4, 15 / tks.length)); $('out').style.setProperty('--pt', (PTI * 0.9).toFixed(2) + 's');
  later(PT0 - 0.4, () => { $('lamp').className = 'on'; }); tks.forEach((x, i) => later(PT0 + i * PTI, () => sheet(tkHtml(x), i))); if (chg) later(2.2, () => coins(chg)); later(PT0 + tks.length * PTI, finish); }
function sheet(html, i) { noise(0, PTI * 0.88, 1900, 0.035, 11); S.cnt = i + 1; led(S.cnt); const o = $('out'), d = document.createElement('div'); d.className = 's'; const w = [0, 3, -3, 2, -2][i % 5]; d.style.cssText = `rotate:${i ? w * 0.5 : 0}deg;translate:${i ? w : 0}px ${Math.min(i, 6) * 4}px`; d.innerHTML = '<div>' + html + '</div>'; o.appendChild(d); o.classList.add('on'); if (S.scr === 'issue' && !S.out) set({}); }
function finish() { if (S.rcpt && !S.rcOut) { S.rcOut = true; sheet(rcHtml(rcOf()), S.cnt); later(PTI, finish); return; } S.out = true; S.slot = 'きっぷ'; $('hint').textContent = 'きっぷをタッチ ▼'; $('hint').className = 'on'; $('cin').className = ''; paint(true); fit(); if (!said2) { said2 = true; say(S.spoke ? 'きっぷと硬貨をお受け取りください。ありがとうございました。' : 'きっぷをお受け取りください。ありがとうございました。'); } }
const rcOf = () => ({ y: S.total, n: S.tks.length, st: S.from, iss: S.tks[0].iss });
// 領収書は、きっぷのあとに同じ口から出る。押せるのは発券しているあいだだけ(実機と同じ)
function rcpt() { if (!S.rcpt && !S.out) set({ rcpt: true }); }
function coins(n) { const L = []; [5000, 1000, 500, 100, 50, 10].forEach((v) => { while (n >= v) { L.push(v); n -= v; } }); const t = $('tray'); S.chgOut = true; let c = 0;
  t.innerHTML = L.map((v, i) => { if (v >= 1000) return `<div class="bl ${v > 1000 ? 'b5' : 'b1'}" style="animation-delay:${i * 0.15}s;margin:${i * 5}px 0 0 ${i * 6}px">${v}</div>`; const k = c++; return `<div class="cn c${v}" style="width:84px;height:84px;font-size:24px;left:${2 + (k * 47) % 158}px;top:${126 + (k * 29) % 46}px;animation-delay:${0.5 + k * 0.09}s">${v}</div>`; }).join(''); t.classList.add('on'); for (let i = 0; i < c; i++) clink(0.8 + i * 0.09); }
function change() { if (!S.chgOut) return; clink(0); clink(0.08); $('tray').className = ''; $('tray').innerHTML = ''; S.chgOut = false; set({}); homeSoon(); }
// 取るものがなくなったら、少しして最初の画面に戻る
function homeSoon() { if (S.scr === 'refund' ? !S.chgOut : S.taken && !S.chgOut && !hand.className) later(S.scr === 'refund' ? 1 : 3, () => { if (!hand.className) reset(); }); }
// お金を入れたあとで取り消したら、入れた分をおつりの口に返す
function refund() { const n = S.paid; clearTimeout(payT); hush(); nav = []; Object.assign(S, { scr: 'refund', modal: null, wait: false, busyPay: false, slot: '', chg: n }); coins(n); paint(true); fit(); }
function take() { if (S.scr !== 'issue' || !S.out || !$('out').children.length) return; const h = load('kiosk', []), rc = S.rcOut ? rcOf() : null, id = S.route.id; let rec = S.rec;
  if (rec) { rec.rc = rc; h[0] = rec; } else { rec = S.rec = { d: md(new Date()), a: S.from, b: S.to, id, tks: S.tks, rc, c: S.mode === 'normal' ? {} : { len: S.len, want: S.dir ? [REGS[S.dir - 1]] : [], avoid: [] } }; h.unshift(rec); }
  save('kiosk', h.slice(0, 10)); $('out').className = ''; $('out').innerHTML = ''; $('lamp').className = ''; $('hint').className = ''; led(null); S.taken = true; S.slot = ''; set({}); showHand(rec); }
function clearIssue() { clearTimeout(payT); prT.forEach(clearTimeout); prT = []; $('out').className = $('tray').className = $('lamp').className = $('hint').className = $('cin').className = ''; $('out').innerHTML = $('tray').innerHTML = ''; led(null); }
// 手に取ったきっぷ。list があれば「買ったきっぷを見る」
function showHand(r, list) { const i = list ? list.indexOf(r) : -1; hand.innerHTML = `<div class="sc">${r.tks.map((t, k) => `<div class="h" style="animation-delay:${Math.min(k, 8) * 0.07}s">${tkHtml(t)}</div>`).join('')}${r.rc ? `<div class="h" style="animation-delay:${Math.min(r.tks.length, 8) * 0.07}s">${rcHtml(r.rc)}</div>` : ''}</div>
<p>${list ? `${esc(r.d)}に買ったきっぷ（${i + 1}／${list.length}）` : S.chgOut ? 'おつりもお忘れなく。' : '途中の駅で改札を出ると、そこで旅は終わりです。'}</p><footer>${list ? (i > 0 ? B('b', 'hisn', '← 新しい', { v: i - 1 }) : '') + (i < list.length - 1 ? B('b', 'hisn', '前のきっぷ →', { v: i + 1 }) : '') : ''}<a class="g" href="index.html#/route/${encodeURIComponent(r.id)}" id="gogo">このルートで出発する</a>${list ? B('b', 'handx', 'とじる') : S.chgOut ? B('b', 'handx', 'おつりを取る') : B('b', 'home', '最初の画面へ')}</footer>`;
  hand.className = 'on'; hand.querySelector('.sc').scrollTop = 0; // アプリに移るときは、券売機で決めた区間(大回りは長さ・方面も)をアプリの条件に書いておく
  $('gogo').addEventListener('click', () => { const c = load('cond', {}); save('cond', Object.assign(c, { from: r.a, to: r.b }, r.c || {})); }); }
function closeHand() { hand.className = ''; homeSoon(); }

addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // アプリから「戻る」で来たときは、変えた条件を読みなおす
led(null); paint(); document.body.classList.add('now'); fit(); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('now')));
setInterval(() => { if (!S.wait && !held) paint(); }, 20000); // 右下の時計
