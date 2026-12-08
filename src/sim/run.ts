import { BOSS_SKILLS, MONSTERS, RULES, rollItem } from '../data/content.ts';
import { PASSIVES, PASSIVE_MAX, PASSIVE_SLOTS, REROLLS, STAGES, STAGE_COUNT, STAGE_FLOOR, STARTER, WEAPONS, WEAPON_MAX, WEAPON_SLOTS, comboReady, runMods, runNeed, weaponStat } from '../data/saga.ts';
import type { RunMods, WStat } from '../data/saga.ts';
import { SECOND_WEAPON, treeMods } from '../data/tree.ts';
import { isWall, moveCircle } from './map.ts';
import type { ClassId, Drop, Monster, Player, RunState, Vec } from './types.ts';
import { BAG_MAX, PICK_TIMEOUT, PLAYER_R, blast, dist, gainExp, hitMonster, hitPlayer, loadFloor, recompute, spawnMonster, spawnProjectile, stepProjectile } from './world.ts';
import type { World } from './world.ts';

export type Run = {
  stage: number;
  time: number;
  spawnAcc: number;
  elite: number;
  bossOut: boolean;
  bosses: number[];
  pause: number;
  kills: number;
  bank: number;
};

const CLASS_FX: Record<ClassId, number> = { blade: 0, archer: 1, mystic: 2 };
const DASH_CD = RULES.dash_cd;
const DASH_LEN = RULES.dash_len;
const MAX_GEMS = RULES.max_gems;
const FAR = 30;

export function unlockedStage(w: World): number {
  if (w.allStages) return STAGE_COUNT;
  let best = 0;
  for (const p of w.players.values()) best = Math.max(best, p.cleared);
  return Math.min(STAGE_COUNT, best + 1);
}

export function initRun(p: Player): void {
  const tree = treeMods(p.tree);
  const weapons = [{ id: STARTER[p.cls], lv: Math.min(WEAPON_MAX, 1 + tree.startLv), cd: 0.6 }];
  if (tree.second > 0) weapons.push({ id: SECOND_WEAPON[p.cls], lv: 1, cd: 1 });
  p.run = { level: 1, exp: 0, weapons, passives: {}, choices: [], queued: 0, rerolls: REROLLS + tree.rerolls, tree, revives: tree.revives, gold: 0, kills: 0, dash: 0, invuln: 1.5 };
  p.alive = true;
}

export function startStage(w: World, stage: number): boolean {
  if (w.run || !STAGES[stage] || stage > unlockedStage(w) || w.players.size === 0) return false;
  w.run = { stage, time: 0, spawnAcc: 0, elite: 0, bossOut: false, bosses: [], pause: 0, kills: 0, bank: 0 };
  for (const p of w.players.values()) {
    initRun(p);
    recompute(p);
    p.hp = p.maxHp;
    p.mp = p.maxMp;
  }
  loadFloor(w, STAGE_FLOOR + stage);
  w.events.push({ e: 'stage', stage });
  return true;
}

export function endRun(w: World, win: boolean): void {
  const run = w.run;
  if (!run) return;
  const st = STAGES[run.stage];
  const frac = win ? 1 : Math.min(1, run.time / st.duration) * RULES.lose_exp_frac;
  for (const p of w.players.values()) {
    const r = p.run;
    p.run = undefined;
    p.alive = true;
    recompute(p);
    const exp = Math.round(st.exp * frac);
    let gold = r?.gold ?? 0;
    let item = '';
    if (win) {
      gold += st.gold;
      p.gold += st.gold;
      const first = p.cleared < run.stage;
      p.cleared = Math.max(p.cleared, run.stage);
      if (p.bag.length < BAG_MAX) {
        const it = rollItem(w.rng, w.nextId++, run.stage, first ? RULES.first_clear_rarity : RULES.clear_rarity);
        p.bag.push(it);
        item = it.name;
      }
    }
    gainExp(w, p, exp);
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.cd = [0, 0, 0];
    w.events.push({ e: 'result', id: p.id, win, stage: run.stage, time: Math.round(run.time), kills: r?.kills ?? 0, gold, exp, item });
  }
  w.run = undefined;
  loadFloor(w, 0);
}

