// Everything Jamie designed: cards, potions, characters, monsters, bosses and level strength table.
const sc = (b, u, r = .25) => Math.round(b * (1 + r * u));
const fmt = d => Array.isArray(d) ? (d[0] === d[1] ? d[0] : d[0] + '–' + d[1]) : d;
const byKind = (m, b, j, bo) => f => ({ monster: m, beast: b, junior: j(f), boss: bo(f) })[f.kind];

const CARDS = {
  hit: { name: 'Hit', cost: 1, tgt: 'enemy', kind: 'atk', ic: 'sword', price: 6, starter: 1,
    val: (u, ch) => { let d = [[6, 7], [9, 9], [11, 11], [14, 14], [17, 17], [20, 20]][u]; if (ch === 'mage') d = [d[0] + 1, d[1] + 1]; return { d }; },
    desc: v => `Hit for <b>${fmt(v.d)}</b> damage.`, play: (f, v, t) => E.atk(t, E.r(v.d)) },
  defend: { name: 'Defend', cost: 1, tgt: 'self', kind: 'def', ic: 'shield', price: 5, starter: 1,
    val: (u, ch) => { let b = [[5, 6], [8, 9], [11, 12], [14, 15], [17, 18], [20, 21]][u]; if (ch === 'knight') b = [b[0] + 1, b[1] + 1]; return { b }; },
    desc: v => `Block <b>${fmt(v.b)}</b>.`, play: (f, v) => E.block(E.r(v.b)) },
  pokeBlock: { name: 'Poke and Block', cost: 0, tgt: 'enemy', kind: 'atk', ic: 'shield', price: 10, starter: 1, r: 1,
    val: u => ({ d: 1 + u, b: 2 + u }), desc: v => `Hit for <b>${v.d}</b> and block <b>${v.b}</b>.`,
    play: async (f, v, t) => { await E.atk(t, v.d); E.block(v.b); } },
  blockPoke: { name: 'Block and Poke', cost: 0, tgt: 'enemy', kind: 'atk', ic: 'sword', price: 10, r: 1,
    val: u => ({ d: 2 + u, b: 1 + u }), desc: v => `Hit for <b>${v.d}</b> and block <b>${v.b}</b>.`,
    play: async (f, v, t) => { await E.atk(t, v.d); E.block(v.b); } },
  megaDef: { name: 'Mega Super Defense', cost: 4, tgt: 'self', kind: 'def', ic: 'bigshield', price: 100, r: 2,
    val: u => ({ b: sc(25, u) }), desc: v => `Block <b>${v.b}</b>.`, play: (f, v) => E.block(v.b) },
  bomb: { name: 'Attack Bomb', cost: 3, tgt: 'enemy', kind: 'atk', ic: 'bomb', price: 72, r: 2,
    val: u => ({ d: sc(24, u) }), desc: v => `Hit for <b>${v.d}</b> damage.`, play: (f, v, t) => E.atk(t, v.d) },
  wild: { name: 'Wild Card', cost: 0, tgt: 'self', kind: 'skill', ic: 'wild', price: 15, r: 1,
    val: u => ({ n: 2 + Math.floor(u / 2) }), desc: v => `Get <b>${v.n}</b> more cards to pick from.`, play: (f, v) => E.draw(v.n) },
  superHit: { name: 'Super Hit', cost: 2, tgt: 'all', kind: 'atk', ic: 'burst', price: 28, r: 1,
    val: u => ({ a: sc(8, u), s: sc(14, u) }), desc: v => `Hit <b>every</b> enemy for <b>${v.a}</b>. Only one enemy? <b>${v.s}</b> instead.`,
    play: async (f, v) => { const es = E.targets(); const n = es.length === 1 ? v.s : v.a; for (const e of es) await E.atk(e, n); } },
  extraHeal: { name: 'Extra Heal', cost: 1, tgt: 'self', kind: 'skill', ic: 'heart', price: 20, r: 1,
    val: u => ({ h: 2 + u }), desc: v => `For 3 turns you can only play 2 cards a turn, but you heal <b>${v.h}</b> each turn.`,
    play: (f, v) => { f.p.limit = 3; E.heal(v.h); f.p.regen = { n: v.h, t: 2 }; } },
  command: { name: 'Creature Command', cost: 2, tgt: 'enemy', kind: 'skill', ic: 'paw', price: 40, r: 2,
    val: (u, ch) => ({ t: ch === 'tamer' ? 5 + 2 * u : 4 + 2 * u }), desc: v => `For <b>${v.t}</b> turns your helper creatures attack this enemy and hit harder.`,
    can: f => f.helpers.some(h => h.hp > 0) ? '' : 'You need a helper creature first! Catch one on the map.',
    play: (f, v, t) => { f.p.command = { t: v.t, target: t.id }; E.toast('Your creatures will attack ' + t.name + '!'); } },
  braveBlast: { name: 'Brave Blast', cost: 4, tgt: 'enemy', kind: 'atk', ic: 'flame', price: 160, r: 3,
    val: u => ({ d: sc(40, u) }), desc: v => `You lose <b>3</b> life. Hit for <b>${v.d}</b>.`, play: async (f, v, t) => { E.selfHurt(3); await E.atk(t, v.d); } },
  braveBash: { name: 'Brave Bash', cost: 3, tgt: 'enemy', kind: 'atk', ic: 'flame', price: 90, r: 2,
    val: u => ({ d: sc(30, u) }), desc: v => `You lose <b>3</b> life. Hit for <b>${v.d}</b>.`, play: async (f, v, t) => { E.selfHurt(3); await E.atk(t, v.d); } },
  braveBonk: { name: 'Brave Bonk', cost: 2, tgt: 'enemy', kind: 'atk', ic: 'flame', price: 40, r: 2,
    val: u => ({ d: sc(20, u) }), desc: v => `You lose <b>3</b> life. Hit for <b>${v.d}</b>.`, play: async (f, v, t) => { E.selfHurt(3); await E.atk(t, v.d); } },
  fairy: { name: 'Fairy Dust', cost: 4, tgt: 'enemy', kind: 'skill', ic: 'sparkle', price: 60, r: 3,
    val: u => ({ t: 3 + Math.floor(u / 2) }), desc: v => `An enemy falls asleep for <b>${v.t}</b> turns. Bosses sleep 2 or 3.`,
    play: (f, v, t) => { const n = t.boss ? E.R(2, 3) : v.t; t.st.sleep = n; t.st.nat = false; E.toast(t.name + ' fell asleep for ' + n + ' turns!'); } },
  powerUp: { name: 'Power Up', cost: 2, tgt: 'self', kind: 'skill', ic: 'bolt', price: 40, r: 2,
    val: u => ({ t: 2 + Math.floor(u / 2) }), desc: v => `For <b>${v.t}</b> turns your cards are <b>1½×</b> as strong.`,
    play: (f, v) => { if (!f.p.mult || f.p.mult.x <= 1.5) f.p.mult = { x: 1.5, t: v.t }; } },
  megaPower: { name: 'Mega Power Up', cost: 3, tgt: 'self', kind: 'skill', ic: 'bolt2', price: 70, r: 3,
    val: u => ({ t: 3 + Math.floor(u / 2) }), desc: v => `For <b>${v.t}</b> turns your cards are <b>2×</b> as strong.`,
    play: (f, v) => { f.p.mult = { x: 2, t: v.t }; } },
  stink: { name: 'Stink Cleaner', cost: 1, tgt: 'self', kind: 'skill', ic: 'broom', price: 15, r: 1,
    val: u => ({ n: u }), desc: v => `Throw away a Sting Card for this fight.${v.n ? ` Draw <b>${v.n}</b>.` : ''}`,
    can: f => [...f.hand, ...f.draw, ...f.disc].some(c => c.k === 'sting') ? '' : 'There are no Sting Cards to clean!',
    play: (f, v) => { E.cleanSting(); if (v.n) E.draw(v.n); } },
  vanish: { name: 'Vanishing Blow', cost: 3, tgt: 'enemy', kind: 'atk', ic: 'ghost', price: 75, r: 3,
    val: u => ({ d: sc(25, u) }), desc: v => `Make 1 or more of your cards vanish for this fight. <b>${v.d}</b> damage, +10 for each extra card.`,
    play: async (f, v, t) => { const n = await E.chooseVanish(v.d); await E.atk(t, v.d + 10 * Math.max(0, n - 1)); } },
  spiky: { name: 'Spiky Shield', cost: 3, tgt: 'self', kind: 'def', ic: 'spikes', price: 54, r: 2,
    val: u => ({ b: sc(10, u), s: sc(8, u) }), desc: v => `Block <b>${v.b}</b>. Enemies that hit you this turn take <b>${v.s}</b>.`,
    play: (f, v) => { E.block(v.b); f.p.spiky = v.s; } },
  treasure: { name: 'Treasure Hunter', cost: f => f.thPlayed ? 3 : 2, costTxt: '2', tgt: 'self', kind: 'skill', ic: 'chest', price: 40, r: 2,
    val: u => ({ x: 1.5 + .1 * u }), desc: v => `Win this fight to get <b>${v.x}×</b> the gold. Costs 2 the first time, then 3.`,
    play: (f, v) => { f.th = Math.max(f.th || 1, v.x); E.toast('Treasure Hunter! More gold if you win.'); } },
  vampire: { name: 'Vampire Bite', cost: 2, tgt: 'enemy', kind: 'atk', ic: 'fang', price: 24, r: 1,
    val: u => ({ d: sc(6, u) }), desc: v => `Hit for <b>${v.d}</b> and heal <b>${v.d}</b>.`, play: async (f, v, t) => { await E.atk(t, v.d); E.heal(v.d); } },
  dice: { name: 'Lucky Dice', cost: 1, tgt: 'enemy', kind: 'atk', ic: 'dice', price: 11, r: 1,
    val: u => ({ f: [7, 8, 10, 12, 13, 14].map(x => x + 2 * u) }), desc: v => `Roll the dice: <b>${v.f.join(', ')}</b> damage.`,
    play: async (f, v, t) => E.atk(t, await E.rollDice(v.f)) },
  sdice: { name: 'Super Lucky Dice', cost: 2, tgt: 'enemy', kind: 'atk', ic: 'dice', price: 28, r: 2,
    val: u => ({ f: [10, 11, 13, 14, 15, 17].map(x => x + 2 * u) }), desc: v => `Roll the dice: <b>${v.f.join(', ')}</b> damage.`,
    play: async (f, v, t) => E.atk(t, await E.rollDice(v.f)) },
  mdice: { name: 'Mega Lucky Dice', cost: 3, tgt: 'enemy', kind: 'atk', ic: 'dice', price: 57, r: 3,
    val: u => ({ f: [15, 17, 18, 19, 21, 24].map(x => x + 2 * u) }), desc: v => `Roll the dice: <b>${v.f.join(', ')}</b> damage.`,
    play: async (f, v, t) => E.atk(t, await E.rollDice(v.f)) },
  thorns: { name: 'Thorns', cost: byKind(2, 3, f => f.level >= 4 ? 4 : 3, () => 4), costTxt: '2-4', tgt: 'self', kind: 'def', ic: 'thorns', price: 50, r: 2,
    val: u => ({ n: 2 + u }), desc: v => `For this whole fight, enemies take <b>${v.n}</b> every time they attack you. Costs 2 vs monsters, 3 vs beasts, 4 vs bosses.`,
    play: (f, v) => { f.p.thorns = Math.max(f.p.thorns, v.n); } },
  shrink: { name: 'Shrink', cost: byKind(1, 2, () => 3, () => 3), costTxt: '1-3', tgt: 'enemy', kind: 'skill', ic: 'shrink', price: 30, r: 1,
    val: u => ({ n: 1 + Math.floor(u / 2) }), desc: v => `The enemy's next ${v.n > 1 ? `<b>${v.n}</b> attacks do` : 'attack does'} half damage. Costs 1 vs monsters, 2 vs beasts, 3 vs bosses.`,
    play: (f, v, t) => { t.st.shrink += v.n; } },
  second: { name: 'Second Chance', cost: 4, tgt: 'self', kind: 'skill', ic: 'clover', price: 80, r: 3,
    val: u => ({ b: 3 * u }), desc: v => `If you would lose this fight, come back with <b>⅙</b> of the life you started with${v.b ? ` +${v.b}` : ''}.`,
    play: (f, v) => { f.p.second = 1 + v.b; } },
  soul: { name: 'Soul Snatch', cost: 1, tgt: 'enemy', kind: 'skill', ic: 'soul', price: 4, r: 1,
    val: u => ({ n: 2 + u }), desc: v => `Steal <b>${v.n}</b> HR and <b>${v.n}</b> life from an enemy.`, play: (f, v, t) => E.steal(t, v.n) },
  ssoul: { name: 'Super Soul Snatch', cost: 2, tgt: 'enemy', kind: 'skill', ic: 'soul', price: 20, r: 2,
    val: u => ({ n: sc(5, u) }), desc: v => `Steal <b>${v.n}</b> HR and <b>${v.n}</b> life from an enemy.`, play: (f, v, t) => E.steal(t, v.n) },
  msoul: { name: 'Mega Soul Snatch', cost: 3, tgt: 'enemy', kind: 'skill', ic: 'soul', price: 60, r: 3,
    val: u => ({ n: sc(10, u) }), desc: v => `Steal <b>${v.n}</b> HR and <b>${v.n}</b> life from an enemy.`, play: (f, v, t) => E.steal(t, v.n) },
  goldRush: { name: 'Gold Rush', cost: byKind(1, 2, () => 3, f => f.level >= 4 ? 4 : 3), costTxt: '1-4', tgt: 'self', kind: 'skill', ic: 'coins', price: 40, r: 2,
    val: u => ({}), desc: () => `Win this fight to get <b>double</b> gold. Costs 1 vs monsters, 2 vs beasts, 3-4 vs bosses.`,
    play: f => { f.gr = 2; E.toast('Gold Rush! Double gold if you win.'); } },
  copycat: { name: 'Copycat', cost: 3, tgt: 'enemy', kind: 'skill', ic: 'cat', price: 45, r: 3,
    val: u => ({}), desc: () => `Copy this enemy's special move and use it back on them.`, play: (f, v, t) => E.copy(t) },
  echo: { name: 'Echo', cost: 1, tgt: 'self', kind: 'skill', ic: 'echo', price: 30, r: 2,
    val: u => ({}), desc: () => `Play the last card you used again, for free.`,
    can: f => f.last ? '' : 'Play another card first, then Echo can copy it!', play: () => E.echo() },
  en1: { name: 'Energy Boost', cost: 1, tgt: 'self', kind: 'skill', ic: 'battery', price: 20, r: 1,
    val: u => ({ n: 2 + u }), desc: v => `Get <b>${v.n}</b> energy.`, play: (f, v) => { f.energy += v.n; } },
  en2: { name: 'Super Energy Boost', cost: 2, tgt: 'self', kind: 'skill', ic: 'battery', price: 35, r: 2,
    val: u => ({ n: 3 + u }), desc: v => `Get <b>${v.n}</b> energy.`, play: (f, v) => { f.energy += v.n; } },
  en3: { name: 'Mega Super Boost', cost: 3, tgt: 'self', kind: 'skill', ic: 'battery', price: 50, r: 3,
    val: u => ({ n: 4 + u }), desc: v => `Get <b>${v.n}</b> energy.`, play: (f, v) => { f.energy += v.n; } },
  bubble: { name: 'Bubble Shield', cost: 1, tgt: 'self', kind: 'def', ic: 'bubble', price: 20, r: 1,
    val: u => ({ s: [45 + 15 * u, 75 + 15 * u] }), desc: v => `Underwater only: add <b>${v.s[0]}–${v.s[1]}</b> seconds to the clock.`,
    can: f => f.clock != null ? '' : 'Bubble Shield only works in underwater battles!', play: (f, v) => E.addTime(E.r(v.s)) },
  sbubble: { name: 'Super Bubble Shield', cost: 2, tgt: 'self', kind: 'def', ic: 'bubble', price: 40, r: 2,
    val: u => ({ s: [75 + 15 * u, 120 + 15 * u] }), desc: v => `Underwater only: add <b>${v.s[0]}–${v.s[1]}</b> seconds to the clock.`,
    can: f => f.clock != null ? '' : 'Super Bubble Shield only works in underwater battles!', play: (f, v) => E.addTime(E.r(v.s)) },
  mirror: { name: 'Mirror Shield', cost: 2, tgt: 'self', kind: 'def', ic: 'mirror', price: 40, r: 2,
    val: u => ({ m: Math.max(0, 2 - u) }), desc: v => `Block the next attack and bounce it back${v.m ? `, ${v.m > 1 ? '1 or 2' : '1'} weaker` : ' at full power'}.`,
    play: (f, v) => { f.p.mirror = v.m + 1; } },
  littleHeal: { name: 'Little Heal', cost: 3, tgt: 'self', kind: 'skill', ic: 'heart', price: 15, r: 1,
    val: u => ({ h: 5 + 3 * u }), desc: v => `Heal <b>${v.h}</b> life.`, play: (f, v) => E.heal(v.h) },
  sting: { name: 'Sting Card', cost: 1, tgt: 'self', kind: 'curse', ic: 'sting', price: 0, curse: 1,
    val: () => ({}), desc: () => `Does nothing at all. Leave it in your hand and the scorpion hits <b>2–3</b> harder.`,
    play: () => E.toast('The Sting Card did nothing!') },
};

