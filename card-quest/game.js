{
'use strict';
const app = document.getElementById('app');
const fx = document.getElementById('fx');
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const r2 = d => Array.isArray(d) ? R(d[0], d[1]) : d;
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const fmtT = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};

let run = null, F = null, paused = false;
const wait = ms => new Promise(res => { let left = ms, last = performance.now(); const tick = () => { const n = performance.now(); if (!paused) left -= n - last; last = n; left <= 0 ? res() : requestAnimationFrame(tick); }; requestAnimationFrame(tick); });

// ---------- cards ----------
let uid = 1;
const mkCard = (k, u = 0) => ({ k, u, id: uid++ });
const cdef = c => CARDS[c.k];
const cval = c => cdef(c).val(c.u, run.char);
const ccost = c => { const d = cdef(c); return typeof d.cost === 'function' ? (F ? d.cost(F) : null) : d.cost; };
const poolCards = () => Object.keys(CARDS).filter(k => !CARDS[k].curse && !CARDS[k].starter);
function randCard() { const w = { 1: 6, 2: 3, 3: 1.4 }; const p = poolCards(); let tot = p.reduce((s, k) => s + w[CARDS[k].r || 1], 0), x = Math.random() * tot; for (const k of p) { x -= w[CARDS[k].r || 1]; if (x <= 0) return k; } return p[0]; }
function randCards(n) { const out = new Set(); let guard = 0; while (out.size < n && guard++ < 99) out.add(randCard()); return [...out]; }
function cardHTML(c, o = {}) {
  const d = cdef(c), v = cval(c), cost = ccost(c);
  return `<div class="card k-${d.kind} ${o.cls || ''}" data-i="${o.i ?? ''}" data-id="${c.id}" ${o.tab ? 'tabindex="0" role="button"' : ''}>
    <div class="cost">${cost == null ? (d.costTxt || '?') : cost}</div><div class="stars">${'★'.repeat(c.u)}</div>
    <div class="pic">${ic(d.ic)}</div><div class="cname">${d.name}</div><div class="cdesc">${d.desc(v)}</div></div>`;
}
const maxPotions = () => run.char === 'wanderer' ? 6 : 5;
const LEVEL_NAMES = ['', 'Turtle Shore', 'Snake Swamp', 'Eagle Cliffs', 'Crab Cove', 'Spider Woods', 'Scorpion Sands', 'Eel Deep'];

// ---------- toast & effects ----------
let toastTimer;
function toast(msg, ms = 2200) { const t = document.getElementById('toast'); t.innerHTML = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms); }
function unitEl(id) { return document.querySelector(`.unit[data-id="${id}"]`); }
function floatOn(id, text, cls = '') {
  const el = unitEl(id); if (!el) return; const r = el.getBoundingClientRect();
  const d = document.createElement('div'); d.className = 'float ' + cls; d.textContent = text;
  d.style.left = (r.left + r.width / 2 + R(-14, 14)) + 'px'; d.style.top = (r.top + r.height * .35) + 'px'; fx.appendChild(d); setTimeout(() => d.remove(), 1100);
}
function anim(id, kind) {
  const el = unitEl(id); if (!el || !el.animate) return;
  const k = { shake: [{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }],
    lunge: [{ transform: 'translateX(0)' }, { transform: 'translateX(-26px) scale(1.06)' }, { transform: 'translateX(0)' }],
    lungeR: [{ transform: 'translateX(0)' }, { transform: 'translateX(26px) scale(1.06)' }, { transform: 'translateX(0)' }] }[kind];
  el.animate(k, { duration: kind === 'shake' ? 280 : 340 });
}

// ---------- modal ----------
function modal(html, cls = '') {
  closeModal(); const m = document.createElement('div'); m.className = 'modal ' + cls; m.id = 'modal';
  m.innerHTML = `<div class="mbox">${html}</div>`; document.body.appendChild(m); return m;
}
function closeModal() { const m = document.getElementById('modal'); if (m) m.remove(); }

// ---------- timer & pause ----------
let lastT = performance.now();
setInterval(() => {
  const n = performance.now(), dt = n - lastT; lastT = n;
  if (!run || paused || run.done) return;
  run.ms += dt; const t = document.getElementById('tmr'); if (t) t.textContent = fmtT(run.ms);
  if (F && F.clock != null && !F.over && !F.busyClock) { F.clock -= dt; drawClock(); if (F.clock <= 0) clockOut(); }
}, 250);
function setPause(on) {
  paused = on; document.body.classList.toggle('is-paused', on);
  let ov = document.getElementById('pauseOv');
  if (on && !ov) { ov = document.createElement('div'); ov.id = 'pauseOv'; ov.innerHTML = `<div><h2>Paused</h2><p>The timer${F && F.clock != null ? ' and the underwater clock are' : ' is'} stopped.</p><button id="resume">Keep playing</button></div>`; document.body.appendChild(ov); ov.querySelector('#resume').onclick = () => setPause(false); }
  if (!on && ov) ov.remove();
}
function hudHTML() {
  const pots = []; for (let i = 0; i < maxPotions(); i++) { const p = run.potions[i]; pots.push(p ? `<button class="pot" data-p="${i}" aria-label="${POTIONS[p.k].name}">${ic(POTIONS[p.k].ic)}${p.k === 'run' ? `<i>${p.uses}</i>` : ''}</button>` : '<span class="pot empty"></span>'); }
  return `<div class="hud">
    <div class="lifepill" title="Life / HR"><small>Life</small><b id="lifeTxt">${run.life}/${run.hr}</b><small>HR</small></div>
    <div class="gold"><span class="coin"></span><b id="goldTxt">${run.gold}</b></div>
    <div class="pots">${pots.join('')}</div>
    <div class="hud-r"><span class="lvl">Level ${run.level}</span><span class="tmr" id="tmr">${fmtT(run.ms)}</span>
    <button class="hbtn" id="deckBtn" aria-label="Your deck">Deck ${run.deck.length}</button><button class="hbtn" id="pauseBtn" aria-label="Pause">II</button></div></div>`;
}
function bindHud() {
  const pb = document.getElementById('pauseBtn'); if (pb) pb.onclick = () => setPause(true);
  const db = document.getElementById('deckBtn'); if (db) db.onclick = () => showDeck();
  document.querySelectorAll('.pot[data-p]').forEach(b => b.onclick = () => potionMenu(+b.dataset.p));
}
function refreshHud() { const h = document.querySelector('.hud'); if (h) { h.outerHTML = hudHTML(); bindHud(); } }
function showDeck(list, title = 'Your deck') {
  const cards = list || run.deck;
  const m = modal(`<h2>${title}</h2><div class="cardgrid">${cards.map(c => cardHTML(c)).join('')}</div><button id="mclose">Close</button>`, 'wide');
  m.querySelector('#mclose').onclick = closeModal;
}
function save() { if (run && !run.done) store.set('jcq-run', { run, uid }); }

// ---------- title & characters ----------
function showTitle() {
  F = null; run = null; closeModal();
  const saved = store.get('jcq-run');
  app.innerHTML = `<div class="screen title">
    <div class="tbosses">${['turtle', 'snake', 'eagle', 'crab', 'spider', 'scorpion', 'eelhead'].map(k => `<span>${spr(k)}</span>`).join('')}</div>
    <h1>Jamie's Card Quest</h1><p class="by">A card adventure designed by Jamie</p>
    <div class="tbtns"><button id="newG">New game</button>${saved ? `<button id="contG" class="b2">Continue (level ${saved.run.level})</button>` : ''}
    <button id="howG" class="b3">How to play</button><button id="scoreG" class="b3">Scoreboard</button></div><a class="more" href="../">More of Jamie and Miles's projects</a></div>`;
  document.getElementById('newG').onclick = showChars;
  if (saved) document.getElementById('contG').onclick = () => { run = saved.run; uid = saved.uid || 9999; showMap(); };
  document.getElementById('howG').onclick = howTo;
  document.getElementById('scoreG').onclick = () => showScores();
}
function howTo() {
  const m = modal(`<h2>How to play</h2><ul class="how">
    <li>Climb 7 levels. Each level ends with a <b>junior boss</b> and a <b>boss</b>.</li>
    <li>On the map, tap a spot you can reach. Once you pick a path, you can't go back.</li>
    <li>You get <b>4 energy</b> each turn. Drag an attack card onto the enemy you want to hit. Drag other cards up to play them. You can also tap a card, then tap an enemy.</li>
    <li>Your block lasts 4 turns (3 turns on levels 5 to 7).</li>
    <li>HR is the most life you can have. Winning fights raises your HR and heals you.</li>
    <li>Beat a circled creature and it joins your team as a helper.</li>
    <li>Underwater battles have a clock. If time runs out, whoever has more life left wins.</li>
    <li>If you lose all your life, you start again from the beginning.</li></ul><button id="mclose">Got it</button>`);
  m.querySelector('#mclose').onclick = closeModal;
}
function showScores(highlight) {
  const sc = (store.get('jcq-scores') || []).sort((a, b) => a.ms - b.ms);
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)]);
  const m = modal(`<h2>Scoreboard</h2>${sc.length ? `<ol class="scores">${sc.slice(0, 20).map((s, i) => `<li class="${s.t === highlight ? 'me' : ''}"><b>${ord(i + 1)} place</b><span>${fmtT(s.ms)}</span><small>${esc(CHARS[s.ch]?.name || '')}</small></li>`).join('')}</ol>` : '<p>No finished games yet. Beat all 7 levels to get on the board!</p>'}<button id="mclose">Close</button>`);
  m.querySelector('#mclose').onclick = closeModal;
}
function showChars() {
  app.innerHTML = `<div class="screen chars"><h2>Pick your character</h2><div class="chargrid">${Object.entries(CHARS).map(([k, c]) => `
    <button class="charcard" data-c="${k}"><span class="cspr">${spr(c.spr)}</span><b>${c.name}</b><small>${c.look}</small><em>${c.power}</em></button>`).join('')}</div>
    <button class="b3" id="back">Back</button></div>`;
  document.querySelectorAll('.charcard').forEach(b => b.onclick = () => newRun(b.dataset.c));
  document.getElementById('back').onclick = showTitle;
}
function newRun(ch) {
  uid = 1;
  run = { char: ch, hr: CHARS[ch].hr, life: CHARS[ch].hr, gold: 0, deck: [], potions: [], level: 1, map: null, pos: null, helpers: [], ms: 0,
    monWins: 0, curse: null, mysteryHeals: 0, thiefLvl: 0, deal: null, giftLvl: 0, shop: null };
  for (let i = 0; i < 4; i++) run.deck.push(mkCard('hit'));
  for (let i = 0; i < 3; i++) run.deck.push(mkCard('defend'));
  run.deck.push(mkCard('pokeBlock'));
  enterLevel(1);
}
function enterLevel(L) { run.level = L; run.map = genMap(L); run.pos = null; run.shop = null; save(); showMap(); }