export function abortRun(w: World): void {
  w.run = undefined;
  loadFloor(w, 0);
}

function rollChoices(w: World, p: Player): void {
  const r = p.run;
  if (!r) return;
  const opts: { id: string; weight: number }[] = [];
  r.choices = [];
  const path = WEAPONS[STARTER[p.cls]].path;
  const armed = r.weapons.filter((ws) => !WEAPONS[ws.id].combo).length;
  for (const id of Object.keys(WEAPONS)) {
    const def = WEAPONS[id];
    if (def.combo) {
      if (!r.weapons.some((ws) => ws.id === id) && comboReady(def, r.weapons)) r.choices.push('c:' + id);
      continue;
    }
    if (def.evolved || r.weapons.some((ws) => ws.id === def.evolve?.to)) continue;
    const own = r.weapons.find((ws) => ws.id === id);
    if (own && own.lv >= WEAPON_MAX && def.evolve && r.passives[def.evolve.with]) r.choices.push('e:' + id);
    else if (own ? own.lv < WEAPON_MAX : armed < WEAPON_SLOTS + r.tree.slots) opts.push({ id: 'w:' + id, weight: own ? 3 : def.path === path ? 2 : 1 });
  }
  const owned = Object.keys(r.passives).length;
  for (const id of Object.keys(PASSIVES)) {
    const lv = r.passives[id] ?? 0;
    const pairs = r.weapons.some((ws) => WEAPONS[ws.id].evolve?.with === id);
    if (lv > 0 ? lv < PASSIVE_MAX : owned < PASSIVE_SLOTS) opts.push({ id: 'p:' + id, weight: lv > 0 ? 3 : pairs ? 2 : 1 });
  }
  r.choices.length = Math.min(r.choices.length, 3);
  while (r.choices.length < 3 && opts.length) {
    let roll = w.rng.next() * opts.reduce((sum, o) => sum + o.weight, 0);
    let i = 0;
    while (i < opts.length - 1 && roll >= opts[i].weight) roll -= opts[i++].weight;
    r.choices.push(opts.splice(i, 1)[0].id);
  }
  if (r.choices.length === 0) r.choices = ['x:gold', 'x:heal'];
}

function gainRunExp(w: World, amount: number): void {
  for (const p of w.players.values()) {
    const r = p.run;
    if (!r) continue;
    r.exp += amount * runMods(r).exp;
    while (r.exp >= runNeed(r.level)) {
      r.exp -= runNeed(r.level);
      r.level++;
      r.queued++;
    }
    if (r.queued > 0 && r.choices.length === 0) {
      r.queued--;
      rollChoices(w, p);
      w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: 2, c: CLASS_FX[p.cls], w: 'levelup' });
    }
  }
}

export function pickUpgrade(w: World, pid: number, i: number): boolean {
  const p = w.players.get(pid);
  const r = p?.run;
  if (!p || !r || !w.run || i < 0 || i >= r.choices.length) return false;
  const [kind, key] = r.choices[i].split(':');
  r.choices = [];
  if (kind === 'e') {
    const own = r.weapons.find((ws) => ws.id === key);
    const to = WEAPONS[key].evolve?.to;
    if (own && to) {
      own.id = to;
      own.lv = 1;
      own.cd = 0;
      w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: 4, c: CLASS_FX[p.cls], w: 'evolve' });
    }
  } else if (kind === 'c') {
    if (WEAPONS[key]?.combo && !r.weapons.some((ws) => ws.id === key)) {
      r.weapons.push({ id: key, lv: 1, cd: 0 });
      w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: 4, c: CLASS_FX[p.cls], w: 'evolve' });
    }
  } else if (kind === 'w') {
    const own = r.weapons.find((ws) => ws.id === key);
    if (own) own.lv++;
    else r.weapons.push({ id: key, lv: 1, cd: 0 });
  } else if (kind === 'p') {
    const before = p.maxHp;
    r.passives[key] = (r.passives[key] ?? 0) + 1;
    recompute(p);
    if (p.alive && p.maxHp > before) p.hp += p.maxHp - before;
  } else if (key === 'gold') {
    const g = 15 * w.run.stage;
    p.gold += g;
    r.gold += g;
  } else if (p.alive) {
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * RULES.potion_heal);
  }
  if (r.queued > 0) {
    r.queued--;
    rollChoices(w, p);
  }
  return true;
}

