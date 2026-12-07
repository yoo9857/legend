// 게임 규칙의 본체. 서버만 이 코드를 실행한다(서버 권위). 입출력이 없는 순수 로직이라
// 화면, 네트워크 방식이 바뀌어도 그대로 쓴다. step() 한 번 = 1틱.
import { Rng } from '../shared/rng.ts';
import { CLASSES, MONSTERS, SKILLS, guardianOf, rollItem, spawnTable } from '../data/content.ts';
import type { ActionDef } from '../data/content.ts';
import { buildFloorMap, findPath, isWall, lineOfSight, moveCircle, roomCenter } from './map.ts';
import type { GameMap } from './map.ts';
import type { ClassId, Drop, GameEvent, Input, Monster, Player, Profile, Projectile, Slot, StatKey, Vec } from './types.ts';
import { STAGES, runMods, runNeed } from '../data/saga.ts';
import { abortRun, initRun, orbPositions, runKill, stepRun } from './run.ts';
import type { Run } from './run.ts';

export const PLAYER_R = 0.35;
const RESPAWN = 5;
const LEASH = 24; // 요괴가 제자리에서 이만큼 끌려가면 복귀
const SHARE_RANGE = 18; // 경험치 공유 거리
export const BAG_MAX = 24;
export const PICK_TIMEOUT = 20; // 레벨업 선택을 기다려 주는 시간(초). 지나면 첫 번째로 고른다.
const PICKUP_RANGE = 0.9;
const EXIT_RANGE = 2.5;

export type World = {
  seed: number;
  floor: number;
  tick: number;
  map: GameMap;
  rng: Rng;
  nextId: number;
  players: Map<number, Player>;
  monsters: Map<number, Monster>;
  projectiles: Map<number, Projectile>;
  drops: Map<number, Drop>;
  events: GameEvent[]; // 이번 틱에 생긴 일. 서버가 전송 후 비운다.
  stats: { kills: number; deaths: number };
  saga: boolean; // 사가 모드: 0층 마을이 거점이고, 편을 골라 판(run)에 들어간다
  run: Run | undefined;
};

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
/** 강함 단계. 0층(마을)도 1층과 같은 세기로 친다. */
const tier = (w: World) => Math.max(1, w.floor);
export const expNeed = (level: number) => Math.floor(40 * Math.pow(level, 1.5));
export const NO_INPUT: Input = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, skill: 0 };

// ───────────────────────── 월드 / 층 ─────────────────────────

/** startFloor: 1 = 바로 던전(기본), 0 = 지상 마을 서관진에서 시작. saga 면 마을이 거점인 사가 모드. */
export function createWorld(seed: number, startFloor = 1, saga = false): World {
  if (saga) startFloor = 0;
  const w: World = {
    saga,
    run: undefined,
    seed,
    floor: startFloor,
    tick: 0,
    map: buildFloorMap(seed, startFloor),
    rng: new Rng(seed),
    nextId: 1,
    players: new Map(),
    monsters: new Map(),
    projectiles: new Map(),
    drops: new Map(),
    events: [],
    stats: { kills: 0, deaths: 0 },
  };
  populate(w);
  return w;
}

export function loadFloor(w: World, floor: number): void {
  w.floor = floor;
  w.map = buildFloorMap(w.seed, floor);
  w.monsters.clear();
  w.projectiles.clear();
  w.drops.clear();
  populate(w);
  let i = 0;
  for (const p of w.players.values()) placeAtSpawn(w, p, i++);
  w.events.push({ e: 'floor', floor });
}

/** 던전에서 지상 마을(0층)로 일행 전체가 돌아간다. 쓰러진 사람도 함께 일으켜 데려간다. 이미 마을이면 아무 일 없음. */
export function recallToVillage(w: World): void {
  if (w.floor === 0) return;
  for (const p of w.players.values()) {
    if (!p.alive) {
      p.alive = true;
      p.hp = Math.max(1, Math.ceil(p.maxHp / 2));
    }
  }
  loadFloor(w, 0);
}