const POTIONS = {
  health: { name: 'Health Potion', ic: 'potionRed', desc: '+30 life.' },
  strength: { name: 'Strength Potion', ic: 'potionOrange', desc: 'Your attacks are 2× strong for 3 turns.' },
  attack: { name: 'Attack Potion', ic: 'potionGreen', desc: 'Does 8 damage to all enemies.' },
  run: { name: 'Run Potion', ic: 'potionBlue', desc: 'Exit a fight (not bosses) and heal back to the life you had when it started. 5 uses.' },
};

const CHARS = {
  wanderer: { name: 'Hooded Wanderer', spr: 'wanderer', hr: 60, look: 'A cloak hides their face.', power: 'Can carry 6 potions instead of 5.' },
  mage: { name: 'Storm Mage', spr: 'mage', hr: 60, look: 'Zigzag lightning on their hands.', power: 'Hit cards do 1 extra damage. Defend cards stay the same.' },
  tamer: { name: 'Beast Tamer', spr: 'tamer', hr: 60, look: 'A frog in a furry cloak with a walking stick.', power: 'Caught creatures keep ⅞ of their HR. Creature Command lasts 5 turns, +2 per upgrade.' },
  knight: { name: 'Iron Knight', spr: 'knight', hr: 65, look: 'A hooded rider on a black horse.', power: 'Tough Armour: starts with 65 HR. Defend cards block 6–7.' },
  thief: { name: 'Shadow Thief', spr: 'thief', hr: 60, look: 'Wears a mask.', power: 'Each level, pick a store deal: two things about 20 gold cheaper, or one thing for just 5–10 gold.' },
};

