// 사가 모드의 "판": 몰려오는 요괴 떼 속에서 버티다 우두머리를 넘기는 한 편.
// 무공은 저절로 나가고, 조작은 이동과 보법(회피)뿐이다. 판 안에서 오른 레벨은 판이 끝나면 사라지고,
// 수련 경험, 금화, 장비, 깬 편만 들고 나간다. world.ts 와 같이 서버만 실행하는 순수 로직이다.
import { MONSTERS, rollItem } from '../data/content.ts';
import { PASSIVES, PASSIVE_MAX, PASSIVE_SLOTS, REROLLS, STAGES, STAGE_COUNT, STAGE_FLOOR, STARTER, WEAPONS, WEAPON_MAX, WEAPON_SLOTS, runMods, runNeed, weaponStat } from '../data/saga.ts';
import type { RunMods } from '../data/saga.ts';
import { isWall, moveCircle } from './map.ts';
import type { ClassId, Drop, Monster, Player, Vec } from './types.ts';
import { BAG_MAX, PICK_TIMEOUT, PLAYER_R, dist, gainExp, hitMonster, hitPlayer, loadFloor, recompute, spawnMonster, spawnProjectile, stepProjectile } from './world.ts';
import type { World } from './world.ts';

export type Run = {
  stage: number;
  time: number;
  spawnAcc: number;
  elite: number; // 다음에 나올 정예 차례
  bossOut: boolean;
  bosses: number[];
  pause: number; // 레벨업 선택을 기다린 시간. 0 이면 흐르는 중.
  kills: number;
  bank: number; // 바닥에 구슬이 너무 많을 때 모아 두는 경험
};

const CLASS_FX: Record<ClassId, number> = { blade: 0, archer: 1, mystic: 2 };
const DASH_CD = 4;
const DASH_LEN = 3.6;
const MAX_GEMS = 220;
const FAR = 30; // 이보다 멀어진 요괴는 일행 둘레로 다시 불러온다

// ───────────────────────── 시작 / 끝 ─────────────────────────

/** 일행이 들어갈 수 있는 가장 높은 편 = 누군가 깬 편 + 1 */
export function unlockedStage(w: World): number {
  let best = 0;
  for (const p of w.players.values()) best = Math.max(best, p.cleared);
  return Math.min(STAGE_COUNT, best + 1);
}

export function initRun(p: Player): void {
  p.run = { level: 1, exp: 0, weapons: [{ id: STARTER[p.cls], lv: 1, cd: 0.6 }], passives: {}, choices: [], queued: 0, rerolls: REROLLS, gold: 0, kills: 0, dash: 0, invuln: 1.5 };
  p.alive = true;
}

export function startStage(w: World, stage: number): boolean {
  if (!w.saga || w.run || !STAGES[stage] || stage > unlockedStage(w) || w.players.size === 0) return false;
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

/** 판을 끝내고 마을로 돌아간다. 이기면 수련 경험 전부와 장비 하나, 지면 버틴 만큼의 경험. */
export function endRun(w: World, win: boolean): void {
  const run = w.run;
  if (!run) return;
  const st = STAGES[run.stage];
  const frac = win ? 1 : Math.min(1, run.time / st.duration) * 0.4;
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
        const it = rollItem(w.rng, w.nextId++, run.stage, first ? 2 : 1);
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

/** 모두 나가 버린 판은 조용히 접는다 */
export function abortRun(w: World): void {
  w.run = undefined;
  loadFloor(w, 0);
}

// ───────────────────────── 판 안 성장 ─────────────────────────

function rollChoices(w: World, p: Player): void {
  const r = p.run;
  if (!r) return;
  // 무게: 이미 키우는 것 3, 제 길의 새 무공과 합에 드는 심법 2, 나머지 1. 키우던 것을 끝까지 올리기 쉽게 한다.
  const opts: { id: string; weight: number }[] = [];
  r.choices = [];
  const path = WEAPONS[STARTER[p.cls]].path;
  for (const id of Object.keys(WEAPONS)) {
    const def = WEAPONS[id];
    if (def.evolved || r.weapons.some((ws) => ws.id === def.evolve?.to)) continue; // 이미 합친 무공의 아래 것은 다시 나오지 않는다
    const own = r.weapons.find((ws) => ws.id === id);
    if (own && own.lv >= WEAPON_MAX && def.evolve && r.passives[def.evolve.with]) r.choices.push('e:' + id); // 합은 될 때 반드시 나온다
    else if (own ? own.lv < WEAPON_MAX : r.weapons.length < WEAPON_SLOTS) opts.push({ id: 'w:' + id, weight: own ? 3 : def.path === path ? 2 : 1 });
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
    r.exp += amount * runMods(r.passives).exp;
    while (r.exp >= runNeed(r.level)) {
      r.exp -= runNeed(r.level);
      r.level++;
      r.queued++;
    }
    if (r.queued > 0 && r.choices.length === 0) {
      r.queued--;
      rollChoices(w, p);
      w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: 2, c: CLASS_FX[p.cls] });
    }
  }
}