function placeAtSpawn(w: World, p: Player, index: number): void {
  const a = index * 2.4;
  p.pos = { x: w.map.spawn.x + Math.cos(a) * 1.2, y: w.map.spawn.y + Math.sin(a) * 1.2 };
}

/** 방마다 요괴 배치. 층이 깊을수록, 인원이 많을수록 강해진다. */
function populate(w: World): void {
  if (w.saga) return; // 사가 모드: 마을은 안전한 거점이고, 판의 요괴는 run.ts 가 불러낸다
  const table = spawnTable(w.floor);
  w.map.rooms.forEach((room, i) => {
    if (i === w.map.spawnRoom || room.safe) return;
    if (i === w.map.exitRoom) spawnMonster(w, w.map.guardian ?? guardianOf(w.floor), roomCenter(room), true);
    const count = 2 + Math.floor(w.floor / 2) + w.rng.int(0, 2);
    for (let n = 0; n < count; n++) {
      let pos = { x: room.x + 1 + w.rng.next() * (room.w - 2), y: room.y + 1 + w.rng.next() * (room.h - 2) };
      // 손으로 만든 맵의 방에는 나무, 집 같은 막힌 칸이 섞여 있다. 막힌 칸이면 몇 번 다시 고른다(던전 방은 전부 바닥이라 해당 없음).
      for (let t = 0; t < 8 && isWall(w.map, Math.floor(pos.x), Math.floor(pos.y)); t++) {
        pos = { x: room.x + 1 + w.rng.next() * (room.w - 2), y: room.y + 1 + w.rng.next() * (room.h - 2) };
      }
      if (isWall(w.map, Math.floor(pos.x), Math.floor(pos.y))) continue;
      spawnMonster(w, w.rng.pick(table), pos, false);
    }
  });
}

export function spawnMonster(w: World, type: string, pos: Vec, guardian: boolean): Monster {
  const d = MONSTERS[type];
  const party = Math.max(1, w.players.size);
  const st = w.run ? STAGES[w.run.stage] : undefined;
  // 판에서는 편의 배수를 쓰고, 시간이 갈수록 조금씩 단단해진다. 인원이 늘면 수가 늘므로 체력은 조금만 올린다.
  const hp = st && w.run
    ? Math.round(d.hp * st.hp * (1 + 0.6 * Math.min(1, w.run.time / st.duration)) * (1 + 0.25 * (party - 1)))
    : Math.round(d.hp * (1 + 0.15 * (tier(w) - 1)) * (1 + 0.5 * (party - 1)));
  const m: Monster = {
    id: w.nextId++,
    type,
    pos: { ...pos },
    home: { ...pos },
    hp,
    maxHp: hp,
    atk: st ? d.atk * st.atk : d.atk * (1 + 0.12 * (tier(w) - 1)),
    def: st ? d.def * (1 + 0.5 * (w.run!.stage - 1)) : d.def + (tier(w) - 1) * 0.5,
    state: st ? 'chase' : 'idle',
    target: 0,
    timer: 0,
    cd: 0,
    path: [],
    repath: 0,
    guardian,
    pat: 0,
    act: '',
    aim: { x: 1, y: 0 },
    orb: 0,
  };
  w.monsters.set(m.id, m);
  return m;
}

// ───────────────────────── 플레이어 ─────────────────────────