export function rerollChoices(w: World, pid: number): boolean {
  const p = w.players.get(pid);
  const r = p?.run;
  if (!p || !r || r.rerolls <= 0 || r.choices.length === 0 || r.choices[0].startsWith('x:')) return false;
  r.rerolls--;
  rollChoices(w, p);
  return true;
}

function nearestMonster(w: World, from: Vec, range: number): Monster | undefined {
  let best: Monster | undefined;
  let bestD = range;
  for (const m of w.monsters.values()) {
    const d = dist(m.pos, from) - MONSTERS[m.type].radius;
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

export const orbLook = (p: Player): string => p.run?.weapons.find((o) => WEAPONS[o.id].kind === 'orbit')?.id ?? '';

export function orbPositions(w: World, p: Player): Vec[] {
  const ws = p.alive ? p.run?.weapons.find((o) => WEAPONS[o.id].kind === 'orbit') : undefined;
  if (!ws || !p.run || !w.run) return [];
  const s = weaponStat(ws.id, ws.lv);
  const radius = s.range * runMods(p.run).area;
  const out: Vec[] = [];
  for (let i = 0; i < s.count; i++) {
    const a = w.run.time * s.speed + (i * Math.PI * 2) / s.count;
    out.push({ x: p.pos.x + Math.cos(a) * radius, y: p.pos.y + Math.sin(a) * radius });
  }
  return out;
}

type Armed = RunState['weapons'][number];

function fireWeapon(w: World, p: Player, ws: Armed, mods: RunMods, dt: number): void {
  const def = WEAPONS[ws.id];
  const s = weaponStat(ws.id, ws.lv);

  if (def.kind === 'orbit') {
    const now = w.run?.time ?? 0;
    for (const o of orbPositions(w, p)) {
      for (const m of [...w.monsters.values()]) {
        if (m.orb > now || dist(m.pos, o) > 0.5 + MONSTERS[m.type].radius) continue;
        m.orb = now + 0.5;
        hitMonster(w, m, p.atk * mods.dmg, s.mult, p.crit, p.id);
      }
    }
    return;
  }

  ws.cd -= dt;
  if (ws.cd > 0) return;
  ws.cd = 0;
  if (def.combo && !ws.primed) {
    const near = def.kind === 'arc' || def.kind === 'aura' ? s.range * mods.area + 0.3 : s.range;
    if (!nearestMonster(w, p.pos, near)) return;
    w.events.push({ e: 'fx', k: 'cast', x: p.pos.x, y: p.pos.y, r: s.range * mods.area, c: CLASS_FX[p.cls], w: ws.id });
    ws.primed = true;
    ws.cd = s.windup;
    if (ws.cd > 0) return;
  }
  if (!release(w, p, ws.id, s, mods)) return;
  ws.volley = (ws.volley ?? 0) + 1;
  if (ws.volley < s.volleys) ws.cd = s.volleyGap;
  else {
    ws.volley = 0;
    ws.primed = false;
    ws.cd = s.cd * mods.cd;
  }
}

function release(w: World, p: Player, id: string, s: WStat, mods: RunMods): boolean {
  const kind = WEAPONS[id].kind;
  const atk = p.atk * mods.dmg;
  const fx = CLASS_FX[p.cls];

  if (kind === 'arc') {
    const range = s.range * mods.area;
    const target = nearestMonster(w, p.pos, range + 0.3);
    if (!target) return false;
    const full = s.arcDeg >= 360;
    const tl = dist(target.pos, p.pos) || 1;
    const dir = { x: (target.pos.x - p.pos.x) / tl, y: (target.pos.y - p.pos.y) / tl };
    if (!full) p.facing = dir;
    if (p.cls === 'blade' && id === STARTER.blade) w.events.push({ e: 'swing', id: p.id, dx: dir.x, dy: dir.y });
    const cosHalf = Math.cos(((Math.min(360, s.arcDeg) / 2) * Math.PI) / 180);
    for (const m of [...w.monsters.values()]) {
      const dx = m.pos.x - p.pos.x;
      const dy = m.pos.y - p.pos.y;
      const d = Math.hypot(dx, dy);
      if (d > range + MONSTERS[m.type].radius) continue;
      if (!full && d > 0.001 && (dx * dir.x + dy * dir.y) / d < cosHalf) continue;
      hitMonster(w, m, atk, s.mult, p.crit, p.id);
    }
    w.events.push({ e: 'fx', k: 'arc', x: p.pos.x, y: p.pos.y, r: range, dir: Math.atan2(dir.y, dir.x), half: full ? Math.PI : (s.arcDeg / 2) * (Math.PI / 180), c: fx, w: id });
    return true;
  }
  if (kind === 'aura') {
    const range = s.range * mods.area;
    let any = false;
    for (const m of [...w.monsters.values()]) {
      if (dist(m.pos, p.pos) > range + MONSTERS[m.type].radius) continue;
      any = true;
      hitMonster(w, m, atk, s.mult, p.crit, p.id);
    }
    for (const o of w.players.values()) {
      if (o.alive && o.hp < o.maxHp && dist(o.pos, p.pos) <= range) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.005 * s.heal);
    }
    if (any) w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: range, c: fx, w: id });
    return true;
  }
  if (kind === 'rain') {
    const near = [...w.monsters.values()].filter((m) => dist(m.pos, p.pos) <= s.range);
    if (near.length === 0) return false;
    for (let i = 0; i < s.count && near.length > 0; i++) {
      const m = near.splice(Math.floor(w.rng.next() * near.length), 1)[0];
      blast(w, { ...m.pos }, s.explode * mods.area, atk, s.mult, p.crit, p.id, id, fx);
    }
    return true;
  }
  const target = nearestMonster(w, p.pos, s.range);
  if (!target) return false;
  const base = Math.atan2(target.pos.y - p.pos.y, target.pos.x - p.pos.x);
  p.facing = { x: Math.cos(base), y: Math.sin(base) };
  const spread = (s.spreadDeg * Math.PI) / 180;
  for (let i = 0; i < s.count; i++) {
    const a = base + (i - (s.count - 1) / 2) * spread;
    spawnProjectile(w, {
      owner: p.id,
      team: 0,
      pos: { ...p.pos },
      vel: { x: Math.cos(a) * s.speed, y: Math.sin(a) * s.speed },
      ttl: s.range / s.speed,
      atk,
      mult: s.mult,
      crit: p.crit,
      pierce: s.pierce,
      explode: s.explode * mods.area,
      look: id,
    });
  }
  return true;
}