// ---------- map ----------
const TYPES_MID = [['monster', 28], ['beast', 14], ['catchM', 8], ['catchB', 6], ['store', 12], ['heal', 9], ['mystery', 14], ['chest', 9]];
function wpick(list, rnd) { const tot = list.reduce((s, x) => s + x[1], 0); let x = rnd() * tot; for (const [k, w] of list) { x -= w; if (x <= 0) return k; } return list[0][0]; }
function genMap(L) {
  const rnd = mulberry(L * 7919 + 31);
  const nodes = {}, edges = [];
  const key = (r, l) => r + '_' + l;
  const add = (r, l) => { const k = key(r, l); if (!nodes[k]) nodes[k] = { id: k, r, l, x: 14 + l * 24 + (rnd() * 8 - 4), type: 'monster' }; return nodes[k]; };
  const crosses = (r, a, b) => edges.some(([f, t]) => { const nf = nodes[f], nt = nodes[t]; if (!nf || !nt || nf.r !== r) return false; return (nf.l < a && nt.l > b) || (nf.l > a && nt.l < b); });
  const starts = [0, 3, Math.floor(rnd() * 4), Math.floor(rnd() * 4)];
  for (const s of starts) {
    let l = s; add(1, l);
    for (let r = 1; r < 7; r++) {
      let nl = Math.max(0, Math.min(3, l + [-1, 0, 1][Math.floor(rnd() * 3)]));
      if (crosses(r, l, nl)) nl = l;
      add(r + 1, nl); const e = [key(r, l), key(r + 1, nl)]; if (!edges.some(x => x[0] === e[0] && x[1] === e[1])) edges.push(e); l = nl;
    }
  }
  for (const n of Object.values(nodes)) {
    if (n.r === 1) n.type = 'monster';
    else if (n.r === 2) n.type = wpick([['monster', 45], ['mystery', 25], ['catchM', 20], ['chest', 10]], rnd);
    else n.type = wpick(n.r < 4 ? TYPES_MID.filter(t => t[0] !== 'heal') : TYPES_MID, rnd);
  }
  const mid = Object.values(nodes).filter(n => n.r >= 3);
  if (!mid.some(n => n.type === 'store')) { const c = mid.filter(n => n.r === 4 || n.r === 5); (c[0] || mid[0]).type = 'store'; }
  // each new game, one or two things change around
  const changeable = Object.values(nodes).filter(n => n.r >= 2);
  for (let i = 0, k = R(1, 2); i < k; i++) { const n = pick(changeable); n.type = pick(['monster', 'beast', 'mystery', 'chest', 'store', 'catchM'].filter(t => t !== n.type && (n.r >= 3 || t !== 'beast'))); }
  for (const n of Object.values(nodes)) if (L >= 5 && /monster|beast|catch/.test(n.type)) n.w = Math.random() < (L === 7 ? .25 : .35);
  const top = { junior: { id: 'junior', r: 8, x: 50, type: 'junior' }, heal: { id: 'rest', r: 9, x: 50, type: 'heal' }, boss: { id: 'boss', r: 10, x: 50, type: 'boss' } };
  for (const n of Object.values(nodes)) if (n.r === 7) edges.push([n.id, 'junior']);
  edges.push(['junior', 'rest'], ['rest', 'boss']);
  for (const n of Object.values(nodes)) if (n.r === 1) edges.push(['base', n.id]);
  const all = [{ id: 'base', r: 0, x: 50, type: 'base', done: true }, ...Object.values(nodes), top.junior, top.heal, top.boss];
  return { nodes: all, edges };
}
const nodeById = id => run.map.nodes.find(n => n.id === id);
const availNodes = () => { const from = run.pos || 'base'; return run.map.edges.filter(e => e[0] === from).map(e => e[1]); };
function nodeIcon(n) {
  if (n.type === 'junior' || n.type === 'boss') { const d = BOSS[run.level][n.type]; const k = d.sections ? 'eelhead' : d.spr; return `<span class="sil">${spr(k, d.arg)}</span>`; }
  const k = { monster: 'monster', beast: 'beast', catchM: 'catchM', catchB: 'catchB', store: 'store', heal: 'heal', mystery: 'mystery', chest: 'chest', base: 'base' }[n.type];
  return S(MAPI[k]);
}
const NODE_LABEL = { monster: 'Monster', beast: 'Beast', catchM: 'Monster you can catch', catchB: 'Beast you can catch', store: 'Store', heal: 'Healing spot', mystery: 'Mystery', chest: 'Treasure', base: 'Base', junior: 'Junior boss', boss: 'Boss' };
function showMap() {
  F = null; closeModal(); save();
  const L = run.level, rowH = 92, H = 11 * rowH + 120;
  const y = r => H - 70 - r * rowH - (r >= 8 ? (r - 7) * 26 : 0);
  const av = availNodes();
  const lines = run.map.edges.map(([a, b]) => { const A = nodeById(a), B = nodeById(b); return `<line x1="${A.x}" y1="${y(A.r)}" x2="${B.x}" y2="${y(B.r)}"/>`; }).join('');
  const jd = BOSS[L].junior, bd = BOSS[L].boss;
  const nodes = run.map.nodes.map(n => {
    const big = n.type === 'junior' || n.type === 'boss';
    const cls = ['node', 't-' + n.type, big ? 'big' : '', av.includes(n.id) ? 'avail' : '', n.done ? 'done' : '', run.pos === n.id ? 'here' : '', n.w ? 'wet' : ''].join(' ');
    const lab = n.type === 'junior' ? `<em>${jd.hp} HR</em>` : n.type === 'boss' ? `<em>${bd.hp} HR</em>` : '';
    return `<button class="${cls}" data-id="${n.id}" style="left:${n.x}%;top:${y(n.r)}px" aria-label="${NODE_LABEL[n.type]}${n.w ? ' (underwater)' : ''}">${nodeIcon(n)}${lab}</button>`;
  }).join('');
  app.innerHTML = `<div class="screen mapscreen">${hudHTML()}
    <div class="mapwrap" id="mapwrap"><div class="map" style="height:${H}px">
      <div class="maptitle">Level ${L}: ${LEVEL_NAMES[L]}</div>
      <svg class="paths" viewBox="0 0 100 ${H}" preserveAspectRatio="none">${lines}</svg>${nodes}
    </div></div>
    <div class="mapkey">${['monster', 'beast', 'catchM', 'store', 'heal', 'mystery', 'chest'].map(k => `<span>${S(MAPI[k])}${NODE_LABEL[k].replace(' you can catch', ' to catch')}</span>`).join('')}${L >= 5 ? '<span><i class="wetdot"></i>Underwater</span>' : ''}</div></div>`;
  bindHud();
  const wrap = document.getElementById('mapwrap');
  const cur = run.pos ? nodeById(run.pos) : { r: 0 };
  requestAnimationFrame(() => { wrap.scrollTop = y(cur.r) - wrap.clientHeight * .7; });
  let locked = false;
  wrap.querySelectorAll('.node').forEach(b => b.onclick = () => {
    if (locked || !b.classList.contains('avail')) return; // can't go there: nothing happens
    locked = true; b.classList.add('chosen');
    setTimeout(() => { b.insertAdjacentHTML('beforeend', '<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/></svg>'); }, 1000);
    setTimeout(() => goNode(nodeById(b.dataset.id)), 1800);
  });
  if (run.giftLvl < L && !run.pos) setTimeout(baseGift, 300);
}
function goNode(n) {
  run.pos = n.id; n.done = true; save();
  const w = !!n.w, L = run.level;
  switch (n.type) {
    case 'monster': return startFight({ kind: 'monster', water: w });
    case 'beast': return startFight({ kind: 'beast', water: w });
    case 'catchM': return startFight({ kind: 'monster', water: w, catchable: true });
    case 'catchB': return startFight({ kind: 'beast', water: w, catchable: true });
    case 'store': return showStore();
    case 'heal': return showHeal();
    case 'chest': return showChest();
    case 'mystery': return showMystery();
    case 'junior': return startFight({ kind: 'junior', water: L === 7 });
    case 'boss': return startFight({ kind: 'boss', water: L === 7 });
  }
}
function baseGift() {
  const L = run.level, fr = FRIENDS[L - 1], g = 15 + 10 * L, pk = pick(Object.keys(POTIONS)), ck = randCard();
  const m = modal(`<div class="friend">${spr(fr)}</div><h2>Hi! I'm ${FRIEND_NAMES[fr]}.</h2><p>Welcome to level ${L}. Pick a gift for your journey:</p>
    <div class="choices"><button data-g="gold"><span class="coin big"></span>${g} gold</button>
    <button data-g="pot">${ic(POTIONS[pk].ic)}${POTIONS[pk].name}</button>
    <button data-g="card" class="cardpick">${cardHTML(mkCard(ck))}</button></div>`);
  m.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
    const t = b.dataset.g;
    if (t === 'gold') run.gold += g;
    if (t === 'pot') { if (!addPotion(pk)) return toast('Your potion bag is full!'); }
    if (t === 'card') run.deck.push(mkCard(ck));
    run.giftLvl = L; save(); showMap();
  });
}
function addPotion(k) { if (run.potions.length >= maxPotions()) return false; run.potions.push({ k, uses: k === 'run' ? 5 : 1 }); return true; }