/** profile: 저장해 둔 성장(레벨, 능력치, 장비, 금화, 깬 편). 없으면 새 인물. */
export function addPlayer(w: World, name: string, cls: ClassId, profile?: Profile): Player {
  const p: Player = {
    id: w.nextId++,
    name,
    cls,
    pos: { x: 0, y: 0 },
    facing: { x: 1, y: 0 },
    level: 1,
    exp: 0,
    statPoints: 0,
    base: { ...CLASSES[cls].base },
    hp: 0,
    mp: 0,
    maxHp: 0,
    maxMp: 0,
    atk: 0,
    def: 0,
    speed: 0,
    crit: 0,
    cd: [0, 0, 0],
    alive: true,
    respawn: 0,
    gold: 0,
    equip: {},
    bag: [],
    input: { ...NO_INPUT },
    cleared: 0,
  };
  if (profile) {
    p.level = profile.level;
    p.exp = profile.exp;
    p.statPoints = profile.statPoints;
    p.base = { ...profile.base };
    p.gold = profile.gold;
    p.cleared = profile.cleared;
    // 물건 번호는 이 세계의 번호로 다시 매긴다(겹치지 않게)
    for (const slot of Object.keys(profile.equip) as Slot[]) {
      const it = profile.equip[slot];
      if (it) p.equip[slot] = { ...it, id: w.nextId++ };
    }
    p.bag = profile.bag.slice(0, BAG_MAX).map((it) => ({ ...it, id: w.nextId++ }));
  }
  if (w.run) initRun(p);
  recompute(p);
  p.hp = p.maxHp;
  p.mp = p.maxMp;
  placeAtSpawn(w, p, w.players.size);
  if (w.run) {
    // 판이 한창이면 일행 곁에 선다
    const ally = [...w.players.values()].find((o) => o.alive);
    if (ally) p.pos = { ...ally.pos };
  }
  w.players.set(p.id, p);
  return p;
}

export function removePlayer(w: World, id: number): void {
  w.players.delete(id);
  if (w.run && w.players.size === 0) abortRun(w);
}

export function exportProfile(p: Player): Profile {
  return { level: p.level, exp: p.exp, statPoints: p.statPoints, base: { ...p.base }, gold: p.gold, equip: { ...p.equip }, bag: [...p.bag], cleared: p.cleared };
}

/** 포가 화로에서 벼리는 값과, 나오는 물건의 단계. 깬 편이 늘수록 좋은 것이 나오고 비싸진다. */
export const forgeTier = (cleared: number) => Math.min(10, cleared + 1);
export const forgeCost = (cleared: number) => 30 + 25 * forgeTier(cleared);
export const sellPrice = (it: { ilvl: number; rarity: number }) => 4 + Math.round(it.ilvl * 3 * (1 + it.rarity));

/** 금화를 내고 장비 하나를 벼린다(마을에서만). */
export function forgeItem(w: World, pid: number): boolean {
  const p = w.players.get(pid);
  if (!p || w.run || p.bag.length >= BAG_MAX) return false;
  const cost = forgeCost(p.cleared);
  if (p.gold < cost) return false;
  p.gold -= cost;
  const it = rollItem(w.rng, w.nextId++, forgeTier(p.cleared));
  p.bag.push(it);
  w.events.push({ e: 'loot', id: p.id, name: it.name });
  return true;
}

export function sellItem(w: World, pid: number, itemId: number): boolean {
  const p = w.players.get(pid);
  if (!p) return false;
  const i = p.bag.findIndex((it) => it.id === itemId);
  if (i < 0) return false;
  p.gold += sellPrice(p.bag[i]);
  p.bag.splice(i, 1);
  return true;
}

/** 능력치 공식. 기본 능력치 + 장비 -> 파생 능력치. */
export function recompute(p: Player): void {
  const s = { ...p.base };
  let atk = 0;
  let def = 0;
  for (const slot of ['weapon', 'armor', 'charm'] as Slot[]) {
    const it = p.equip[slot];
    if (!it) continue;
    atk += it.atk;
    def += it.def;
    for (const k of Object.keys(it.stats) as StatKey[]) s[k] += it.stats[k] ?? 0;
  }
  p.maxHp = 60 + s.vigor * 10 + p.level * 6;
  p.maxMp = 20 + s.mind * 6;
  p.atk = 4 + atk + s[CLASSES[p.cls].main] * 1.5;
  p.def = def + s.vigor * 0.4;
  p.speed = 4 + Math.min(2, s.agility * 0.03);
  p.crit = Math.min(0.5, 0.05 + s.agility * 0.005);
  if (p.run) {
    const m = runMods(p.run.passives);
    p.maxHp = Math.round(p.maxHp * m.hp);
    p.speed *= m.speed;
    p.crit = Math.min(0.8, p.crit + m.crit);
  }
  p.hp = Math.min(p.hp, p.maxHp);
  p.mp = Math.min(p.mp, p.maxMp);
}