function stepRunPlayer(w: World, p: Player, dt: number): void {
  const r = p.run;
  if (!r) return;
  if (!p.alive) {
    p.respawn -= dt;
    const ally = [...w.players.values()].find((o) => o.alive);
    if (p.respawn <= 0 && ally) {
      p.alive = true;
      p.hp = Math.round(p.maxHp * 0.5);
      p.pos = { ...ally.pos };
      r.invuln = 2;
    }
    return;
  }
  const mods = runMods(r);
  r.invuln = Math.max(0, r.invuln - dt);
  r.dash = Math.max(0, r.dash - dt);
  p.cd[2] = r.dash;
  p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (RULES.run_regen + mods.regen) * dt);

  const inp = p.input;
  const ml = Math.hypot(inp.mx, inp.my);
  if (ml > 0.01) {
    const k = (p.speed * dt) / Math.max(1, ml);
    moveCircle(w.map, p.pos, inp.mx * k, inp.my * k, PLAYER_R);
    p.facing = { x: inp.mx / ml, y: inp.my / ml };
  }

  if (inp.skill === 2 && r.dash <= 0) {
    r.dash = DASH_CD - r.tree.dashCd;
    r.invuln = Math.max(r.invuln, RULES.dash_invuln);
    const dir = { ...p.facing };
    const from = { ...p.pos };
    const hit = new Set<number>();
    for (let moved = 0; moved < DASH_LEN; moved += 0.2) {
      if (!moveCircle(w.map, p.pos, dir.x * 0.2, dir.y * 0.2, PLAYER_R)) break;
      if (p.cls !== 'blade') continue;
      for (const m of [...w.monsters.values()]) {
        if (hit.has(m.id) || dist(m.pos, p.pos) > 1.1 + MONSTERS[m.type].radius) continue;
        hit.add(m.id);
        hitMonster(w, m, p.atk * mods.dmg, RULES.dash_mult, p.crit, p.id);
      }
    }
    w.events.push({ e: 'fx', k: 'dash', x: from.x, y: from.y, r: dist(from, p.pos), dir: Math.atan2(dir.y, dir.x), c: CLASS_FX[p.cls], w: p.cls === 'blade' ? 'rush' : 'step' });
  }

  for (const ws of r.weapons) fireWeapon(w, p, ws, mods, dt);
}