/** 레벨업 선택지 가운데 i 번째를 고른다 */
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
      w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: 4, c: CLASS_FX[p.cls] });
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
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3);
  }
  if (r.queued > 0) {
    r.queued--;
    rollChoices(w, p);
  }
  return true;
}

/** 펴 놓은 선택지를 버리고 다시 뽑는다 */
export function rerollChoices(w: World, pid: number): boolean {
  const p = w.players.get(pid);
  const r = p?.run;
  if (!p || !r || r.rerolls <= 0 || r.choices.length === 0 || r.choices[0].startsWith('x:')) return false;
  r.rerolls--;
  rollChoices(w, p);
  return true;
}

// ───────────────────────── 플레이어: 이동, 보법, 자동 공격 ─────────────────────────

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

/** 궤봉의 혼불이 지금 떠 있는 자리 */
export function orbPositions(w: World, p: Player): Vec[] {
  const ws = p.alive ? p.run?.weapons.find((o) => WEAPONS[o.id].kind === 'orbit') : undefined;
  if (!ws || !p.run || !w.run) return [];
  const s = weaponStat(ws.id, ws.lv);
  const radius = s.range * runMods(p.run.passives).area;
  const out: Vec[] = [];
  for (let i = 0; i < s.count; i++) {
    const a = w.run.time * s.speed + (i * Math.PI * 2) / s.count;
    out.push({ x: p.pos.x + Math.cos(a) * radius, y: p.pos.y + Math.sin(a) * radius });
  }
  return out;
}

function fireWeapon(w: World, p: Player, ws: { id: string; lv: number; cd: number }, mods: RunMods, dt: number): void {
  const def = WEAPONS[ws.id];
  const s = weaponStat(ws.id, ws.lv);
  const atk = p.atk * mods.dmg;
  const fx = CLASS_FX[p.cls];

  if (def.kind === 'orbit') {
    const now = w.run?.time ?? 0;
    for (const o of orbPositions(w, p)) {
      for (const m of [...w.monsters.values()]) {
        if (m.orb > now || dist(m.pos, o) > 0.5 + MONSTERS[m.type].radius) continue;
        m.orb = now + 0.5;
        hitMonster(w, m, atk, s.mult, p.crit, p.id);
      }
    }
    return;
  }

  ws.cd -= dt;
  if (ws.cd > 0) return;
  ws.cd = 0; // 칠 것이 없으면 쥔 채로 기다린다

  if (def.kind === 'arc') {
    const range = s.range * mods.area;
    const target = nearestMonster(w, p.pos, range + 0.3);
    if (!target) return;
    const full = s.arcDeg >= 360;
    const tl = dist(target.pos, p.pos) || 1;
    const dir = { x: (target.pos.x - p.pos.x) / tl, y: (target.pos.y - p.pos.y) / tl };
    if (!full) p.facing = dir;
    const cosHalf = Math.cos(((Math.min(360, s.arcDeg) / 2) * Math.PI) / 180);
    for (const m of [...w.monsters.values()]) {
      const dx = m.pos.x - p.pos.x;
      const dy = m.pos.y - p.pos.y;
      const d = Math.hypot(dx, dy);
      if (d > range + MONSTERS[m.type].radius) continue;
      if (!full && d > 0.001 && (dx * dir.x + dy * dir.y) / d < cosHalf) continue;
      hitMonster(w, m, atk, s.mult, p.crit, p.id);
    }
    w.events.push({ e: 'fx', k: 'arc', x: p.pos.x, y: p.pos.y, r: range, dir: Math.atan2(dir.y, dir.x), half: full ? Math.PI : (s.arcDeg / 2) * (Math.PI / 180), c: fx });
  } else if (def.kind === 'aura') {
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
    if (any) w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: range, c: fx });
  } else {
    const target = nearestMonster(w, p.pos, s.range);
    if (!target) return;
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
      });
    }
  }
  ws.cd = s.cd * mods.cd;
}