export function equipItem(w: World, pid: number, itemId: number): boolean {
  const p = w.players.get(pid);
  if (!p) return false;
  const i = p.bag.findIndex((it) => it.id === itemId);
  if (i < 0) return false;
  const it = p.bag[i];
  const old = p.equip[it.slot];
  p.bag.splice(i, 1);
  if (old) p.bag.push(old);
  p.equip[it.slot] = it;
  recompute(p);
  return true;
}

export function spendStat(w: World, pid: number, key: StatKey): boolean {
  const p = w.players.get(pid);
  if (!p || p.statPoints <= 0) return false;
  p.statPoints--;
  p.base[key]++;
  recompute(p);
  return true;
}

export function gainExp(w: World, p: Player, amount: number): void {
  p.exp += amount;
  while (p.exp >= expNeed(p.level)) {
    p.exp -= expNeed(p.level);
    p.level++;
    p.statPoints += 2;
    const g = CLASSES[p.cls].growth;
    for (const k of Object.keys(g) as StatKey[]) p.base[k] += g[k];
    recompute(p);
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    w.events.push({ e: 'level', id: p.id, level: p.level });
  }
}

function stepPlayer(w: World, p: Player, dt: number): void {
  if (!p.alive) {
    p.respawn -= dt;
    if (p.respawn <= 0) {
      p.alive = true;
      p.hp = Math.round(p.maxHp * 0.5);
      p.mp = Math.round(p.maxMp * 0.5);
      placeAtSpawn(w, p, p.id);
    }
    return;
  }
  for (let i = 0; i < p.cd.length; i++) p.cd[i] = Math.max(0, p.cd[i] - dt);
  p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.01 * dt);
  p.mp = Math.min(p.maxMp, p.mp + (1 + p.base.mind * 0.08) * dt);

  const inp = p.input;
  const ml = Math.hypot(inp.mx, inp.my);
  if (ml > 0.01) {
    const k = (p.speed * dt) / Math.max(1, ml); // 입력 벡터 길이를 1 로 제한 (속도 조작 방지)
    moveCircle(w.map, p.pos, inp.mx * k, inp.my * k, PLAYER_R);
  }
  const al = Math.hypot(inp.ax, inp.ay);
  if (al > 0.01) p.facing = { x: inp.ax / al, y: inp.ay / al };

  if (!(inp.skill > 0 && tryAction(w, p, inp.skill)) && inp.attack) tryAction(w, p, 0);
}