function alivePlayers(w: World): Player[] {
  return [...w.players.values()].filter((p) => p.alive);
}

function ringSpot(w: World, around: Vec, near: number, far: number): Vec | undefined {
  for (let t = 0; t < 8; t++) {
    const a = w.rng.next() * Math.PI * 2;
    const d = near + w.rng.next() * (far - near);
    const x = Math.max(2, Math.min(w.map.w - 2, around.x + Math.cos(a) * d));
    const y = Math.max(2, Math.min(w.map.h - 2, around.y + Math.sin(a) * d));
    if (isWall(w.map, Math.floor(x), Math.floor(y))) continue;
    let ok = true;
    for (const p of w.players.values()) if (p.alive && Math.hypot(p.pos.x - x, p.pos.y - y) < near * 0.7) ok = false;
    if (ok) return { x, y };
  }
  return undefined;
}

function spawnTick(w: World, run: Run, dt: number): void {
  const st = STAGES[run.stage];
  const alive = alivePlayers(w);
  if (alive.length === 0) return;
  const party = w.players.size;
  let target = Math.min(st.cap, st.base + st.grow * Math.min(run.time, st.duration)) * (1 + RULES.party_count * (party - 1));
  if (run.bossOut) target *= RULES.boss_phase_spawn;

  let table = st.waves[0].types;
  for (const wv of st.waves) if (run.time >= wv.t) table = wv.types;

  run.spawnAcc = Math.min(4, run.spawnAcc + dt * (3 + run.time / 25) * party);
  while (run.spawnAcc >= 1 && w.monsters.size < target) {
    run.spawnAcc -= 1;
    const spot = ringSpot(w, w.rng.pick(alive).pos, 13, 18);
    if (spot) spawnMonster(w, w.rng.pick(table), spot, false);
  }

  if (run.bossOut) return;
  while (run.elite < st.elites.length && run.time >= st.elites[run.elite].t) {
    const type = st.elites[run.elite++].type;
    const spot = ringSpot(w, w.rng.pick(alive).pos, 11, 14);
    if (!spot) continue;
    const m = spawnMonster(w, type, spot, true);
    if (!MONSTERS[type].patterns) {
      m.hp = m.maxHp = Math.round(m.maxHp * RULES.elite_hp_mult);
    } else {
      m.hp = m.maxHp = Math.round(m.maxHp * RULES.named_elite_hp_mult);
      w.events.push({ e: 'boss', name: MONSTERS[type].name });
    }
  }
  if (run.time >= st.duration) {
    run.bossOut = true;
    for (const type of st.bosses) {
      const spot = ringSpot(w, w.rng.pick(alive).pos, 9, 12) ?? { ...w.map.spawn };
      const m = spawnMonster(w, type, spot, true);
      m.hp = m.maxHp = Math.round(m.maxHp / (1 + RULES.time_hp_ramp));
      run.bosses.push(m.id);
      w.events.push({ e: 'boss', name: MONSTERS[type].name });
    }
  }
}