// ---------- fights ----------
let eid = 1;
function mkEnemy(d, x = {}) {
  const hp = x.hp ?? d.hp;
  return { id: 'e' + eid++, d, name: x.name || d.name, spr: x.spr || d.spr, arg: d.arg, hp, max: hp, atk: x.atk || d.atk, blk: x.blk || d.blk || null, block: 0, t: 0,
    st: { sleep: 0, nat: false, poison: null, weak: 0, shrink: 0, fly: 0, burrow: 0, skip: 0 }, intent: null, tag: x.tag || d.tag || '', boss: !!x.boss, order: x.order, size: x.size || '' };
}
function compose(kind, L, water, catchable) {
  const [lo, hi] = LV[L][kind === 'beast' ? 'b' : 'm']; const total = R(lo, hi);
  const pool = Object.keys(MON).filter(k => { const m = MON[k]; return L >= m.lv[0] && L <= m.lv[1] && (water ? m.el !== 'land' : m.el !== 'water') && (!m.beastOnly || kind === 'beast'); });
  const n = catchable ? 1 : kind === 'beast' ? R(1, L < 2 ? 2 : 3) : R(1, 2);
  const same = Math.random() < .5, first = pick(pool.filter(k => !MON[k].beastOnly || n === 1 || true));
  const share = total / n, out = [];
  let left = total;
  for (let i = 0; i < n; i++) {
    const k = same || i === 0 ? first : pick(pool.filter(x => !MON[x].beastOnly));
    let hp = i === n - 1 ? left : (same ? Math.round(share) - R(1, 4) * (i % 2 ? 1 : -1) : Math.round(share * (.85 + Math.random() * .3)));
    hp = Math.max(8, hp); left -= hp;
    const m = MON[k], f = [1, .75, .6][n - 1], add = Math.round(1.3 * (L - m.lv[0]) + (L - 1) * .4);
    const atk = [Math.max(1, Math.round((m.atk[0] + add) * f)), Math.max(2, Math.round((m.atk[1] + add) * f))];
    out.push(mkEnemy(m, { hp, atk, blk: [Math.max(2, atk[0] - 1), Math.max(3, atk[1] - 1)] }));
  }
  return out;
}
function startFight(spec) {
  const L = run.level;
  F = { spec, kind: spec.kind, level: L, water: !!spec.water, catchable: !!spec.catchable, enemies: [], draw: [], hand: [], disc: [], gone: [], energy: 4, maxE: 4,
    turn: 0, busy: true, over: false, startLife: run.life, clock: null, thPlayed: 0, stingBonus: 0, eel: null, regrow: [], sel: null, last: null, th: 0, gr: 0, wake: 0,
    p: { block: [], poison: null, weak: 0, str: 0, mult: null, sleep: 0, skip: 0, web: null, limit: 0, regen: null, played: 0, mirror: 0, spiky: 0, thorns: 0, second: 0, command: null } };
  F.helpers = run.helpers.map(h => { const out = F.water ? h.el === 'land' : h.el === 'water'; const cap = out ? Math.round(h.max * .75) : h.max; const hp = Math.min(h.hp, cap); return { ...h, id: 'h' + h.uid, hp, fmax: cap, start: hp, out }; });
  F.draw = shuffle(run.deck.map(c => ({ ...c })));
  if (spec.kind === 'junior' || spec.kind === 'boss') {
    const d = BOSS[L][spec.kind];
    if (d.sections) {
      F.eel = { wrap: d.wrapMax, ecut: 3, regrow: d.regrow, t: 0 };
      const nm = ['Head', 'Middle', 'Tail'], sp = ['eelhead', 'eelbody', 'eeltail'];
      d.sections.forEach((hp, i) => F.enemies.push(mkEnemy(d, { hp, name: `${d.name} ${nm[i]}`, spr: sp[i], tag: 'eelsec', order: i, boss: true, size: 'eel' })));
    } else {
      const e = mkEnemy(d, { boss: true, size: 'boss' }); F.enemies.push(e);
      if (d.legs) for (let i = 0; i < d.legs.n; i++) F.enemies.push(mkEnemy({ name: 'Spider Leg', spr: 'spiderleg', atk: d.legs.atk, el: 'land' }, { hp: R(...d.legs.hp), tag: 'leg', size: 'small' }));
    }
  } else {
    F.enemies = compose(spec.kind, L, F.water, spec.catchable);
    if (L <= 2 && Math.random() < (L === 1 ? .5 : .4)) { const e = pick(F.enemies); e.st.sleep = R(1, 3); e.st.nat = true; }
    const node = run.pos && nodeById(run.pos); F.wake = L === 1 ? 0 : (node && node.r >= 5 ? .5 : 0);
  }
  F.goldTotal = F.enemies.reduce((s, e) => s + e.max, 0);
  F.initial = F.enemies.map(e => ({ name: e.name, spr: e.spr, max: e.max, atk: e.atk, el: e.d.el }));
  if (F.water) F.clock = 1000 * (spec.kind === 'junior' || spec.kind === 'boss' ? R(750, 900) : spec.kind === 'beast' ? R(480, 630) : R(540, 720));
  chooseIntents();
  showFight();
  const title = spec.kind === 'boss' ? `Boss: ${BOSS[L].boss.name}!` : spec.kind === 'junior' ? `Junior boss: ${BOSS[L].junior.name}!` : spec.catchable ? `Beat it and it joins your team!` : spec.kind === 'beast' ? 'Beast fight!' : 'Monster fight!';
  banner(title + (F.water ? '<br><small>Underwater! Watch the clock.</small>' : ''));
  setTimeout(() => startPlayerTurn(true), 900);
}
function banner(html) { const b = document.createElement('div'); b.className = 'banner'; b.innerHTML = html; document.querySelector('.fight')?.appendChild(b); setTimeout(() => b.remove(), 1800); }
const targetable = e => e.hp > 0 && !e.st.fly && !e.st.burrow;
const targets = () => F.enemies.filter(targetable);

function monAI(f, e) {
  const sp = e.d.sp;
  if (sp && Math.random() < .3) {
    if (sp === 'dust') return { t: 'sp', k: 'weak', n: 2, label: 'Glowing dust' };
    if (sp === 'ink') return { t: 'sp', k: 'weak', n: 2, label: 'Ink squirt' };
    if (sp === 'shell') return { t: 'blk', n: r2(e.blk) * 2, label: 'Stone skin' };
    if (sp === 'drain') return { t: 'sp', k: 'drain', n: r2(e.atk), label: 'Bite and drink' };
    if (sp === 'burrow') return { t: 'sp', k: 'burrow', n: r2(e.blk), label: 'Digs underground' };
    if (sp === 'poison') return { t: 'sp', k: 'poison', dmg: Math.ceil(r2(e.atk) / 2), p: 2, pt: 3, label: 'Poison' };
    if (sp === 'multi') { const a = Math.max(1, Math.round((e.atk[0] + e.atk[1]) / 5)); return { t: 'multi', hits: [a, a, a], label: 'Triple bite' }; }
    if (sp === 'brood' && f.enemies.filter(x => x.tag === 'broodbaby').length < 3) return { t: 'sp', k: 'brood', label: 'Shoots out a baby' };
  }
  if (e.blk && Math.random() < .18) return { t: 'blk', n: r2(e.blk) };
  return { t: 'atk', n: r2(e.atk) };
}
function chooseIntents() {
  const secs = F.enemies.filter(e => e.tag === 'eelsec').sort((a, b) => a.order - b.order);
  secs.forEach((s, i) => s.lead = i === 0);
  for (const e of F.enemies) {
    if (e.lead === false) { e.intent = null; continue; }
    e.intent = e.d.ai ? e.d.ai(F, e) : monAI(F, e); e.t++;
  }
}
function drawCards(n) {
  for (let i = 0; i < n; i++) {
    if (F.hand.length >= 10) break;
    if (!F.draw.length) { if (!F.disc.length) break; F.draw = shuffle(F.disc); F.disc = []; }
    F.hand.push(F.draw.pop());
  }
}
async function startPlayerTurn(first) {
  if (!F || F.over) return;
  const P = F.p;
  if (!first) {
    if (P.poison) { run.life -= P.poison.n; floatOn('p', '-' + P.poison.n + ' poison', 'poison'); if (--P.poison.t <= 0) P.poison = null; if (run.life <= 0) { await playerDown(); if (F.over) return; } }
    if (P.regen) { heal(P.regen.n); if (--P.regen.t <= 0) P.regen = null; }
  }
  if (P.sleep > 0) { P.sleep--; F.busy = true; renderFight(); toast('You are asleep… zzz'); floatOn('p', 'zzz', 'sleep'); await wait(1500); return enemyPhase(); }
  if (P.skip > 0) { P.skip--; F.busy = true; renderFight(); toast('The eel is wrapped around you! You skip this turn.'); await wait(1600); return enemyPhase(); }
  F.maxE = P.web ? P.web.max : 4; F.energy = F.maxE;
  if (P.web && --P.web.t <= 0) P.web = null;
  P.played = 0; drawCards(5);
  F.busy = false; F.sel = null; renderFight();
}
function heal(n) { const b = run.life; run.life = Math.min(run.hr, run.life + n); if (run.life > b) floatOn('p', '+' + (run.life - b), 'heal'); }
function addBlock(n) { F.p.block.push({ n, t: F.level >= 5 ? 3 : 4 }); floatOn('p', '+' + n + ' block', 'blk'); }
const blockTotal = () => F.p.block.reduce((s, b) => s + b.n, 0);

