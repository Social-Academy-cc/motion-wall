(() => {
'use strict';
const $ = id => document.getElementById(id);
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const D = window.MotionDesk, IX = window.InteractiveDesk, WD = window.WallDemo;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SAMPLE = '社群學院';
const DUR = 3600, CYCLE = 4700;

const CATS = [
  ['文字動效', '字怎麼出場、怎麼強調、怎麼換，大部分的標題和字幕，都可以從這裡選。'],
  ['位移與節奏', '東西怎麼移動、怎麼彈、怎麼停，節奏就是從這裡來的。'],
  ['轉場與版面', '從這個畫面換到下一個畫面，還有版面怎麼排開、怎麼展開。'],
  ['材質與光學', '光、顏色、玻璃和霓虹，讓平面的東西看起來有質感。'],
  ['粒子與自然', '煙火、花瓣、星空、水波，讓畫面多一點生命。'],
  ['互動與元件', '按鈕、選單、進度和載入，網站和 App 裡最常用的小動作。']
];

// effects that can actually render here
const ALL = (window.EFFECTS || []).filter(x => x.k || (x.w && IX && IX.has(x.w)));
// display IDs: category letter + running number inside the category, e.g. T#001
const LETTER = { '文字動效': 'T', '位移與節奏': 'M', '轉場與版面': 'L', '材質與光學': 'F', '粒子與自然': 'P', '互動與元件': 'U' };
for (const [name] of CATS) ALL.filter(x => x.c === name).forEach((x, i) => { x.label = (LETTER[name] || 'X') + '#' + String(i + 1).padStart(3, '0'); });
const byId = new Map(ALL.map(x => [x.id, x]));
$('totalCount').textContent = ALL.length;

/* ---------- favourites ---------- */
const FAV_KEY = 'sa_motion_favs_v1';
let favs = new Set();
try { const r = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); if (Array.isArray(r)) favs = new Set(r.filter(i => byId.has(i))); } catch (e) {}
const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch (e) {} $('favCount').textContent = favs.size; };

/* ---------- prompt + clipboard ---------- */
const promptOf = x => '請幫我加上「' + x.n + '」（' + x.label + '）動態效果。\n它的樣子：' + x.d +
  (x.w ? '\n請做成可以互動的版本，手機和電腦都能用。' : '') +
  '\n用在：（請寫上是網頁或影片的哪個地方）\n長度大約 1.8 到 3 秒，節奏乾淨，不要搶走主角。';
let toastTimer;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 1800); }
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg || '已複製'); return; } catch (e) {}
  const ta = make('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.append(ta); ta.select();
  try { document.execCommand('copy'); toast(msg || '已複製'); } catch (e) { toast('請手動選取文字複製'); }
  ta.remove();
}

/* ---------- painting ---------- */
const items = new Map(); // id -> item
const onScreen = new Set();
let modalOpen = false, raf = 0, last = 0;