function seek(w: World, m: Monster, goal: Vec, speed: number, dt: number): void {
  const radius = MONSTERS[m.type].radius;
  let dx = goal.x - m.pos.x;
  let dy = goal.y - m.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.01) return;
  dx /= d;
  dy /= d;
  for (const o of w.monsters.values()) {
    if (o === m) continue;
    const ox = m.pos.x - o.pos.x;
    const oy = m.pos.y - o.pos.y;
    if (Math.abs(ox) > 1.8 || Math.abs(oy) > 1.8) continue;
    const od = Math.hypot(ox, oy);
    if (od > 0.001 && od < radius + MONSTERS[o.type].radius) {
      dx += (ox / od) * 0.8;
      dy += (oy / od) * 0.8;
    }
  }
  const stepLen = Math.min(d, speed * dt);
  moveCircle(w.map, m.pos, dx * stepLen, dy * stepLen, Math.min(radius, 0.45));
}

function shoot(w: World, m: Monster, dir: Vec, speed: number, reach: number, mult: number): void {
  spawnProjectile(w, { owner: m.id, team: 1, pos: { ...m.pos }, vel: { x: dir.x * speed, y: dir.y * speed }, ttl: reach / speed, atk: m.atk, mult, crit: 0, pierce: 0, explode: 0, look: 'foe' });
}