/** 기본공격(슬롯 0)과 스킬(슬롯 1~2)의 공통 실행부. 재사용 시간, 영력 검사는 서버가 한다. */
function tryAction(w: World, p: Player, slot: number): boolean {
  const c = CLASSES[p.cls];
  const def: ActionDef | undefined = slot === 0 ? c.attack : SKILLS[c.skills[slot - 1]];
  if (!def || p.cd[slot] > 0 || p.mp < def.mp) return false;
  p.cd[slot] = def.cooldown;
  p.mp -= def.mp;
  const dir = p.facing;

  if (def.kind === 'arc') {
    const cosHalf = Math.cos((((def.arcDeg ?? 90) / 2) * Math.PI) / 180);
    for (const m of [...w.monsters.values()]) {
      const dx = m.pos.x - p.pos.x;
      const dy = m.pos.y - p.pos.y;
      const d = Math.hypot(dx, dy);
      if (d > def.range + MONSTERS[m.type].radius) continue;
      if (d > 0.001 && (dx * dir.x + dy * dir.y) / d < cosHalf) continue;
      if (!lineOfSight(w.map, p.pos, m.pos)) continue;
      hitMonster(w, m, p.atk, def.mult, p.crit, p.id);
    }
  } else if (def.kind === 'projectile') {
    const n = def.count ?? 1;
    const spread = ((def.spreadDeg ?? 0) * Math.PI) / 180;
    const base = Math.atan2(dir.y, dir.x);
    const speed = def.speed ?? 12;
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * spread;
      spawnProjectile(w, {
        owner: p.id,
        team: 0,
        pos: { ...p.pos },
        vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed },
        ttl: def.range / speed,
        atk: p.atk,
        mult: def.mult,
        crit: p.crit,
        pierce: def.pierce ?? 0,
        explode: def.explode ?? 0,
      });
    }
  } else if (def.kind === 'heal') {
    const amount = Math.round(p.atk * def.mult);
    for (const o of w.players.values()) {
      if (!o.alive || dist(o.pos, p.pos) > def.range) continue;
      o.hp = Math.min(o.maxHp, o.hp + amount);
      w.events.push({ e: 'heal', target: o.id, amount });
    }
  } else {
    // dash: 벽에 막힐 때까지 전진하며 스친 요괴를 한 번씩 벤다
    const hit = new Set<number>();
    for (let moved = 0; moved < def.range; moved += 0.2) {
      if (!moveCircle(w.map, p.pos, dir.x * 0.2, dir.y * 0.2, PLAYER_R)) break;
      for (const m of [...w.monsters.values()]) {
        if (hit.has(m.id) || dist(m.pos, p.pos) > 1.1 + MONSTERS[m.type].radius) continue;
        hit.add(m.id);
        hitMonster(w, m, p.atk, def.mult, p.crit, p.id);
      }
    }
  }
  return true;
}

// ───────────────────────── 전투 판정 ─────────────────────────

/** 피해 공식: (공격력 x 배수 x 0.9~1.1 - 방어력/2) x 치명타 1.5, 최소 1 */
function rollDamage(w: World, atk: number, mult: number, def: number, crit: boolean): number {
  const raw = atk * mult * (0.9 + w.rng.next() * 0.2) - def * 0.5;
  return Math.max(1, Math.round(raw * (crit ? 1.5 : 1)));
}

export function hitMonster(w: World, m: Monster, atk: number, mult: number, critChance: number, by: number): void {
  if (!w.monsters.has(m.id)) return;
  const crit = w.rng.chance(critChance);
  const amount = rollDamage(w, atk, mult, m.def, crit);
  m.hp -= amount;
  w.events.push({ e: 'hit', target: m.id, amount, crit });
  if (m.state === 'idle' || m.state === 'return') {
    m.state = 'chase';
    m.target = by;
  }
  if (m.hp <= 0) killMonster(w, m);
}

export function hitPlayer(w: World, p: Player, atk: number, mult: number): void {
  if (!p.alive) return;
  let amount = rollDamage(w, atk, mult, p.def, false);
  if (p.run) {
    // 판에서는 떼로 달라붙으므로, 한 번 맞으면 잠깐은 다시 맞지 않는다
    if (p.run.invuln > 0) return;
    p.run.invuln = 0.4;
    amount = Math.max(1, Math.round(amount * runMods(p.run.passives).armor));
  }
  p.hp -= amount;
  w.events.push({ e: 'hit', target: p.id, amount, crit: false });
  if (p.hp <= 0) {
    p.hp = 0;
    p.alive = false;
    p.respawn = p.run ? 12 : RESPAWN;
    w.stats.deaths++;
    w.events.push({ e: 'die', id: p.id });
  }
}