// Jamie's strength table: m = monster total HR, b = beast total HR, j = junior boss, bo = boss
const LV = {
  1: { m: [30, 50], b: [40, 60], j: 111, bo: 145 },
  2: { m: [45, 60], b: [60, 75], j: 160, bo: 202 },
  3: { m: [50, 60], b: [70, 85], j: 192, bo: 249 },
  4: { m: [70, 90], b: [80, 120], j: 227, bo: 288 },
  5: { m: [75, 100], b: [90, 135], j: 245, bo: 320 },
  6: { m: [80, 105], b: [105, 150], j: 274, bo: 391 },
  7: { m: [85, 115], b: [130, 180], j: 350, bo: 525 },
};

// el: land / water / neither (for underwater battles and helper creatures)
const MON = {
  slime: { name: 'Slime', spr: 'slime', el: 'neither', atk: [3, 6], lv: [1, 3] },
  lizard: { name: 'Lizard', spr: 'lizard', el: 'land', atk: [4, 7], lv: [1, 4] },
  bat: { name: 'Bat', spr: 'bat', el: 'land', atk: [3, 6], lv: [1, 4], sp: 'multi' },
  butterfly: { name: 'Glow Butterfly', spr: 'butterfly', el: 'land', atk: [3, 6], lv: [2, 5], sp: 'dust' },
  eyeworm: { name: 'Eyeless Worm', spr: 'eyeworm', el: 'neither', atk: [4, 8], lv: [2, 6] },
  statue: { name: 'Evil Statue', spr: 'statue', el: 'land', atk: [5, 8], lv: [3, 7], sp: 'shell' },
  vampire: { name: 'Vampire', spr: 'vampire', el: 'land', atk: [5, 8], lv: [3, 7], sp: 'drain' },
  digworm: { name: 'Digging Worm', spr: 'digworm', el: 'neither', atk: [5, 8], lv: [4, 7], sp: 'burrow' },
  serpent: { name: 'Serpent', spr: 'serpent', el: 'neither', atk: [5, 8], lv: [4, 7], sp: 'poison' },
  brood: { name: 'Brood Mother', spr: 'brood', el: 'neither', atk: [4, 7], lv: [6, 7], sp: 'brood', beastOnly: 1 },
  fish: { name: 'Fish', spr: 'fish', el: 'water', atk: [5, 8], lv: [5, 7] },
  piranha: { name: 'Piranha', spr: 'piranha', el: 'water', atk: [6, 9], lv: [5, 7], sp: 'multi' },
  shark: { name: 'Shark', spr: 'shark', el: 'water', atk: [7, 10], lv: [5, 7] },
  squid: { name: 'Squid', spr: 'squid', el: 'water', atk: [5, 8], lv: [5, 7], sp: 'ink' },
  jelly: { name: 'Jellyfish', spr: 'jelly', el: 'water', atk: [4, 7], lv: [5, 7], sp: 'poison' },
  octopus: { name: 'Octopus', spr: 'octopus', el: 'water', atk: [5, 8], lv: [5, 7], sp: 'multi' },
};
const FRIENDS = ['owl', 'mole', 'bunny', 'owl', 'mole', 'bunny', 'owl'];
const FRIEND_NAMES = { owl: 'Hoot the Owl', mole: 'Digby the Mole', bunny: 'Pip the Bunny' };