function stepBoss(w: World, m: Monster, target: Player, dt: number): void {
  const d = MONSTERS[m.type];
  const patterns = d.patterns ?? ['slam'];
  const td = dist(m.pos, target.pos);
  const reach = d.range + d.radius;

  if (m.state === 'windup') {
    m.timer -= dt;
    if (m.timer > 0) return;
    m.state = 'chase';
    m.cd = d.cooldown;
    if (m.act === 'slam') {
      for (const p of alivePlayers(w)) if (dist(p.pos, m.pos) <= reach + 0.4) hitPlayer(w, p, m.atk, BOSS_SKILLS.slam.mult);
      w.events.push({ e: 'fx', k: 'ring', x: m.pos.x, y: m.pos.y, r: reach, c: 3, w: 'slam' });
    } else if (m.act === 'burst') {
      const n = BOSS_SKILLS.burst.count;
      const off = w.rng.next() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const a = off + (i * Math.PI * 2) / n;
        shoot(w, m, { x: Math.cos(a), y: Math.sin(a) }, BOSS_SKILLS.burst.speed, BOSS_SKILLS.burst.reach, BOSS_SKILLS.burst.mult);
      }
    } else if (m.act === 'charge') {
      const from = { ...m.pos };
      const hit = new Set<number>();
      for (let moved = 0; moved < BOSS_SKILLS.charge.reach; moved += 0.25) {
        if (!moveCircle(w.map, m.pos, m.aim.x * 0.25, m.aim.y * 0.25, 0.45)) break;
        for (const p of alivePlayers(w)) {
          if (hit.has(p.id) || dist(p.pos, m.pos) > d.radius + PLAYER_R + 0.3) continue;
          hit.add(p.id);
          hitPlayer(w, p, m.atk, BOSS_SKILLS.charge.mult);
        }
      }
      w.events.push({ e: 'fx', k: 'dash', x: from.x, y: from.y, r: dist(from, m.pos), dir: Math.atan2(m.aim.y, m.aim.x), c: 3, w: 'charge' });
    }
    return;
  }

  const speed = d.speed * (w.run?.bossOut ? Math.min(2, 1 + (w.run.time - STAGES[w.run.stage].duration) / 90) : 1);
  if (m.cd <= 0) {
    const pat = patterns[m.pat % patterns.length];
    if (pat === 'slam') {
      if (td <= reach) {
        m.pat++;
        m.timer = 0;
        m.state = 'windup';
        m.act = 'slam';
        m.timer = d.windup;
        return;
      }
      m.timer += dt;
      if (m.timer > 2.5 && patterns.length > 1) {
        m.timer = 0;
        m.pat++;
      }
    } else if (pat === 'summon') {
      m.pat++;
      m.cd = BOSS_SKILLS.summon.rest ?? 1;
      const st = w.run ? STAGES[w.run.stage] : undefined;
      const types = st ? st.waves[0].types : ['imp'];
      for (let i = 0; i < BOSS_SKILLS.summon.count; i++) {
        const spot = ringSpot(w, m.pos, 1.5, BOSS_SKILLS.summon.reach);
        if (spot) spawnMonster(w, w.rng.pick(types), spot, false);
      }
      w.events.push({ e: 'fx', k: 'ring', x: m.pos.x, y: m.pos.y, r: 3.5, c: 3, w: 'summon' });
      return;
    } else if (td <= 13) {
      m.pat++;
      m.state = 'windup';
      m.act = pat;
      m.timer = BOSS_SKILLS[pat].windup ?? d.windup;
      m.aim = { x: (target.pos.x - m.pos.x) / (td || 1), y: (target.pos.y - m.pos.y) / (td || 1) };
      return;
    }
  }
  if (td > reach * 0.7) seek(w, m, target.pos, speed, dt);
}

function stepRunMonster(w: World, m: Monster, dt: number): void {
  const d = MONSTERS[m.type];
  m.cd = Math.max(0, m.cd - dt);
  let target = w.players.get(m.target);
  if (!target || !target.alive || (w.tick + m.id) % 10 === 0) {
    target = undefined;
    let best = Infinity;
    for (const p of w.players.values()) {
      const pd = dist(p.pos, m.pos);
      if (p.alive && pd < best) {
        best = pd;
        target = p;
      }
    }
    m.target = target?.id ?? 0;
  }
  if (!target) return;
  if (d.patterns) return stepBoss(w, m, target, dt);

  const td = dist(m.pos, target.pos);
  if (td > FAR) {
    const spot = ringSpot(w, target.pos, 13, 18);
    if (spot) m.pos = spot;
    return;
  }
  if (d.shot) {
    if (m.state === 'windup') {
      m.timer -= dt;
      if (m.timer > 0) return;
      m.state = 'chase';
      m.cd = d.cooldown * 1.5;
      shoot(w, m, { x: (target.pos.x - m.pos.x) / (td || 1), y: (target.pos.y - m.pos.y) / (td || 1) }, d.shot, d.range + 3, 1);
    } else if (td <= d.range && m.cd <= 0) {
      m.state = 'windup';
      m.timer = d.windup;
    } else if (td > d.range * 0.8) {
      seek(w, m, target.pos, d.speed, dt);
    }
    return;
  }
  seek(w, m, target.pos, d.speed, dt);
  if (td <= d.radius + PLAYER_R + 0.2 && m.cd <= 0) {
    m.cd = d.cooldown;
    hitPlayer(w, target, m.atk, 1);
  }
}