function stepRunPlayer(w: World, p: Player, dt: number): void {
  const r = p.run;
  if (!r) return;
  if (!p.alive) {
    // 일행이 버티고 있으면 그 곁에서 다시 일어난다. 혼자면 판이 끝난다(checkEnd).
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
  const mods = runMods(r.passives);
  r.invuln = Math.max(0, r.invuln - dt);
  r.dash = Math.max(0, r.dash - dt);
  p.cd[2] = r.dash;
  p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (0.003 + mods.regen) * dt);

  const inp = p.input;
  const ml = Math.hypot(inp.mx, inp.my);
  if (ml > 0.01) {
    const k = (p.speed * dt) / Math.max(1, ml);
    moveCircle(w.map, p.pos, inp.mx * k, inp.my * k, PLAYER_R);
    p.facing = { x: inp.mx / ml, y: inp.my / ml };
  }

  // 보법: 가는 쪽으로 훌쩍 건너뛰고 그동안은 맞지 않는다. 검객은 스친 적을 벤다(돌진참).
  if (inp.skill === 2 && r.dash <= 0) {
    r.dash = DASH_CD;
    r.invuln = Math.max(r.invuln, 0.5);
    const dir = { ...p.facing };
    const hit = new Set<number>();
    for (let moved = 0; moved < DASH_LEN; moved += 0.2) {
      if (!moveCircle(w.map, p.pos, dir.x * 0.2, dir.y * 0.2, PLAYER_R)) break;
      if (p.cls !== 'blade') continue;
      for (const m of [...w.monsters.values()]) {
        if (hit.has(m.id) || dist(m.pos, p.pos) > 1.1 + MONSTERS[m.type].radius) continue;
        hit.add(m.id);
        hitMonster(w, m, p.atk * mods.dmg, 1.8, p.crit, p.id);
      }
    }
    w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: 1.1, c: CLASS_FX[p.cls] });
  }

  for (const ws of r.weapons) fireWeapon(w, p, ws, mods, dt);
}

// ───────────────────────── 요괴 떼 ─────────────────────────

function alivePlayers(w: World): Player[] {
  return [...w.players.values()].filter((p) => p.alive);
}

/** 일행 가운데 한 사람의 둘레(화면 밖 거리)에서 빈 칸을 찾는다 */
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
  let target = Math.min(st.cap, st.base + st.grow * Math.min(run.time, st.duration)) * (1 + 0.5 * (party - 1));
  if (run.bossOut) target *= 0.45; // 우두머리와 싸우는 동안은 잔챙이를 줄인다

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
      m.hp = m.maxHp = Math.round(m.maxHp * 2.5); // 정예: 같은 요괴의 굳센 놈
    } else {
      m.hp = m.maxHp = Math.round(m.maxHp * 0.5); // 판 중간에 끼어드는 이름 있는 적은 마지막 우두머리보다 무르다
      w.events.push({ e: 'boss', name: MONSTERS[type].name });
    }
  }
  if (run.time >= st.duration) {
    run.bossOut = true;
    for (const type of st.bosses) {
      const spot = ringSpot(w, w.rng.pick(alive).pos, 9, 12) ?? { ...w.map.spawn };
      const m = spawnMonster(w, type, spot, true);
      m.hp = m.maxHp = Math.round(m.maxHp / (1 + 0.6)); // 우두머리는 시간에 따른 체력 오름을 받지 않는다
      run.bosses.push(m.id);
      w.events.push({ e: 'boss', name: MONSTERS[type].name });
    }
  }
}