function paint(it, ms) {
  if (it.err) return;
  try {
    if (it.x.w) {
      if (!it.demo) it.demo = WD.create(it.x.w, it.mini);
      it.demo.paint(ms % CYCLE, Math.floor(ms / CYCLE));
    } else if (it.ctx) {
      D.draw(it.ctx, it.x.k, Math.min(1, (ms % CYCLE) / DUR), SAMPLE, { theme: 'dark' });
    }
  } catch (e) { it.err = true; it.pv.dataset.err = '1'; console.warn('effect failed', it.x.id, e); }
}
function enter(it) {
  if (it.x.w) { it.mini.inert = true; }
  else { it.canvas.width = 440; it.canvas.height = 245; it.ctx = it.canvas.getContext('2d', { alpha: false }); }
  onScreen.add(it); paint(it, reduce ? 3000 : it.off); kick();
}
function leave(it) {
  onScreen.delete(it);
  if (it.demo) { try { it.demo.dispose(); } catch (e) {} it.demo = null; it.mini.replaceChildren(); }
  if (it.canvas) { it.canvas.width = it.canvas.height = 1; it.ctx = null; }
}
function frame(now) {
  raf = 0;
  if (document.hidden || modalOpen || reduce || !onScreen.size) return;
  if (now - last >= 33) { last = now; for (const it of onScreen) paint(it, now + it.off); }
  raf = requestAnimationFrame(frame);
}
function kick() { if (!raf && !reduce && !modalOpen && !document.hidden) raf = requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', kick);

const io = new IntersectionObserver(es => {
  for (const e of es) { const it = items.get(e.target.dataset.id); if (!it) continue; e.isIntersecting ? enter(it) : leave(it); }
}, { rootMargin: '160px' });

/* ---------- cards ---------- */
function setFav(id, on) {
  on ? favs.add(id) : favs.delete(id); saveFavs();
  const it = items.get(id); if (it) syncCard(it);
  if (current && current.id === id) syncViewer();
  if ($('favDialog').open) renderFavs();
}
function syncCard(it) {
  const on = favs.has(it.x.id);
  it.star.textContent = on ? '★' : '☆'; it.star.setAttribute('aria-pressed', on);
  it.add.textContent = on ? '已加入 ✓' : '加入清單'; it.add.classList.toggle('on', on);
}
function buildCard(x, i) {
  const card = make('article', 'card'); card.dataset.id = x.id;
  card.dataset.text = (x.n + ' ' + x.d + ' ' + x.id + ' ' + x.label + ' ' + x.label.replace('#', '')).toLowerCase();
  const box = make('div', 'pvbox');
  const pv = make('div', 'pv'); pv.tabIndex = 0; pv.setAttribute('role', 'button'); pv.setAttribute('aria-label', '放大預覽 ' + x.n); pv.dataset.id = x.id;
  const it = { x, pv, off: (i * 521) % DUR };
  if (x.w) { it.mini = make('span', 'wall-mini'); it.mini.setAttribute('aria-hidden', 'true'); for (const ev of ['click', 'keydown', 'keyup', 'pointerdown', 'pointerup', 'input', 'change', 'drop']) it.mini.addEventListener(ev, e => e.stopPropagation()); pv.append(it.mini); }
  else { it.canvas = make('canvas'); it.canvas.width = it.canvas.height = 1; it.canvas.setAttribute('aria-hidden', 'true'); pv.append(it.canvas); }
  const tag = make('span', 'etag', x.w ? '可以互動' : '循環預覽');
  it.star = make('button', 'star', '☆'); it.star.type = 'button'; it.star.setAttribute('aria-label', '加入清單 ' + x.n); it.star.onclick = () => setFav(x.id, !favs.has(x.id));
  box.append(pv, tag, it.star);
  const cb = make('div', 'cb');
  const h = make('h4'); h.append(make('strong', '', x.n), make('span', '', x.label));
  const acts = make('div', 'acts');
  const bc = make('button', '', '複製提示詞'); bc.type = 'button'; bc.onclick = () => copy(promptOf(x), '已複製「' + x.n + '」的提示詞');
  it.add = make('button', '', '加入清單'); it.add.type = 'button'; it.add.onclick = () => setFav(x.id, !favs.has(x.id));
  acts.append(bc, it.add);
  cb.append(h, make('p', '', x.d), acts);
  card.append(box, cb);
  const open = () => openViewer(x.id);
  pv.onclick = e => { if (e.isTrusted) open(); }; pv.onkeydown = e => { if (e.isTrusted && e.target === pv && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } };
  items.set(x.id, it); it.card = card; syncCard(it); io.observe(pv);
  return card;
}

const list = $('list');
const sections = new Map();
let n = 0;
for (const [name, intro] of CATS) {
  const arr = ALL.filter(x => x.c === name); if (!arr.length) continue;
  const sec = make('section', 'cat'); sec.id = 'cat-' + sections.size; sec.dataset.cat = name;
  sec.append(make('h3', '', name + '（' + arr.length + '）'), make('p', '', intro));
  const grid = make('div', 'grid'); arr.forEach(x => grid.append(buildCard(x, n++))); sec.append(grid);
  list.append(sec); sections.set(name, sec);
}
saveFavs();

/* ---------- filter ---------- */
let cat = '', q = '';
const chips = $('chips');
function chip(label, value, count) {
  const b = make('button', 'chip'); b.type = 'button'; b.dataset.cat = value; b.append(label); b.append(make('small', '', count)); b.setAttribute('aria-pressed', value === cat);
  b.onclick = () => { cat = value; apply(); if (value) sections.get(value).scrollIntoView({ block: 'start' }); else $('wall').scrollIntoView(); };
  return b;
}
chips.append(chip('全部', '', ALL.length)); for (const [name] of CATS) chips.append(chip(name, name, ALL.filter(x => x.c === name).length));
function apply() {
  chips.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat));
  let any = 0;
  for (const [name, sec] of sections) {
    let c = 0;
    sec.querySelectorAll('.card').forEach(card => { const ok = (!cat || cat === name) && (!q || card.dataset.text.includes(q)); card.hidden = !ok; c += ok; });
    sec.hidden = !c; any += c;
  }
  $('empty').hidden = !!any;
}
$('q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); apply(); });

/* ---------- viewer ---------- */
const viewer = $('viewer');
let current = null, vCleanup = null, vRaf = 0;
const visibleIds = () => [...list.querySelectorAll('.card:not([hidden])')].map(c => c.dataset.id);
function stopViewer() { cancelAnimationFrame(vRaf); vRaf = 0; if (vCleanup) { try { vCleanup(); } catch (e) {} vCleanup = null; } $('vStage').replaceChildren(); }
function syncViewer() { if (!current) return; const on = favs.has(current.id); $('vFav').textContent = on ? '已加入 ✓' : '加入清單'; }
function openViewer(id) {
  const x = byId.get(id); if (!x) return;
  stopViewer(); current = x; modalOpen = true;
  $('vTitle').textContent = x.n + '　' + x.label; $('vDesc').textContent = x.d;
  $('vHint').textContent = x.w ? '這是互動型的效果，你可以直接在上面用滑鼠、手指或滾輪玩玩看。' : '';
  const stage = $('vStage');
  if (x.w) { const host = make('div', 'istage'); stage.append(host); vCleanup = IX.mount(x.w, host); }
  else {
    const c = make('canvas'); c.width = 880; c.height = 490; stage.append(c); const ctx = c.getContext('2d', { alpha: false }); const t0 = performance.now();
    const draw = now => { try { D.draw(ctx, x.k, Math.min(1, ((now - t0) % CYCLE) / DUR), SAMPLE, { theme: 'dark' }); } catch (e) { return; } if (!reduce) vRaf = requestAnimationFrame(draw); };
    draw(t0 + 2600);
    if (!reduce) vRaf = requestAnimationFrame(draw);
  }
  syncViewer();
  if (!viewer.open) viewer.showModal();
}
function step(d) { const ids = visibleIds(); const i = ids.indexOf(current.id); if (i < 0 || !ids.length) return; openViewer(ids[(i + d + ids.length) % ids.length]); }
$('vClose').onclick = () => viewer.close();
$('vPrev').onclick = () => step(-1); $('vNext').onclick = () => step(1);
$('vCopy').onclick = () => copy(promptOf(current), '已複製「' + current.n + '」的提示詞');
$('vFav').onclick = () => setFav(current.id, !favs.has(current.id));
viewer.addEventListener('close', () => { stopViewer(); current = null; modalOpen = false; kick(); });
viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
viewer.addEventListener('keydown', e => { if (e.target.closest('.istage')) return; if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });

/* ---------- favourites dialog ---------- */
const favDialog = $('favDialog');
function renderFavs() {
  const ids = [...favs]; const ol = $('favList'); ol.replaceChildren();
  ids.forEach(id => { const x = byId.get(id); const li = make('li', '', x.label + '　' + x.n); const rm = make('button', '', '移除'); rm.type = 'button'; rm.onclick = () => setFav(id, false); li.append(rm); ol.append(li); });
  $('favEmpty').hidden = ids.length > 0; $('favCopy').disabled = $('favClear').disabled = !ids.length;
}
$('favBtn').onclick = () => { renderFavs(); favDialog.showModal(); };
$('favClose').onclick = () => favDialog.close();
favDialog.addEventListener('click', e => { if (e.target === favDialog) favDialog.close(); });
$('favClear').onclick = () => { [...favs].forEach(id => favs.delete(id)); saveFavs(); items.forEach(syncCard); renderFavs(); };
$('favCopy').onclick = () => {
  const xs = [...favs].map(id => byId.get(id));
  const body = xs.map((x, i) => (i + 1) + '.「' + x.n + '」（' + x.label + '）：' + x.d + (x.w ? '（請做成可以互動的版本）' : '')).join('\n');
  copy('請幫我在這個頁面加上下面的動態效果：\n\n' + body + '\n\n用在：（請寫上是網頁或影片的哪個地方）\n長度大約 1.8 到 3 秒，節奏乾淨，不要搶走主角。', '已複製 ' + xs.length + ' 個效果');
};

/* ---------- example box ---------- */
document.querySelector('[data-copy-example]').addEventListener('click', e => { e.preventDefault(); copy($('examplePre').textContent, '已複製範例提示詞'); });
})();