async function dmgEnemy(e, d, o = {}) {
  if (!e || e.hp <= 0 || F.over) return;
  let rest = d;
  if (!o.pierce && e.block > 0) { const a = Math.min(e.block, rest); e.block -= a; rest -= a; if (a) floatOn(e.id, a + ' blocked', 'blk'); }
  if (rest > 0) { e.hp -= rest; floatOn(e.id, '-' + rest, 'dmg'); anim(e.id, 'shake'); }
  if (e.st.sleep > 0 && e.st.nat && rest > 0 && Math.random() < F.wake) { e.st.sleep = 0; floatOn(e.id, 'Woke up!', 'info'); }
  if (e.hp <= 0) kill(e);
  renderArena(); await wait(200);
}
function kill(e) {
  e.hp = 0; F.enemies = F.enemies.filter(x => x !== e);
  if (e.tag === 'eelsec' && F.enemies.some(x => x.tag === 'eelsec')) { F.regrow.push({ e, t: F.eel.regrow }); if (!F.eelTip) { F.eelTip = 1; setTimeout(() => toast(`It grows back in ${F.eel.regrow} turns! Tip: get every part low, then finish them all close together.`, 4500), 400); } }
  if (F.p.command && F.p.command.target === e.id) F.p.command.target = null;
}
async function atk(e, n, raw) {
  if (!e || e.hp <= 0) return;
  let d = n;
  if (!raw) { if (F.p.mult) d *= F.p.mult.x; if (F.p.str > 0) d *= 2; if (F.p.weak > 0) d *= .75; if (run.curse?.k === 'weak') d -= 2; d = Math.max(0, Math.round(d)); }
  anim('p', 'lungeR'); await dmgEnemy(e, d);
}
async function strike(e, n) {
  if (F.over) return;
  if (e.st.shrink > 0) { n = Math.floor(n / 2); e.st.shrink--; }
  if (e.st.weak > 0) n = Math.round(n * .75);
  if (run.curse?.k === 'hard') n += run.curse.n;
  anim(e.id, 'lunge');
  const hs = F.helpers.filter(h => h.hp > 0);
  if (hs.length && Math.random() < .25) { const h = pick(hs); h.hp = Math.max(0, h.hp - n); floatOn(h.id, '-' + n, 'dmg'); anim(h.id, 'shake'); if (h.hp <= 0) toast(h.name + ' got hurt and ran away!'); renderArena(); await wait(250); return; }
  await hurtPlayer(n, e);
}
async function hurtPlayer(n, e) {
  if (F.over) return;
  const P = F.p;
  if (e && P.mirror) { const back = Math.max(0, n - (P.mirror > 1 ? R(1, P.mirror - 1) : 0)); P.mirror = 0; floatOn('p', 'Mirrored!', 'blk'); await dmgEnemy(e, back, { pierce: true }); return; }
  let rest = n;
  for (const b of P.block) { const a = Math.min(b.n, rest); b.n -= a; rest -= a; if (!rest) break; }
  P.block = P.block.filter(b => b.n > 0);
  if (n - rest > 0) floatOn('p', (n - rest) + ' blocked', 'blk');
  if (rest > 0) { run.life -= rest; floatOn('p', '-' + rest, 'dmg'); anim('p', 'shake'); }
  renderArena();
  if (e && e.hp > 0) { if (P.thorns) await dmgEnemy(e, P.thorns, { pierce: true }); if (P.spiky && e.hp > 0) await dmgEnemy(e, P.spiky, { pierce: true }); }
  if (run.life <= 0) await playerDown();
  await wait(200);
}
async function playerDown() {
  if (F.p.second) { run.life = Math.max(1, Math.round(F.startLife / 6)) + (F.p.second - 1); F.p.second = 0; floatOn('p', 'Second Chance!', 'heal'); toast(`Second Chance! You came back with ${run.life} life!`); renderArena(); return; }
  F.over = true; renderArena(); await wait(800); showLose('You lost all your life!');
}
function selfHurt(n) { run.life -= n; floatOn('p', '-' + n, 'dmg'); if (run.life <= 0) run.life = 1; }
function steal(e, n) {
  if (!e || e.hp <= 0) return; const s = Math.min(n, e.hp);
  e.max = Math.max(1, e.max - n); e.hp -= s; run.hr += n; run.life = Math.min(run.hr, run.life + n);
  floatOn(e.id, '-' + s + ' stolen', 'poison'); floatOn('p', '+' + n + ' HR & life', 'heal');
  if (e.hp <= 0) kill(e); renderArena();
}
function cleanSting() {
  for (const pile of [F.hand, F.draw, F.disc]) { const i = pile.findIndex(c => c.k === 'sting'); if (i >= 0) { F.gone.push(pile.splice(i, 1)[0]); toast('Sting Card cleaned away!'); return; } }
}
async function copy(e) {
  const k = e.d.copy || 'dmg';
  if (k === 'weak') { e.st.weak = 3; toast(`You copied the weakness potion! ${e.name} is weaker for 3 turns.`); }
  else if (k === 'poison' || k === 'sting') { e.st.poison = { n: 5, t: 3 }; toast(`You copied the poison! ${e.name} is poisoned.`); }
  else if (k === 'block') { addBlock(r2(e.blk || [6, 10])); toast('You hid in a shell like the turtle!'); }
  else if (k === 'fly') { addBlock(15); toast('You flew up high! +15 block.'); }
  else if (k === 'web') { e.st.skip = 1; toast(`${e.name} is stuck in your web and will skip a turn!`); }
  else if (k === 'skip') { e.st.skip = 1; toast(`You wrapped up ${e.name}! It skips a turn.`); }
  else { await atk(e, Math.round((e.atk[0] + e.atk[1]) / 2) + 4); toast(`You copied ${e.name}'s attack!`); }
  renderArena();
}
async function echo() {
  const L = F.last; if (!L) return; const d = cdef(L.c);
  let t = null; if (d.tgt === 'enemy') { t = F.enemies.find(e => e.id === L.t && targetable(e)) || pick(targets()); if (!t) return; }
  toast('Echo! ' + d.name + ' again!'); await d.play(F, cval(L.c), t, L.c);
}
function chooseVanish(base) {
  return new Promise(res => {
    const avail = [...F.draw, ...F.disc]; const total = avail.length + F.hand.length;
    const max = Math.min(4, avail.length, total - 1);
    if (max < 1) { res(0); return; }
    const m = modal(`<h2>Vanishing Blow</h2><p>How many of your cards should vanish for this fight?</p><div class="choices">${Array.from({ length: max }, (_, i) => `<button data-n="${i + 1}">${i + 1} card${i ? 's' : ''}<small>${base + 10 * i} damage</small></button>`).join('')}</div>`);
    m.querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
      const n = +b.dataset.n, gone = [];
      for (let i = 0; i < n; i++) { const pile = F.draw.length ? F.draw : F.disc; gone.push(pile.splice(Math.floor(Math.random() * pile.length), 1)[0]); }
      F.gone.push(...gone); closeModal(); toast('Vanished: ' + gone.map(c => cdef(c).name).join(', ')); res(n);
    });
  });
}
function rollDice(faces) {
  return new Promise(res => {
    const m = modal(`<h2>Lucky Dice</h2><p id="dmsg">Flick the dice to roll it!</p><div class="die" id="die" role="button" tabindex="0" aria-label="Roll the dice">?</div><p class="faces">${faces.join(' · ')}</p>`, 'dicebox');
    const die = m.querySelector('#die'); let rolled = false, sx = 0, sy = 0;
    const roll = async (dx = 0) => {
      if (rolled) return; rolled = true; const v = pick(faces);
      die.classList.add('rolling'); die.style.setProperty('--dx', Math.max(-60, Math.min(60, dx)) + 'px');
      for (let i = 0; i < 12; i++) { die.textContent = pick(faces); await wait(70); }
      die.classList.remove('rolling'); die.textContent = v; m.querySelector('#dmsg').innerHTML = `You got number <b>${v}</b>!`;
      await wait(1000); closeModal(); res(v);
    };
    die.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; die.setPointerCapture(e.pointerId); });
    die.addEventListener('pointermove', e => { if (!rolled && e.buttons) die.style.transform = `translate(${(e.clientX - sx) * .5}px,${(e.clientY - sy) * .5}px) rotate(${(e.clientX - sx)}deg)`; });
    die.addEventListener('pointerup', e => { die.style.transform = ''; roll(e.clientX - sx); });
    die.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') roll(); });
  });
}
window.E = { r: r2, R, atk, block: addBlock, draw: n => { drawCards(n); renderFight(); }, heal, toast, targets, selfHurt, steal, cleanSting, copy, echo, chooseVanish, rollDice,
  addTime: s => { F.clock += s * 1000; toast(`+${s} seconds on the clock!`); drawClock(); } };

async function playCard(i, targetId) {
  if (!F || F.busy || F.over) return;
  const c = F.hand[i]; if (!c) return; const d = cdef(c), cost = ccost(c);
  if (cost > F.energy) { toast('Not enough energy!'); return renderFight(); }
  if (F.p.limit > 0 && F.p.played >= 2) { toast('Extra Heal: you can only play 2 cards this turn!'); return renderFight(); }
  let t = null;
  if (d.tgt === 'enemy') {
    t = F.enemies.find(e => e.id === targetId); if (!t) return renderFight();
    if (t.st.fly) { toast(`${t.name} is flying too high to reach!`); return renderFight(); }
    if (t.st.burrow) { toast(`${t.name} is hiding underground!`); return renderFight(); }
  }
  if (d.can) { const why = d.can(F); if (why) { toast(why); return renderFight(); } }
  F.busy = true; F.sel = null; F.energy -= cost; F.hand.splice(i, 1); F.p.played++;
  renderFight();
  await d.play(F, cval(c), t, c);
  if (c.k === 'treasure') F.thPlayed++;
  if (c.k !== 'echo') F.last = { c, t: t?.id };
  F.disc.push(c);
  if (F.over) return;
  if (checkWin()) return;
  F.busy = false; renderFight();
}
function checkWin() { if (F && !F.over && F.enemies.length === 0) { F.over = true; setTimeout(winFight, 500); return true; } return false; }