/** 곧장 쫓는다(길찾기 없음). 서로 겹치지 않게 밀어낸다. */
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
  spawnProjectile(w, { owner: m.id, team: 1, pos: { ...m.pos }, vel: { x: dir.x * speed, y: dir.y * speed }, ttl: reach / speed, atk: m.atk, mult, crit: 0, pierce: 0, explode: 0 });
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
      for (const p of alivePlayers(w)) if (dist(p.pos, m.pos) <= reach + 0.4) hitPlayer(w, p, m.atk, 1.3);
      w.events.push({ e: 'fx', k: 'ring', x: m.pos.x, y: m.pos.y, r: reach, c: 3 });
    } else if (m.act === 'burst') {
      const n = 12;
      const off = w.rng.next() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const a = off + (i * Math.PI * 2) / n;
        shoot(w, m, { x: Math.cos(a), y: Math.sin(a) }, 6.5, 14, 0.8);
      }
    } else if (m.act === 'charge') {
      const hit = new Set<number>();
      for (let moved = 0; moved < 7; moved += 0.25) {
        if (!moveCircle(w.map, m.pos, m.aim.x * 0.25, m.aim.y * 0.25, 0.45)) break;
        for (const p of alivePlayers(w)) {
          if (hit.has(p.id) || dist(p.pos, m.pos) > d.radius + PLAYER_R + 0.3) continue;
          hit.add(p.id);
          hitPlayer(w, p, m.atk, 1.5);
        }
      }
      w.events.push({ e: 'fx', k: 'ring', x: m.pos.x, y: m.pos.y, r: d.radius + 0.8, c: 3 });
    }
    return;
  }

  // 달아나기만 하는 상대를 끝없이 쫓지 않게: 우두머리전이 길어질수록 빨라지고, 내려찍기가 닿지 않으면 다음 공격으로 넘어간다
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
      m.cd = 1.2;
      const st = w.run ? STAGES[w.run.stage] : undefined;
      const types = st ? st.waves[0].types : ['imp'];
      for (let i = 0; i < 5; i++) {
        const spot = ringSpot(w, m.pos, 1.5, 3.5);
        if (spot) spawnMonster(w, w.rng.pick(types), spot, false);
      }
      w.events.push({ e: 'fx', k: 'ring', x: m.pos.x, y: m.pos.y, r: 3.5, c: 3 });
      return;
    } else if (td <= 13) {
      m.pat++;
      m.state = 'windup';
      m.act = pat;
      m.timer = pat === 'charge' ? 0.8 : 0.7;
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
  // 몸으로 부딪친다
  seek(w, m, target.pos, d.speed, dt);
  if (td <= d.radius + PLAYER_R + 0.2 && m.cd <= 0) {
    m.cd = d.cooldown;
    hitPlayer(w, target, m.atk, 1);
  }
}

/** 판에서 요괴가 쓰러졌을 때: 경험 구슬과 전리품 */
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
  // 구슬이 너무 많으면 모아 두었다가 다음 구슬에 얹는다
  if (w.drops.size >= MAX_GEMS && !m.guardian) run.bank += d.exp;
  else {
    drop('exp', d.exp + run.bank);
    run.bank = 0;
  }
  if (w.rng.chance(0.05)) drop('gold', w.rng.int(1, 3) * Math.ceil(run.stage / 2));
  if (w.rng.chance(0.012)) drop('potion', 1);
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
    const pull = 2.4 * runMods(near.run.passives).magnet;
    if (best > pull) continue;
    if (best > 0.7) {
      // 끌려온다
      const k = Math.min(best, 14 * dt) / best;
      dr.pos.x += (near.pos.x - dr.pos.x) * k;
      dr.pos.y += (near.pos.y - dr.pos.y) * k;
      continue;
    }
    if (dr.kind === 'exp') gainRunExp(w, dr.amount);
    else if (dr.kind === 'gold') {
      near.gold += dr.amount;
      near.run.gold += dr.amount;
    } else if (dr.kind === 'potion') near.hp = Math.min(near.maxHp, near.hp + near.maxHp * 0.3);
    else if (dr.item) {
      if (near.bag.length >= BAG_MAX) continue;
      near.bag.push(dr.item);
      w.events.push({ e: 'loot', id: near.id, name: dr.item.name });
    }
    w.drops.delete(dr.id);
  }
}

// ───────────────────────── 틱 ─────────────────────────

export function stepRun(w: World, dt: number): void {
  const run = w.run;
  if (!run) return;

  // 누군가 레벨업 선택지를 보고 있으면 세계가 멈춘다. 너무 오래 끌면 첫 번째로 고른다.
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