function killMonster(w: World, m: Monster): void {
  w.monsters.delete(m.id);
  w.stats.kills++;
  w.events.push({ e: 'die', id: m.id });
  if (w.run) return runKill(w, m);
  const d = MONSTERS[m.type];
  // 협동 친화: 근처의 살아있는 전원이 경험치를 온전히 받는다
  const exp = Math.round(d.exp * (1 + 0.1 * (tier(w) - 1)));
  for (const p of w.players.values()) if (p.alive && dist(p.pos, m.pos) <= SHARE_RANGE) gainExp(w, p, exp);

  const drop = (kind: Drop['kind'], amount: number, extra?: Partial<Drop>) => {
    const pos = { x: m.pos.x + (w.rng.next() - 0.5) * 0.8, y: m.pos.y + (w.rng.next() - 0.5) * 0.8 };
    if (isWall(w.map, Math.floor(pos.x), Math.floor(pos.y))) {
      pos.x = m.pos.x;
      pos.y = m.pos.y;
    }
    const id = w.nextId++;
    w.drops.set(id, { id, pos, kind, amount, ...extra });
  };
  if (w.rng.chance(0.6)) drop('gold', w.rng.int(3, 8) * tier(w));
  if (w.rng.chance(0.15)) drop('potion', 1);
  if (m.guardian || w.rng.chance(0.12)) drop('item', 1, { item: rollItem(w.rng, w.nextId++, tier(w), m.guardian ? 1 : 0) });
}

// ───────────────────────── 요괴 AI (상태 기계) ─────────────────────────
// idle(대기) -> chase(추적) -> windup(예비동작) -> 공격 -> chase ... / 너무 멀어지면 return(복귀)

function nearestPlayer(w: World, from: Vec, range: number, needSight: boolean): Player | undefined {
  let best: Player | undefined;
  let bestD = range;
  for (const p of w.players.values()) {
    if (!p.alive) continue;
    const d = dist(p.pos, from);
    if (d <= bestD && (!needSight || lineOfSight(w.map, from, p.pos))) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function steer(w: World, m: Monster, goal: Vec, speed: number, dt: number): void {
  const radius = MONSTERS[m.type].radius;
  let tx = goal.x;
  let ty = goal.y;
  if (lineOfSight(w.map, m.pos, goal)) {
    m.path.length = 0;
  } else {
    m.repath -= dt;
    if (m.repath <= 0 || m.path.length === 0) {
      m.path = findPath(w.map, m.pos, goal);
      m.repath = 0.5;
    }
    while (m.path.length && dist(m.pos, m.path[0]) < 0.3) m.path.shift();
    if (!m.path.length) return;
    tx = m.path[0].x;
    ty = m.path[0].y;
  }
  let dx = tx - m.pos.x;
  let dy = ty - m.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.01) return;
  dx /= d;
  dy /= d;
  // 서로 겹치지 않게 밀어내기
  for (const o of w.monsters.values()) {
    if (o === m) continue;
    const ox = m.pos.x - o.pos.x;
    const oy = m.pos.y - o.pos.y;
    const od = Math.hypot(ox, oy);
    if (od > 0.001 && od < radius + MONSTERS[o.type].radius) {
      dx += (ox / od) * 0.8;
      dy += (oy / od) * 0.8;
    }
  }
  const stepLen = Math.min(d, speed * dt);
  // 벽 충돌 반경은 통로(2칸 폭)를 지날 수 있게 제한
  moveCircle(w.map, m.pos, dx * stepLen, dy * stepLen, Math.min(radius, 0.45));
}

function stepMonster(w: World, m: Monster, dt: number): void {
  const d = MONSTERS[m.type];
  m.cd = Math.max(0, m.cd - dt);
  let target = w.players.get(m.target);
  if (target && !target.alive) target = undefined;

  if (m.state === 'idle') {
    if ((w.tick + m.id) % 4 !== 0) return; // 탐색은 4틱에 한 번(부하 분산)
    const p = nearestPlayer(w, m.pos, d.aggro, true);
    if (p) {
      m.state = 'chase';
      m.target = p.id;
    }
  } else if (m.state === 'chase') {
    if (!target) {
      target = nearestPlayer(w, m.pos, d.aggro * 1.5, false);
      if (!target) {
        m.state = 'return';
        return;
      }
      m.target = target.id;
    }
    const td = dist(m.pos, target.pos);
    if (dist(m.pos, m.home) > LEASH && td > d.aggro) {
      m.state = 'return';
      return;
    }
    const reach = d.range + d.radius;
    const sight = lineOfSight(w.map, m.pos, target.pos);
    if (td <= reach && sight && m.cd <= 0) {
      m.state = 'windup';
      m.timer = d.windup;
    } else if (td > reach * 0.8 || !sight) {
      steer(w, m, target.pos, d.speed, dt);
    }
  } else if (m.state === 'windup') {
    m.timer -= dt;
    if (m.timer > 0) return;
    m.cd = d.cooldown;
    m.state = 'chase';
    if (!target) return;
    const dx = target.pos.x - m.pos.x;
    const dy = target.pos.y - m.pos.y;
    const td = Math.hypot(dx, dy) || 1;
    if (d.shot) {
      spawnProjectile(w, {
        owner: m.id,
        team: 1,
        pos: { ...m.pos },
        vel: { x: (dx / td) * d.shot, y: (dy / td) * d.shot },
        ttl: (d.range + 3) / d.shot,
        atk: m.atk,
        mult: 1,
        crit: 0,
        pierce: 0,
        explode: 0,
      });
    } else if (td <= d.range + d.radius + 0.5) {
      hitPlayer(w, target, m.atk, 1); // 예비동작 동안 범위 밖으로 나가면 빗나간다
    }
  } else {
    steer(w, m, m.home, d.speed * 1.5, dt);
    m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.2 * dt);
    if (dist(m.pos, m.home) < 0.6) m.state = 'idle';
  }
}