const SP = {
  weak: async (e, it) => { F.p.weak = it.n || 3; floatOn('p', 'Weak!', 'poison'); toast(`${e.name}: ${it.label}! Your attacks are weaker for ${F.p.weak} turns.`); },
  poison: async (e, it) => { if (it.dmg) await strike(e, it.dmg); if (F.over) return; F.p.poison = { n: Math.max(F.p.poison?.n || 0, it.p || 3), t: it.pt || 3 }; floatOn('p', 'Poisoned!', 'poison'); },
  hatch: async (e, it) => { const n = Math.min(it.n, 6 - F.enemies.length); for (let i = 0; i < n; i++) F.enemies.push(mkEnemy({ name: 'Baby Snake', spr: 'snakebaby', atk: [1, 3], el: 'land' }, { hp: R(10, 15), tag: 'snakebaby', size: 'small' })); e.cd = 4; toast(n ? `The eggs hatched! ${n} baby snakes!` : 'No room for more babies!'); },
  fly: async e => { e.st.fly = 1; e.flyLeft--; toast(`${e.name} flew up high! You can't reach it this turn.`); },
  dust: async e => { F.p.sleep = 2; e.dustUsed = 1; floatOn('p', 'zzz', 'sleep'); toast('Fairy dust! You fall asleep for 2 turns.'); },
  summon: async (e, it) => { const b = e.d.baby, n = Math.min(it.n, 6 - F.enemies.length); for (let i = 0; i < n; i++) F.enemies.push(mkEnemy({ name: 'Baby Crab', spr: 'crab', atk: b.atk, el: 'water' }, { hp: R(...b.hp), tag: 'crabbaby', size: 'small' })); toast(`${n} baby crabs scuttle in!`); },
  web: async (e, it) => { F.p.web = { max: it.max, t: 2 }; toast(`Sticky web! You only get ${it.max} energy for 2 turns.`); },
  sting: async (e, it) => { await strike(e, 3); if (F.over) return; F.p.poison = { n: 3, t: 3 }; for (let i = 0; i < it.n; i++) F.disc.push(mkCard('sting')); toast(`Stung! Poisoned, and ${it.n} Sting Card${it.n > 1 ? 's were' : ' was'} added to your deck.`); },
  ecut: async () => { run.hr = Math.max(10, run.hr - 2); run.life = Math.min(run.hr, run.life - 2); F.eel.ecut--; floatOn('p', '-2 HR & life', 'poison'); toast('Electric Cut! You lose 2 HR and 2 life.'); if (run.life <= 0) await playerDown(); },
  wrap: async () => { F.p.skip = 1; F.eel.wrap--; toast('The eel wraps around you! You will skip your next turn.'); },
  drain: async (e, it) => { await strike(e, it.n); e.hp = Math.min(e.max, e.hp + it.n); floatOn(e.id, '+' + it.n, 'heal'); },
  burrow: async (e, it) => { e.st.burrow = 1; e.block += it.n; toast(`${e.name} dug underground!`); },
  brood: async () => { if (F.enemies.length >= 6) return; F.enemies.push(mkEnemy({ name: 'Baby', spr: 'broodbaby', atk: [2, 5], el: 'neither' }, { hp: R(8, 15), tag: 'broodbaby', size: 'small' })); toast('A baby popped out! It grows every turn.'); },
};
async function doIntent(e) {
  const it = e.intent; if (!it) return;
  if (it.t === 'atk') { let n = it.n; if (e.d.scorp && F.stingBonus) { n += F.stingBonus; toast(`You ignored a Sting Card, so it hits ${F.stingBonus} harder!`); F.stingBonus = 0; } await strike(e, n); }
  else if (it.t === 'multi') { for (const n of it.hits) { await strike(e, n); if (F.over || e.hp <= 0) return; await wait(220); } }
  else if (it.t === 'blk') { e.block += it.n; floatOn(e.id, '+' + it.n + ' block', 'blk'); }
  else if (it.t === 'sp') await SP[it.k](e, it);
}
async function enemyPhase() {
  if (!F || F.over) return;
  F.busy = true; F.sel = null;
  const P = F.p;
  const stings = F.hand.filter(c => c.k === 'sting').length;
  if (stings && F.enemies.some(e => e.d.scorp)) F.stingBonus += stings * R(2, 3);
  F.disc.push(...F.hand); F.hand = [];
  if (P.mult && --P.mult.t <= 0) P.mult = null;
  if (P.str > 0) P.str--; if (P.weak > 0) P.weak--; if (P.limit > 0) P.limit--;
  renderFight(); await wait(350);
  for (const h of F.helpers.filter(h => h.hp > 0)) {
    if (F.over) return; const ts = targets(); if (!ts.length) break;
    const t = (P.command && ts.find(x => x.id === P.command.target)) || pick(ts);
    let d = r2(h.atk); if (P.command) d = Math.round(d * 1.5);
    anim(h.id, 'lungeR'); await dmgEnemy(t, d);
    if (checkWin()) return;
  }
  if (P.command && --P.command.t <= 0) P.command = null;
  for (const e of [...F.enemies]) {
    if (F.over) return; if (e.hp <= 0 || !F.enemies.includes(e)) continue;
    if (e.lead === false) continue;
    e.block = 0;
    if (e.st.poison) { e.hp -= e.st.poison.n; floatOn(e.id, '-' + e.st.poison.n + ' poison', 'poison'); if (--e.st.poison.t <= 0) e.st.poison = null; if (e.hp <= 0) { kill(e); renderArena(); if (checkWin()) return; continue; } }
    if (e.st.sleep > 0) { e.st.sleep--; floatOn(e.id, 'zzz', 'sleep'); renderArena(); await wait(350); continue; }
    if (e.st.skip > 0) { e.st.skip--; floatOn(e.id, 'Stuck!', 'info'); await wait(350); continue; }
    e.st.fly = 0; e.st.burrow = 0;
    await doIntent(e);
    if (e.st.weak > 0) e.st.weak--;
    renderArena(); await wait(260);
  }
  if (F.over) return;
  for (const e of F.enemies) if (e.tag === 'broodbaby') {
    e.max += 2; e.hp += 2;
    if (e.max >= 38) { e.name = 'Adult'; e.atk = [4, 9]; e.size = ''; } else if (e.max >= 20) { e.name = 'Child'; e.atk = [3, 8]; e.size = 'mid'; }
  }
  for (const g of F.regrow) g.t--;
  for (const g of F.regrow.filter(g => g.t <= 0)) {
    const e = g.e; e.hp = 30; e.max = 30; e.st = { sleep: 0, nat: false, poison: null, weak: 0, shrink: 0, fly: 0, burrow: 0, skip: 0 }; F.enemies.push(e); toast(`${e.name} grew back with 30 HR!`);
  }
  F.regrow = F.regrow.filter(g => g.t > 0);
  P.block.forEach(b => b.t--); P.block = P.block.filter(b => b.t > 0 && b.n > 0); P.spiky = 0;
  F.turn++;
  chooseIntents();
  startPlayerTurn();
}