// Boss move helpers
const rr = d => d[0] + Math.floor(Math.random() * (d[1] - d[0] + 1));
const A = e => ({ t: 'atk', n: rr(e.atk) });
const B = e => ({ t: 'blk', n: rr(e.blk) });
const ch = p => Math.random() < p;
const alive = (f, tag) => f.enemies.filter(x => x.tag === tag && x.hp > 0).length;

const BOSS = {
  1: {
    junior: { name: 'Evil Turtle', spr: 'turtle', hp: 111, atk: [4, 12], blk: [5, 10], copy: 'block', el: 'land',
      ai: (f, e) => ch(.35) ? { ...B(e), label: 'Hides in shell' } : A(e) },
    boss: { name: 'Giant Turtle', spr: 'turtle', arg: true, hp: 145, atk: [6, 13], blk: [6, 12], copy: 'weak', el: 'land',
      ai: (f, e) => e.t % 4 === 1 ? { t: 'sp', k: 'weak', n: 3, label: 'Weakness potion' } : ch(.3) ? { ...B(e), label: 'Hides in shell' } : A(e) },
  },
  2: {
    junior: { name: 'Junior Snake', spr: 'snake', hp: 160, atk: [7, 12], blk: [6, 10], copy: 'poison', el: 'land',
      ai: (f, e) => e.t % 5 === 0 ? { t: 'sp', k: 'hatch', n: 3, label: 'Eggs hatching' } : e.t % 3 === 1 ? { t: 'sp', k: 'poison', dmg: rr([3, 5]), p: 3, pt: 3, label: 'Poison bite' } : ch(.2) ? B(e) : A(e) },
    boss: { name: 'Giant Snake', spr: 'snake', hp: 202, atk: [8, 14], blk: [7, 12], copy: 'poison', el: 'land',
      ai: (f, e) => {
        if (!alive(f, 'snakebaby')) { if ((e.cd || 0) <= 0) return { t: 'sp', k: 'hatch', n: 4, label: 'Eggs hatching' }; e.cd--; }
        if (e.t % 6 === 3) return { t: 'sp', k: 'weak', n: 3, label: 'Weakness potion' };
        if (e.t % 3 === 1) return { t: 'sp', k: 'poison', dmg: rr([4, 6]), p: 3, pt: 3, label: 'Poison bite' };
        return ch(.2) ? B(e) : A(e);
      } },
  },
  3: {
    junior: { name: 'Junior Eagle', spr: 'eagle', hp: 192, atk: [6, 6], blk: [4, 6], copy: 'dmg', el: 'land',
      ai: (f, e) => ch(.25) ? B(e) : { t: 'multi', hits: [1, 5], label: 'Peck and throw' } },
    boss: { name: 'Giant Eagle', spr: 'eagle', hp: 249, atk: [8, 8], blk: [5, 7], copy: 'fly', el: 'land',
      ai: (f, e) => {
        if (e.flyLeft == null) e.flyLeft = rr([2, 3]);
        if (e.t === 3 && !e.dustUsed) return { t: 'sp', k: 'dust', label: 'Fairy dust: you will sleep 2 turns!' };
        if (e.t % 3 === 2 && e.flyLeft > 0) return { t: 'sp', k: 'fly', label: 'Flies up high' };
        return ch(.2) ? B(e) : { t: 'multi', hits: [1, 7], label: 'Peck and throw' };
      } },
  },
  4: {
    junior: { name: 'Junior Crab', spr: 'crab', hp: 227, atk: [6, 15], blk: [5, 13], copy: 'dmg', el: 'water', baby: { n: 2, hp: [15, 20], atk: [2, 5] },
      ai: (f, e) => e.t % 3 === 1 && alive(f, 'crabbaby') <= 2 ? { t: 'sp', k: 'summon', n: 2, label: 'Calls baby crabs' } : ch(.25) ? B(e) : { ...A(e), label: 'Pinch' } },
    boss: { name: 'Giant Crab', spr: 'crab', hp: 288, atk: [8, 16], blk: [7, 14], copy: 'dmg', el: 'water', baby: { n: 3, hp: [17, 24], atk: [3, 6] },
      ai: (f, e) => e.t % 3 === 1 && alive(f, 'crabbaby') <= 1 ? { t: 'sp', k: 'summon', n: 3, label: 'Calls baby crabs' } : ch(.25) ? B(e) : { ...A(e), label: 'Pinch' } },
  },
  5: {
    junior: { name: 'Junior Spider', spr: 'spider', hp: 245, atk: [9, 15], blk: [8, 13], copy: 'web', el: 'land', legs: { n: 2, hp: [6, 12], atk: [2, 6] },
      ai: (f, e) => e.t % 4 === 1 ? { t: 'sp', k: 'web', max: 3, label: 'Web: 3 energy for 2 turns' } : ch(.2) ? B(e) : { ...A(e), label: 'Bite' } },
    boss: { name: 'Giant Spider', spr: 'spider', hp: 320, atk: [10, 17], blk: [9, 15], copy: 'web', el: 'land', legs: { n: 4, hp: [5, 12], atk: [2, 6] },
      ai: (f, e) => e.t % 4 === 1 ? { t: 'sp', k: 'web', max: 2, label: 'Web: 2 energy for 2 turns' } : ch(.2) ? B(e) : { ...A(e), label: 'Bite' } },
  },
  6: {
    junior: { name: 'Junior Scorpion', spr: 'scorpion', hp: 274, atk: [10, 18], blk: [9, 16], copy: 'sting', el: 'land', scorp: 1,
      ai: (f, e) => e.t % 3 === 1 ? { t: 'sp', k: 'sting', n: 1, label: 'Stinger' } : e.t % 3 === 2 ? { t: 'multi', hits: [2, 7], label: 'Pinch and drop' } : ch(.2) ? B(e) : A(e) },
    boss: { name: 'Giant Scorpion', spr: 'scorpion', hp: 391, atk: [11, 19], blk: [10, 17], copy: 'sting', el: 'land', scorp: 1,
      ai: (f, e) => e.t % 3 === 1 ? { t: 'sp', k: 'sting', n: 2, label: 'Stinger' } : e.t % 3 === 2 ? { t: 'multi', hits: [2, 8], label: 'Pinch and drop' } : ch(.2) ? B(e) : A(e) },
  },
  7: {
    junior: { name: 'Junior Eel', hp: 350, sections: [122, 116, 112], regrow: 5, wrapMax: 2, atk: [11, 19], blk: [10, 17], copy: 'skip', el: 'water',
      ai: (f, e) => eelAI(f, e) },
    boss: { name: 'Giant Eel', hp: 525, sections: [173, 176, 176], regrow: 4, wrapMax: 3, atk: [12, 24], blk: [11, 22], copy: 'skip', el: 'water',
      ai: (f, e) => eelAI(f, e) },
  },
};
function eelAI(f, e) {
  const s = f.eel; s.t = (s.t || 0) + 1;
  if (s.wrap > 0 && s.t % 4 === 3) return { t: 'sp', k: 'wrap', label: 'Wraps around you: skip a turn' };
  if (s.ecut > 0 && s.t % 3 === 2) return { t: 'sp', k: 'ecut', label: 'Electric Cut: −2 HR and life' };
  return ch(.25) ? B(e) : A(e);
}