// ───────────────────────── 투사체 / 전리품 / 출구 ─────────────────────────

export function spawnProjectile(w: World, init: Omit<Projectile, 'id' | 'hit'>): void {
  const id = w.nextId++;
  w.projectiles.set(id, { ...init, id, hit: [] });
}

function explode(w: World, pr: Projectile): void {
  for (const m of [...w.monsters.values()]) {
    if (dist(m.pos, pr.pos) <= pr.explode + MONSTERS[m.type].radius) hitMonster(w, m, pr.atk, pr.mult, pr.crit, pr.owner);
  }
}

export function stepProjectile(w: World, pr: Projectile, dt: number): void {
  const end = (boom: boolean) => {
    if (boom && pr.explode > 0) explode(w, pr);
    w.projectiles.delete(pr.id);
  };
  // 빠른 탄이 얇은 대상을 건너뛰지 않게 잘게 나눠 전진
  const n = Math.max(1, Math.ceil((Math.hypot(pr.vel.x, pr.vel.y) * dt) / 0.25));
  for (let i = 0; i < n; i++) {
    pr.pos.x += (pr.vel.x * dt) / n;
    pr.pos.y += (pr.vel.y * dt) / n;
    if (isWall(w.map, Math.floor(pr.pos.x), Math.floor(pr.pos.y))) return end(true);
    if (pr.team === 0) {
      for (const m of [...w.monsters.values()]) {
        if (pr.hit.includes(m.id) || dist(m.pos, pr.pos) > 0.2 + MONSTERS[m.type].radius) continue;
        if (pr.explode > 0) return end(true);
        pr.hit.push(m.id);
        hitMonster(w, m, pr.atk, pr.mult, pr.crit, pr.owner);
        if (--pr.pierce < 0) return end(false);
      }
    } else {
      for (const p of w.players.values()) {
        if (!p.alive || dist(p.pos, pr.pos) > 0.2 + PLAYER_R) continue;
        hitPlayer(w, p, pr.atk, pr.mult);
        return end(false);
      }
    }
  }
  pr.ttl -= dt;
  if (pr.ttl <= 0) end(true);
}

function stepDrops(w: World): void {
  for (const dr of w.drops.values()) {
    for (const p of w.players.values()) {
      if (!p.alive || dist(p.pos, dr.pos) > PICKUP_RANGE) continue;
      if (dr.kind === 'gold') p.gold += dr.amount;
      else if (dr.kind === 'potion') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35);
      else if (dr.item) {
        if (p.bag.length >= BAG_MAX) continue;
        p.bag.push(dr.item);
        w.events.push({ e: 'loot', id: p.id, name: dr.item.name });
      }
      w.drops.delete(dr.id);
      break;
    }
  }
}