// ---------- fight screen ----------
function intentHTML(e) {
  if (e.st.sleep > 0) return `<span class="it sleep">zzz ${e.st.sleep}</span>`;
  if (e.st.skip > 0) return `<span class="it">Stuck</span>`;
  const it = e.intent; if (!it) return '';
  const adj = n => { let x = n; if (e.st.shrink > 0) x = Math.floor(x / 2); if (e.st.weak > 0) x = Math.round(x * .75); if (run.curse?.k === 'hard') x += run.curse.n; if (e.d.scorp) x += F.stingBonus; return x; };
  if (it.t === 'atk') return `<span class="it atk">${ic('sword')}${adj(it.n)}</span>${it.label ? `<small>${it.label}</small>` : ''}`;
  if (it.t === 'multi') return `<span class="it atk">${ic('sword')}${it.hits.map(adj).join('+')}</span><small>${it.label || ''}</small>`;
  if (it.t === 'blk') return `<span class="it blk">${ic('shield')}${it.n}</span>${it.label ? `<small>${it.label}</small>` : ''}`;
  return `<span class="it sp">${ic('sparkle')}</span><small>${it.label}</small>`;
}
function chips(list) { return list.filter(Boolean).map(t => `<i>${t}</i>`).join(''); }
function renderArena() {
  const a = document.getElementById('arena'); if (!a || !F) return;
  const P = F.p, bt = blockTotal();
  const pst = chips([P.poison && `Poison ${P.poison.n}`, P.weak && `Weak ${P.weak}`, P.str && `Strong ×2 (${P.str})`, P.mult && `Power ×${P.mult.x} (${P.mult.t})`, P.web && `Web`, P.limit && `2 cards a turn (${P.limit})`, P.regen && `Healing`, P.mirror && 'Mirror', P.spiky && `Spiky ${P.spiky}`, P.thorns && `Thorns ${P.thorns}`, P.second && '2nd chance', P.command && `Command ${P.command.t}`, P.sleep && `Asleep ${P.sleep}`, P.skip && 'Wrapped', run.curse && `Curse (${run.curse.fights} fights)`]);
  const pl = `<div class="unit player" data-id="p"><div class="sp">${spr(CHARS[run.char].spr)}</div>
    <div class="bar life"><i style="width:${Math.max(0, run.life / run.hr * 100)}%"></i><span>${Math.max(0, run.life)}/${run.hr}</span>${bt ? `<em class="blk">${bt}</em>` : ''}</div><div class="sts">${pst}</div></div>`;
  const hs = F.helpers.filter(h => h.hp > 0).map(h => `<div class="unit helper" data-id="${h.id}"><div class="sp">${spr(h.spr)}</div><div class="nm">${esc(h.name)}${h.out ? ' (¾)' : ''}</div>
    <div class="bar"><i style="width:${h.hp / h.fmax * 100}%"></i><span>${h.hp}/${h.fmax}</span></div></div>`).join('');
  const sel = F.sel != null && F.hand[F.sel] && cdef(F.hand[F.sel]).tgt === 'enemy';
  const es = F.enemies.map(e => `<div class="unit enemy ${e.size} ${e.st.fly ? 'flying' : ''} ${e.st.burrow ? 'burrowed' : ''} ${e.st.sleep ? 'asleep' : ''} ${sel && targetable(e) ? 'tgt' : ''}" data-id="${e.id}" role="button" tabindex="0" aria-label="${esc(e.name)} ${e.hp} of ${e.max}">
    <div class="intent">${intentHTML(e)}</div><div class="sp">${spr(e.spr, e.arg)}</div><div class="nm">${esc(e.name)}</div>
    <div class="bar"><i style="width:${Math.max(0, e.hp / e.max * 100)}%"></i><span>${Math.max(0, e.hp)}/${e.max}</span>${e.block ? `<em class="blk">${e.block}</em>` : ''}</div>
    <div class="sts">${chips([e.st.poison && `Poison ${e.st.poison.n}`, e.st.weak && `Weak ${e.st.weak}`, e.st.shrink && 'Shrunk', e.st.fly && 'Flying', e.st.burrow && 'Underground'])}</div></div>`).join('');
  const regrow = F.regrow.length ? `<div class="regrow">${F.regrow.map(g => `${esc(g.e.name.split(' ').pop())} grows back in ${g.t}`).join(' · ')}</div>` : '';
  a.innerHTML = `<div class="pside">${pl}<div class="helpers">${hs}</div></div><div class="eside n${Math.min(F.enemies.length, 6)}">${es}${regrow}</div>`;
  a.querySelectorAll('.enemy').forEach(el => { el.onclick = () => { if (F.sel != null && !F.busy) { const i = F.sel; const c = F.hand[i]; if (c && cdef(c).tgt === 'enemy') playCard(i, el.dataset.id); } }; });
  const lt = document.getElementById('lifeTxt'); if (lt) lt.textContent = `${Math.max(0, run.life)}/${run.hr}`;
}
function renderFight() {
  if (!F || !document.getElementById('arena')) return;
  renderArena();
  const en = document.getElementById('energy'); en.innerHTML = `<b>${F.energy}</b><small>/${F.maxE}</small>`;
  document.getElementById('pile').innerHTML = `Draw ${F.draw.length} · Used ${F.disc.length}`;
  document.getElementById('endT').disabled = F.busy;
  const hand = document.getElementById('hand'); const n = F.hand.length;
  hand.style.setProperty('--n', n);
  hand.innerHTML = F.hand.map((c, i) => { const cost = ccost(c); const ok = cost <= F.energy && !(F.p.limit > 0 && F.p.played >= 2); return cardHTML(c, { i, tab: 1, cls: (ok ? 'ok' : 'no') + (F.sel === i ? ' sel' : '') }); }).join('');
  const cw = hand.firstElementChild?.offsetWidth || 100, hw = hand.clientWidth;
  hand.style.setProperty('--ov', (n > 1 ? Math.min(6, (hw - n * cw) / (n - 1)) : 0) + 'px');
  const hint = document.getElementById('hint');
  hint.textContent = F.busy ? '' : F.sel != null ? (cdef(F.hand[F.sel]).tgt === 'enemy' ? 'Now tap an enemy to use it on.' : 'Tap the card again to play it.') : '';
  document.querySelector('.fight').classList.toggle('busy', F.busy);
}
function drawClock() {
  const c = document.getElementById('clock'); if (!c || !F || F.clock == null) return;
  const s = Math.max(0, Math.ceil(F.clock / 1000)); c.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  c.classList.toggle('pulse', s <= 30);
}
function showFight() {
  app.innerHTML = `<div class="screen fight lv${F.level} ${F.water ? 'water' : ''}">${hudHTML()}
    ${F.clock != null ? '<div class="clock" id="clock"></div>' : ''}
    <div class="arena" id="arena"></div><div class="hint" id="hint"></div>
    <div class="bottom"><div class="energy" id="energy" aria-label="Energy"></div><div class="hand" id="hand"></div>
    <div class="side"><div class="pile" id="pile"></div><button id="endT">End turn</button></div></div></div>`;
  bindHud(); drawClock();
  document.getElementById('endT').onclick = () => { if (!F.busy && !F.over) enemyPhase(); };
  bindHand(document.getElementById('hand'));
  renderFight();
}
function bindHand(hand) {
  let drag = null;
  hand.addEventListener('pointerdown', ev => {
    const el = ev.target.closest('.card'); if (!el || !F || F.busy || F.over) return;
    ev.preventDefault();
    drag = { i: +el.dataset.i, el, x: ev.clientX, y: ev.clientY, moved: false, id: ev.pointerId };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', cancel);
  });
  const off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', cancel); };
  const cancel = () => { off(); if (drag) { drag = null; renderFight(); } };
  const move = ev => {
    if (!drag || ev.pointerId !== drag.id) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 10) { drag.moved = true; drag.el.classList.add('dragging'); const c = F.hand[drag.i]; if (cdef(c).tgt === 'enemy') document.querySelectorAll('.enemy').forEach(e => { const en = F.enemies.find(x => x.id === e.dataset.id); if (en && targetable(en)) e.classList.add('tgt'); }); }
    if (drag.moved) {
      drag.el.style.transform = `translate(${dx}px,${dy}px) scale(1.08)`;
      document.querySelectorAll('.enemy.hover').forEach(e => e.classList.remove('hover'));
      const u = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.enemy'); if (u) u.classList.add('hover');
      document.querySelector('.fight').classList.toggle('dropzone', cdef(F.hand[drag.i]).tgt !== 'enemy' && ev.clientY < hand.getBoundingClientRect().top - 30);
    }
  };
  const end = ev => {
    if (!drag || ev.pointerId !== drag.id) return; const d = drag; drag = null; off();
    document.querySelector('.fight')?.classList.remove('dropzone');
    if (!d.moved) { // tap
      const c = F.hand[d.i]; if (!c) return;
      if (F.sel === d.i && cdef(c).tgt !== 'enemy') return playCard(d.i);
      F.sel = F.sel === d.i ? null : d.i; return renderFight();
    }
    const c = F.hand[d.i]; const tgt = cdef(c).tgt;
    if (tgt === 'enemy') { const u = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.enemy'); if (u) return playCard(d.i, u.dataset.id); }
    else if (ev.clientY < hand.getBoundingClientRect().top - 30) return playCard(d.i);
    renderFight();
  };
  hand.addEventListener('keydown', ev => { const el = ev.target.closest('.card'); if (!el || (ev.key !== 'Enter' && ev.key !== ' ')) return; ev.preventDefault(); const i = +el.dataset.i, c = F.hand[i]; if (cdef(c).tgt === 'enemy') { const t = targets()[0]; if (t) playCard(i, t.id); } else playCard(i); });
}
function potionMenu(i) {
  const p = run.potions[i]; if (!p) return; const d = POTIONS[p.k];
  const inFight = F && !F.over && !F.busy;
  const usable = p.k === 'health' || inFight;
  const m = modal(`<div class="bigic">${ic(d.ic)}</div><h2>${d.name}</h2><p>${d.desc}${p.k === 'run' ? ` <b>${p.uses} uses left.</b>` : ''}</p>
    <div class="choices">${usable ? '<button id="use">Use it</button>' : '<p><small>Use this during a fight.</small></p>'}<button class="b3" id="mclose">Keep it</button></div>`);
  m.querySelector('#mclose').onclick = closeModal;
  const u = m.querySelector('#use'); if (u) u.onclick = async () => {
    closeModal();
    if (p.k === 'run') {
      if (F.kind === 'boss' || F.kind === 'junior') return toast("You can't run away from a boss!");
      p.uses--; if (p.uses <= 0) run.potions.splice(i, 1);
      run.life = Math.max(run.life, F.startLife); writeBackHelpers(); F.over = true; toast('You ran away safely!'); return showMap();
    }
    run.potions.splice(i, 1);
    if (p.k === 'health') { if (F) heal(30); else run.life = Math.min(run.hr, run.life + 30); toast('+30 life!'); }
    if (p.k === 'strength') { F.p.str = 3; toast('Strength potion! Attacks are 2× strong for 3 turns.'); }
    if (p.k === 'attack') { F.busy = true; for (const e of [...F.enemies]) await dmgEnemy(e, 8); if (checkWin()) return; F.busy = false; }
    refreshHud(); if (F && !F.over) renderFight(); save();
  };
}
function writeBackHelpers() {
  for (const h of F.helpers) { const ref = run.helpers.find(x => x.uid === h.uid); if (ref) ref.hp = Math.max(0, ref.hp - (h.start - h.hp)); }
  const lost = run.helpers.filter(h => h.hp <= 0); run.helpers = run.helpers.filter(h => h.hp > 0);
  return lost;
}
function catchHP(max) { const den = run.char === 'tamer' ? 8 : 6; const m = Math.max(den, Math.round(max / den) * den); return m * (den - 1) / den; }
function clockOut() {
  if (!F || F.over) return; F.over = true;
  const you = run.life / run.hr, sumH = F.enemies.reduce((s, e) => s + e.hp, 0), sumM = F.enemies.reduce((s, e) => s + e.max, 0) || 1, them = sumH / sumM;
  writeBackHelpers();
  if (you > them) {
    const back = Math.max(1, run.level - 2);
    app.innerHTML = `<div class="screen endscreen"><h1>Time's up!</h1><p>You had ${Math.round(you * 100)}% of your life left and the enemy had ${Math.round(them * 100)}%. You had more, so you're safe, but you go back to level ${back}.</p><button id="go">Go to level ${back}</button></div>`;
    document.getElementById('go').onclick = () => enterLevel(back);
  } else showLose(`Time ran out, and the enemy had more life left (${Math.round(them * 100)}% vs your ${Math.round(you * 100)}%).`);
}
async function winFight() {
  const k = F.kind, L = run.level;
  const gain = { monster: 2, beast: 3, junior: 5, boss: 7 }[k], off = { monster: -4, beast: -2, junior: 0, boss: 1 }[k];
  let gold = F.goldTotal * (F.th || 1) * (F.gr || 1); gold = Math.round(gold);
  run.gold += gold; run.hr += gain; const before = Math.max(0, run.life);
  run.life = Math.min(run.hr, Math.max(before, Math.round((run.hr + before) / 2) + off));
  const lost = writeBackHelpers();
  for (const h of run.helpers) h.hp = Math.min(h.max, h.hp + Math.round(h.max * .25));
  if (run.curse && --run.curse.fights <= 0) { run.curse = null; toast('The curse is gone!'); }
  let caught = null;
  if (F.catchable) { const e0 = F.initial[0]; const hp = catchHP(e0.max); caught = { uid: uid++, name: e0.name, spr: e0.spr, el: e0.el, max: hp, hp, atk: e0.atk }; run.helpers.push(caught); }
  let choices = 0;
  if (k === 'monster') { run.monWins++; if (run.monWins % 2 === 0) choices = 2; } else if (k === 'boss') choices = 3; else choices = 2;
  const opts = choices ? randCards(choices).map(c => mkCard(c)) : [];
  F = null; save();
  const after = () => { save(); if (k === 'boss') levelDone(); else showMap(); };
  app.innerHTML = `<div class="screen reward"><h1>You won!</h1><div class="gains">
    <div><span class="coin big"></span><b>+${gold}</b> gold</div><div><b>+${gain}</b> HR (now ${run.hr})</div><div>Life healed to <b>${run.life}</b></div></div>
    ${caught ? `<div class="caught">${spr(caught.spr)}<p><b>${esc(caught.name)}</b> joined your team with ${caught.hp} HR!</p></div>` : ''}
    ${lost.length ? `<p class="lost">${lost.map(h => esc(h.name)).join(', ')} ran away hurt.</p>` : ''}
    ${opts.length ? `<h2>Pick a new card</h2><div class="choices cards">${opts.map((c, i) => `<button class="cardpick" data-i="${i}">${cardHTML(c)}</button>`).join('')}</div><button class="b3" id="skip">Skip</button>` : '<button id="cont">Continue</button>'}</div>`;
  const c = document.getElementById('cont'); if (c) c.onclick = after;
  const s = document.getElementById('skip'); if (s) s.onclick = after;
  document.querySelectorAll('.cardpick').forEach(b => b.onclick = () => { run.deck.push(opts[+b.dataset.i]); after(); });
}
function levelDone() {
  const L = run.level;
  if (L >= 7) return showWin();
  app.innerHTML = `<div class="screen endscreen"><div class="bigspr">${spr(BOSS[L].boss.spr || 'eelhead', BOSS[L].boss.arg)}</div><h1>Level ${L} complete!</h1>
    <p>You beat the ${BOSS[L].boss.name}. Next up: level ${L + 1}, ${LEVEL_NAMES[L + 1]}.</p><button id="go">On to level ${L + 1}</button></div>`;
  document.getElementById('go').onclick = () => enterLevel(L + 1);
}
function showWin() {
  run.done = true; store.del('jcq-run');
  const sc = store.get('jcq-scores') || []; const t = Date.now(); sc.push({ ms: run.ms, ch: run.char, t }); store.set('jcq-scores', sc);
  const place = sc.sort((a, b) => a.ms - b.ms).findIndex(s => s.t === t) + 1;
  app.innerHTML = `<div class="screen endscreen win"><div class="tbosses">${['turtle', 'snake', 'eagle', 'crab', 'spider', 'scorpion', 'eelhead'].map(k => `<span>${spr(k)}</span>`).join('')}</div>
    <h1>You beat the whole game!</h1><p>The ${CHARS[run.char].name} beat all 7 levels in <b>${fmtT(run.ms)}</b>. That's <b>place ${place}</b> on the scoreboard!</p>
    <div class="tbtns"><button id="sb">See scoreboard</button><button class="b3" id="home">Play again</button></div></div>`;
  document.getElementById('sb').onclick = () => showScores(t);
  document.getElementById('home').onclick = showTitle;
}
function showLose(why) {
  F = null; store.del('jcq-run'); if (run) run.done = true;
  app.innerHTML = `<div class="screen endscreen lose"><h1>Game over</h1><p>${why} You start again from the beginning.</p><p><small>Jamie says: losing helps you play better next time!</small></p><button id="again">Start again</button></div>`;
  document.getElementById('again').onclick = showChars;
}