export function runKill(w: World, m: Monster): void {
  const run = w.run;
  if (!run) return;
  run.kills++;
  const d = MONSTERS[m.type];
  const drop = (kind: Drop['kind'], amount: number, extra?: Partial<Drop>) => {
    const pos = { x: m.pos.x + (w.rng.next() - 0.5) * 0.8, y: m.pos.y + (w.rng.next() - 0.5) * 0.8 };
    if (isWall(w.map, Math.floor(pos.x), Math.floor(pos.y))) {
      pos.x = m.pos.x;
      pos.y = m.pos.y;
    }
    const id = w.nextId++;
    w.drops.set(id, { id, pos, kind, amount, ...extra });
  };
  for (const p of w.players.values()) if (p.run) p.run.kills++;
  if (w.drops.size >= MAX_GEMS && !m.guardian) run.bank += d.exp;
  else {
    drop('exp', d.exp + run.bank);
    run.bank = 0;
  }
  if (w.rng.chance(RULES.gold_drop_chance)) drop('gold', w.rng.int(1, 3) * Math.ceil(run.stage / 2));
  if (w.rng.chance(RULES.potion_drop_chance)) drop('potion', 1);
  if (m.guardian) {
    drop('gold', w.rng.int(6, 10) * Math.ceil(run.stage / 2));
    drop('potion', 1);
    if (!run.bosses.includes(m.id)) drop('item', 1, { item: rollItem(w.rng, w.nextId++, run.stage, 1) });
  }
}

function stepRunDrops(w: World, dt: number): void {
  for (const dr of w.drops.values()) {
    let near: Player | undefined;
    let best = Infinity;
    for (const p of w.players.values()) {
      const d = dist(p.pos, dr.pos);
      if (p.alive && d < best) {
        best = d;
        near = p;
      }
    }
    if (!near || !near.run) continue;
    const pull = RULES.magnet_range * runMods(near.run).magnet;
    if (best > pull) continue;
    if (best > 0.7) {
      const k = Math.min(best, 14 * dt) / best;
      dr.pos.x += (near.pos.x - dr.pos.x) * k;
      dr.pos.y += (near.pos.y - dr.pos.y) * k;
      continue;
    }
    if (dr.kind === 'exp') gainRunExp(w, dr.amount);
    else if (dr.kind === 'gold') {
      const amount = Math.round(dr.amount * (1 + near.run.tree.gold));
      near.gold += amount;
      near.run.gold += amount;
    } else if (dr.kind === 'potion') near.hp = Math.min(near.maxHp, near.hp + near.maxHp * RULES.potion_heal);
    else if (dr.item) {
      if (near.bag.length >= BAG_MAX) continue;
      near.bag.push(dr.item);
      w.events.push({ e: 'loot', id: near.id, name: dr.item.name });
    }
    w.drops.delete(dr.id);
  }
}

export function stepRun(w: World, dt: number): void {
  const run = w.run;
  if (!run) return;

  let waiting = false;
  for (const p of w.players.values()) if (p.run && p.run.choices.length > 0) waiting = true;
  if (waiting) {
    run.pause += dt;
    if (run.pause >= PICK_TIMEOUT) for (const p of w.players.values()) while (p.run && p.run.choices.length > 0) pickUpgrade(w, p.id, 0);
    return;
  }
  run.pause = 0;
  run.time += dt;

  spawnTick(w, run, dt);
  for (const p of w.players.values()) stepRunPlayer(w, p, dt);
  for (const m of w.monsters.values()) stepRunMonster(w, m, dt);
  for (const pr of w.projectiles.values()) stepProjectile(w, pr, dt);
  stepRunDrops(w, dt);

  if (alivePlayers(w).length === 0) return endRun(w, false);
  const st = STAGES[run.stage];
  if (run.bossOut && !run.bosses.some((id) => w.monsters.has(id))) return endRun(w, true);
  if (run.time >= st.duration && st.bosses.length === 0) return endRun(w, true);
}