export function exitOpen(w: World): boolean {
  for (const m of w.monsters.values()) if (m.guardian) return false;
  return true;
}

/** 수문장 처치 + 살아있는 전원이 출구에 모이면 다음 층 */
function checkExit(w: World): void {
  if (w.saga || !exitOpen(w)) return;
  let alive = 0;
  for (const p of w.players.values()) {
    if (!p.alive) continue;
    alive++;
    if (dist(p.pos, w.map.exit) > EXIT_RANGE) return;
  }
  if (alive > 0) loadFloor(w, w.floor + 1);
}

// ───────────────────────── 틱 ─────────────────────────

export function step(w: World, dt: number): void {
  w.tick++;
  if (w.run) return stepRun(w, dt);
  for (const p of w.players.values()) stepPlayer(w, p, dt);
  for (const m of w.monsters.values()) stepMonster(w, m, dt);
  for (const pr of w.projectiles.values()) stepProjectile(w, pr, dt);
  stepDrops(w);
  checkExit(w);
}

// ───────────────────────── 스냅샷 (클라이언트로 보내는 상태) ─────────────────────────

const r2 = (v: number) => Math.round(v * 100) / 100;

/** 모두에게 보이는 상태 */
export function snapshot(w: World) {
  return {
    tick: w.tick,
    floor: w.floor,
    open: exitOpen(w),
    saga: w.saga,
    run: w.run
      ? {
          stage: w.run.stage,
          time: Math.round(w.run.time * 10) / 10,
          duration: STAGES[w.run.stage].duration,
          boss: w.run.bossOut,
          wait: w.run.pause > 0 ? Math.ceil(PICK_TIMEOUT - w.run.pause) : 0, // 누군가 고르는 중이면 남은 초
        }
      : null,
    players: [...w.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      cls: p.cls,
      x: r2(p.pos.x),
      y: r2(p.pos.y),
      fx: r2(p.facing.x),
      fy: r2(p.facing.y),
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      mp: Math.round(p.mp),
      maxMp: p.maxMp,
      level: p.level,
      alive: p.alive,
      rl: p.run?.level ?? 0, // 판 안 레벨
      cleared: p.cleared,
    })),
    monsters: [...w.monsters.values()].map((m) => ({
      id: m.id,
      type: m.type,
      x: r2(m.pos.x),
      y: r2(m.pos.y),
      hp: m.hp,
      maxHp: m.maxHp,
      state: m.state,
      elite: m.guardian,
    })),
    projectiles: [
      ...[...w.projectiles.values()].map((p) => ({ id: p.id, team: p.team as number, x: r2(p.pos.x), y: r2(p.pos.y) })),
      ...(w.run ? [...w.players.values()].flatMap((p) => orbPositions(w, p).map((o, i) => ({ id: 900000 + p.id * 16 + i, team: 0, x: r2(o.x), y: r2(o.y) }))) : []),
    ],
    drops: [...w.drops.values()].map((d) => ({ id: d.id, kind: d.kind, x: r2(d.pos.x), y: r2(d.pos.y) })),
  };
}

/** 본인에게만 보내는 상태 */
export function privateView(p: Player) {
  return {
    exp: p.exp,
    need: expNeed(p.level),
    statPoints: p.statPoints,
    gold: p.gold,
    base: p.base,
    atk: r2(p.atk),
    def: r2(p.def),
    cd: p.cd.map(r2),
    equip: p.equip,
    bag: p.bag,
    cleared: p.cleared,
    forge: forgeCost(p.cleared),
    run: p.run
      ? {
          level: p.run.level,
          exp: Math.round(p.run.exp),
          need: runNeed(p.run.level),
          weapons: p.run.weapons.map((ws) => ({ id: ws.id, lv: ws.lv })),
          passives: p.run.passives,
          choices: p.run.choices,
          rerolls: p.run.rerolls,
          gold: p.run.gold,
          kills: p.run.kills,
        }
      : null,
  };
}

export type Snapshot = ReturnType<typeof snapshot>;
export type PrivateView = ReturnType<typeof privateView>;