// ---------- store ----------
function showStore() {
  const L = run.level;
  if (!run.shop || run.shop.node !== run.pos) run.shop = { node: run.pos, cards: randCards(5).map(k => ({ c: mkCard(k), p: CARDS[k].price, sold: false })), pots: shuffle(Object.keys(POTIONS)).slice(0, 3).map(k => ({ k, p: R(50, 80), sold: false })), removes: 0 };
  const sh = run.shop, removeCost = 68 + 5 * (L - 1);
  if (run.char === 'thief' && run.thiefLvl !== L) {
    const m = modal(`<div class="friend">${spr('thief')}</div><h2>Shadow Thief's deal</h2><p>Pick one deal for this level:</p><div class="choices">
      <button id="dA"><b>Two things</b><small>about 20 gold cheaper</small></button><button id="dB"><b>One thing</b><small>for only 5 to 10 gold</small></button></div>`);
    m.querySelector('#dA').onclick = () => { run.thiefLvl = L; run.deal = { kind: 'two', left: 2 }; showStore(); };
    m.querySelector('#dB').onclick = () => { run.thiefLvl = L; run.deal = { kind: 'one', left: 1, p: R(5, 10) }; showStore(); };
    return;
  }
  const price = p => !run.deal || run.deal.left <= 0 ? p : run.deal.kind === 'two' ? Math.max(1, p - 20) : run.deal.p;
  const priceTxt = p => { const q = price(p); return q < p ? `<s>${p}</s> ${q}` : q; };
  closeModal();
  app.innerHTML = `<div class="screen storescreen">${hudHTML()}<div class="storein">
    <div class="shopkeep">${S(MAPI.store)}<div><h1>Store</h1><p>Spend your gold!${run.deal && run.deal.left > 0 ? ` <b>Thief deal: ${run.deal.kind === 'two' ? `${run.deal.left} thing${run.deal.left > 1 ? 's' : ''} about 20 gold cheaper` : `next thing costs only ${run.deal.p} gold`}.</b>` : ''}</p></div></div>
    <h2>Cards</h2><div class="shelf">${sh.cards.map((x, i) => `<button class="item ${x.sold ? 'sold' : ''}" data-c="${i}" ${x.sold ? 'disabled' : ''}>${cardHTML(x.c)}<span class="price"><span class="coin"></span>${x.sold ? 'Sold' : priceTxt(x.p)}</span></button>`).join('')}</div>
    <h2>Potions</h2><div class="shelf">${sh.pots.map((x, i) => `<button class="item pitem ${x.sold ? 'sold' : ''}" data-p="${i}" ${x.sold ? 'disabled' : ''}><span class="bigic">${ic(POTIONS[x.k].ic)}</span><b>${POTIONS[x.k].name}</b><small>${POTIONS[x.k].desc}</small><span class="price"><span class="coin"></span>${x.sold ? 'Sold' : priceTxt(x.p)}</span></button>`).join('')}</div>
    <div class="storebtns"><button class="b2" id="rem" ${sh.removes >= 2 ? 'disabled' : ''}>Remove a card · ${removeCost} gold (${2 - sh.removes} left)</button><button id="leave">Leave store</button></div></div></div>`;
  bindHud();
  const buy = (p, fn) => { const q = price(p); if (run.gold < q) return toast('Not enough gold!'); run.gold -= q; if (q < p && run.deal) run.deal.left--; fn(); save(); showStore(); };
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const x = sh.cards[+b.dataset.c]; buy(x.p, () => { x.sold = true; run.deck.push(x.c); toast(cdef(x.c).name + ' added to your deck!'); }); });
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const x = sh.pots[+b.dataset.p]; if (run.potions.length >= maxPotions()) return toast('Your potion bag is full!'); buy(x.p, () => { x.sold = true; addPotion(x.k); }); });
  document.getElementById('rem').onclick = () => {
    if (run.gold < removeCost) return toast('Not enough gold!');
    if (run.deck.length <= 5) return toast('Your deck is too small to remove more cards.');
    pickFromDeck('Pick a card to remove', run.deck, c => { run.gold -= removeCost; run.deck = run.deck.filter(x => x !== c); sh.removes++; toast(cdef(c).name + ' removed!'); save(); showStore(); });
  };
  document.getElementById('leave').onclick = showMap;
}
function pickFromDeck(title, list, cb, filter = () => true) {
  const m = modal(`<h2>${title}</h2><div class="cardgrid">${list.map((c, i) => filter(c) ? `<button class="cardpick" data-i="${i}">${cardHTML(c)}</button>` : '').join('')}</div><button class="b3" id="mclose">Cancel</button>`, 'wide');
  m.querySelector('#mclose').onclick = closeModal;
  m.querySelectorAll('.cardpick').forEach(b => b.onclick = () => { closeModal(); cb(list[+b.dataset.i]); });
}

// ---------- healing spot ----------
function showHeal() {
  const n = run.helpers.length, amt = n ? 20 + 3 * (n - 1) : 15;
  let chosen = null, upLeft = 2, split = { hr: 0, life: amt };
  const draw = () => {
    app.innerHTML = `<div class="screen healscreen">${hudHTML()}<div class="healin"><h1>Healing spot</h1><p>Pick one: upgrade your cards or heal.</p>
      <div class="healbtns"><button class="hb up ${chosen === 'heal' ? 'gray' : ''}" id="hUp" ${chosen ? 'disabled' : ''}><span class="upic"><b>+</b>${ic('sword')}</span>Upgrade<small>2 upgrades</small></button>
      <button class="hb heal ${chosen === 'up' ? 'gray' : ''}" id="hHeal" ${chosen ? 'disabled' : ''}><span class="healic">${S(MAPI.heal.replace('#111', '#4fe06a'))}</span>Heal<small>${amt} to share${n ? ' (bigger with helpers)' : ''}</small></button></div>
      <div id="panel"></div><button id="leave" class="${chosen ? '' : 'b3'}">${chosen ? 'Back to the map' : 'Leave without choosing'}</button></div></div>`;
    bindHud();
    document.getElementById('hUp').onclick = () => { chosen = 'up'; draw(); };
    document.getElementById('hHeal').onclick = () => { chosen = 'heal'; draw(); };
    document.getElementById('leave').onclick = showMap;
    const panel = document.getElementById('panel');
    if (chosen === 'up') {
      if (upLeft <= 0) { panel.innerHTML = '<p class="done">All upgrades used!</p>'; return; }
      panel.innerHTML = `<h2>${upLeft} upgrade${upLeft > 1 ? 's' : ''} left. Tap a card (the same card twice is fine).</h2><div class="cardgrid">${run.deck.map((c, i) => c.u < 5 && !cdef(c).curse ? `<button class="cardpick" data-i="${i}">${cardHTML(c)}</button>` : '').join('')}</div>`;
      panel.querySelectorAll('.cardpick').forEach(b => b.onclick = () => {
        const c = run.deck[+b.dataset.i]; const old = { ...c }; c.u++; upLeft--; save();
        modal(`<h2>Upgraded!</h2><div class="updemo">${cardHTML(old)}<span class="arrow">→</span>${cardHTML(c)}</div><button id="mclose">Nice!</button>`).querySelector('#mclose').onclick = () => { closeModal(); draw(); };
      });
    }
    if (chosen === 'heal') {
      if (split.done) { panel.innerHTML = '<p class="done">Healed!</p>'; return; }
      panel.innerHTML = `<h2>Split your ${amt} healing</h2><div class="split">
        <label>HR <input type="number" id="sHR" min="0" max="${amt}" value="${split.hr}" inputmode="numeric"></label>
        <label>Life <input type="number" id="sLife" min="0" max="${amt}" value="${split.life}" inputmode="numeric"></label></div>
        <p>Now drag the healing swirl onto who you want to heal (or tap them).</p>
        <div class="healdrag"><div class="orb" id="orb">${S(MAPI.heal.replace('#111', '#4fe06a'))}<small id="orbTxt"></small></div>
        <div class="healtargets"><button class="htg" data-t="p">${spr(CHARS[run.char].spr)}<b>You</b><small>${run.life}/${run.hr}</small></button>
        ${run.helpers.map(h => `<button class="htg" data-t="${h.uid}">${spr(h.spr)}<b>${esc(h.name)}</b><small>${h.hp}/${h.max}</small></button>`).join('')}</div></div>`;
      const sHR = panel.querySelector('#sHR'), sL = panel.querySelector('#sLife'), ot = panel.querySelector('#orbTxt');
      const sync = (src) => { let a = Math.max(0, Math.min(amt, parseInt(src.value) || 0)); src.value = a; if (src === sHR) { split.hr = a; split.life = amt - a; sL.value = split.life; } else { split.life = a; split.hr = amt - a; sHR.value = split.hr; } ot.textContent = `+${split.hr} HR · +${split.life} life`; };
      sHR.oninput = () => sync(sHR); sL.oninput = () => sync(sL); sync(sHR);
      const apply = t => {
        if (t === 'p') { run.hr += split.hr; run.life = Math.min(run.hr, run.life + split.life); }
        else { const h = run.helpers.find(x => String(x.uid) === t); h.max += split.hr; h.hp = Math.min(h.max, h.hp + split.life); }
        split.done = true; save(); toast('Healed!'); draw();
      };
      panel.querySelectorAll('.htg').forEach(b => b.onclick = () => apply(b.dataset.t));
      const orb = panel.querySelector('#orb'); let sx, sy;
      const mv = e => { orb.style.transform = `translate(${e.clientX - sx}px,${e.clientY - sy}px)`; };
      const up = e => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); orb.style.transform = ''; orb.classList.remove('dragging'); const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('.htg'); if (t) apply(t.dataset.t); };
      orb.addEventListener('pointerdown', e => { e.preventDefault(); sx = e.clientX; sy = e.clientY; orb.classList.add('dragging'); window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); });
    }
  };
  draw();
}

// ---------- treasure chest ----------
function showChest() {
  const g = R(55, 70), pk = pick(Object.keys(POTIONS)), ck = mkCard(randCard());
  const curse = pick([{ k: 'weak', txt: 'your cards do 2 less damage' }, { k: 'hard', n: R(2, 3) }]); if (curse.k === 'hard') curse.txt = `enemies hit ${curse.n} harder`;
  const all = [{ id: 'gold', html: `<span class="coin big"></span><b>${g} gold</b>` }, { id: 'pot', html: `${ic(POTIONS[pk].ic)}<b>${POTIONS[pk].name}</b>` },
    { id: 'card', html: `${cardHTML(ck)}<b>New card</b>` }, { id: 'swap', html: `${ic('wild')}<b>Change a card</b><small>Spin a card you don't want into a new one</small>` }];
  let opts = shuffle(all).slice(0, 2);
  if (Math.random() < .45) opts.push({ id: 'curse', html: `<span class="coin big"></span><b>300 gold</b><small>But it's cursed: ${curse.txt} for 4 fights</small>` }); else opts.push(shuffle(all.filter(o => !opts.includes(o)))[0]);
  app.innerHTML = `<div class="screen chestscreen">${hudHTML()}<div class="chestin"><div class="chestbig">${ic('chest')}</div><h1>Treasure!</h1><p>Pick one thing from the chest.</p>
    <div class="choices">${opts.map(o => `<button class="topt" data-o="${o.id}">${o.html}</button>`).join('')}</div></div></div>`;
  bindHud();
  document.querySelectorAll('.topt').forEach(b => b.onclick = () => {
    const o = b.dataset.o;
    if (o === 'gold') { run.gold += g; toast(`+${g} gold!`); }
    if (o === 'pot') { if (!addPotion(pk)) return toast('Your potion bag is full! Pick something else.'); toast(POTIONS[pk].name + '!'); }
    if (o === 'card') { run.deck.push(ck); toast(cdef(ck).name + ' added to your deck!'); }
    if (o === 'curse') { run.gold += 300; run.curse = { ...curse, fights: 4 }; toast(`+300 gold, but cursed for 4 fights!`); }
    if (o === 'swap') return swapCard();
    save(); showMap();
  });
}
function swapCard() {
  pickFromDeck('Which card do you want to change?', run.deck, c => {
    let spins = 2, cur = c;
    const m = modal(`<h2>Change a card</h2><p id="sm">Press the arrow to spin it. You get 2 spins.</p><div class="spin"><div class="flip" id="flip">${cardHTML(cur)}</div></div>
      <div class="choices"><button id="arrow" aria-label="Spin">⟳ Spin (<span id="sl">2</span>)</button><button id="check" class="b2" aria-label="Keep this card">✓ Keep</button></div>`);
    const flip = m.querySelector('#flip');
    m.querySelector('#arrow').onclick = async () => {
      if (spins <= 0) return; spins--; m.querySelector('#sl').textContent = spins;
      flip.classList.add('turn'); await wait(150); cur = mkCard(randCard()); flip.innerHTML = cardHTML(cur); await wait(150); flip.classList.remove('turn');
      if (!spins) m.querySelector('#arrow').disabled = true;
    };
    m.querySelector('#check').onclick = () => {
      if (cur !== c) run.deck[run.deck.indexOf(c)] = cur;
      closeModal(); save(); toast(cur !== c ? `You got ${cdef(cur).name}!` : `You kept ${cdef(c).name}.`); showMap();
    };
  }, c => !cdef(c).curse);
  document.getElementById('mclose').onclick = () => { closeModal(); showChest(); };
}

// ---------- mystery ----------
function showMystery() {
  const opts = [['monster', 30], ['beast', 15], ['chest', 20], ['store', 18], ['catchM', 7]];
  if (run.mysteryHeals < 2) opts.push(['heal', 8]);
  const t = wpick(opts, Math.random);
  const n = nodeById(run.pos);
  app.innerHTML = `<div class="screen mystery">${hudHTML()}<div class="mysin"><div class="mcard" id="mc"><div class="front">${S(MAPI.mystery)}</div><div class="back">${S(MAPI[t === 'catchM' ? 'catchM' : t])}<b>${NODE_LABEL[t]}!</b></div></div></div></div>`;
  bindHud();
  setTimeout(() => document.getElementById('mc')?.classList.add('flipped'), 500);
  setTimeout(() => {
    if (t === 'heal') { run.mysteryHeals++; return showHeal(); }
    goNode({ ...n, type: t, done: true, id: run.pos });
  }, 2000);
}

window.JCQ = { get run() { return run; }, get F() { return F; }, startFight, enterLevel, newRun, showStore, showHeal, showChest, showMystery, mkCard, showMap };
showTitle();
}
