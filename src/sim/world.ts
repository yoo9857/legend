import { Rng } from '../shared/rng.ts';
import { CLASSES, MONSTERS, RULES, rollItem } from '../data/content.ts';
import { VILLAGE_FLOOR, buildFloorMap, isWall, moveCircle } from './map.ts';
import type { GameMap } from './map.ts';
import type { ClassId, Drop, GameEvent, Input, Monster, Player, Profile, Projectile, Slot, StatKey, Vec } from './types.ts';
import { STAGES, runMods, runNeed } from '../data/saga.ts';
import { TREE, learnBlock, treeEarned, treeSpent } from '../data/tree.ts';
import { abortRun, initRun, orbLook, orbPositions, runKill, stepRun } from './run.ts';
import type { Run } from './run.ts';

export const PLAYER_R = 0.35;
export const BAG_MAX = RULES.bag_max;
export const PICK_TIMEOUT = RULES.pick_timeout;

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
  events: GameEvent[];
  stats: { kills: number; deaths: number };
  allStages: boolean;
  run: Run | undefined;
};

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const expNeed = (level: number) => Math.floor(RULES.exp_need_base * Math.pow(level, RULES.exp_need_power));
export const NO_INPUT: Input = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, skill: 0 };

export function createWorld(seed: number): World {
  return {
    allStages: false,
    run: undefined,
    seed,
    floor: VILLAGE_FLOOR,
    tick: 0,
    map: buildFloorMap(seed, VILLAGE_FLOOR),
    rng: new Rng(seed),
    nextId: 1,
    players: new Map(),
    monsters: new Map(),
    projectiles: new Map(),
    drops: new Map(),
    events: [],
    stats: { kills: 0, deaths: 0 },
  };
}

export function loadFloor(w: World, floor: number): void {
  w.floor = floor;
  w.map = buildFloorMap(w.seed, floor);
  w.monsters.clear();
  w.projectiles.clear();
  w.drops.clear();
  let i = 0;
  for (const p of w.players.values()) placeAtSpawn(w, p, i++);
  w.events.push({ e: 'floor', floor });
}

function placeAtSpawn(w: World, p: Player, index: number): void {
  const a = index * 2.4;
  p.pos = { x: w.map.spawn.x + Math.cos(a) * 1.2, y: w.map.spawn.y + Math.sin(a) * 1.2 };
}

export function spawnMonster(w: World, type: string, pos: Vec, guardian: boolean): Monster {
  const d = MONSTERS[type];
  const party = Math.max(1, w.players.size);
  const stage = w.run?.stage ?? 1;
  const st = STAGES[stage];
  const time = w.run?.time ?? 0;
  const hp = Math.round(d.hp * st.hp * (1 + RULES.time_hp_ramp * Math.min(1, time / st.duration)) * (1 + RULES.party_hp * (party - 1)));
  const m: Monster = {
    id: w.nextId++,
    type,
    pos: { ...pos },
    home: { ...pos },
    hp,
    maxHp: hp,
    atk: d.atk * st.atk,
    def: d.def * (1 + 0.5 * (stage - 1)),
    state: 'chase',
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
    tree: {},
  };
  if (profile) {
    p.level = profile.level;
    p.exp = profile.exp;
    p.statPoints = profile.statPoints;
    p.base = { ...profile.base };
    p.gold = profile.gold;
    p.cleared = profile.cleared;
    p.tree = sanitizeTree(profile.tree ?? {}, profile.level, profile.cleared);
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
  return { level: p.level, exp: p.exp, statPoints: p.statPoints, base: { ...p.base }, gold: p.gold, equip: { ...p.equip }, bag: [...p.bag], cleared: p.cleared, tree: { ...p.tree } };
}

function sanitizeTree(saved: Record<string, number>, level: number, cleared: number): Record<string, number> {
  const tree: Record<string, number> = {};
  for (const [id, rank] of Object.entries(saved)) if (TREE[id] && Number.isInteger(rank) && rank > 0) tree[id] = Math.min(rank, TREE[id].max);
  return treeSpent(tree) <= treeEarned(level, cleared) ? tree : {};
}

export const treePoints = (p: Player) => treeEarned(p.level, p.cleared) - treeSpent(p.tree);

export function learnNode(w: World, pid: number, id: string): boolean {
  const p = w.players.get(pid);
  if (!p || !TREE[id] || learnBlock(id, p.tree, treePoints(p), p.cleared, !!w.run) !== '') return false;
  p.tree[id] = (p.tree[id] ?? 0) + 1;
  return true;
}

export function resetTree(w: World, pid: number): boolean {
  const p = w.players.get(pid);
  if (!p || w.run || treeSpent(p.tree) === 0) return false;
  p.tree = {};
  return true;
}

export const forgeTier = (cleared: number) => Math.min(10, cleared + 1);
export const forgeCost = (cleared: number) => RULES.forge_base + RULES.forge_per_tier * forgeTier(cleared);
export const sellPrice = (it: { ilvl: number; rarity: number }) => RULES.sell_base + Math.round(it.ilvl * RULES.sell_per_ilvl * (1 + it.rarity));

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
  p.maxHp = RULES.hp_base + s.vigor * RULES.hp_per_vigor + p.level * RULES.hp_per_level;
  p.maxMp = RULES.mp_base + s.mind * RULES.mp_per_mind;
  p.atk = RULES.atk_base + atk + s[CLASSES[p.cls].main] * RULES.atk_per_main;
  p.def = def + s.vigor * RULES.def_per_vigor;
  p.speed = RULES.speed_base + Math.min(RULES.speed_bonus_max, s.agility * RULES.speed_per_agility);
  p.crit = Math.min(RULES.crit_max, RULES.crit_base + s.agility * RULES.crit_per_agility);
  if (p.run) {
    const m = runMods(p.run);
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
    p.statPoints += RULES.stat_points_per_level;
    const g = CLASSES[p.cls].growth;
    for (const k of Object.keys(g) as StatKey[]) p.base[k] += g[k];
    recompute(p);
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    w.events.push({ e: 'level', id: p.id, level: p.level });
  }
}

function walkInVillage(w: World, p: Player, dt: number): void {
  p.alive = true;
  p.hp = p.maxHp;
  p.mp = p.maxMp;

  const inp = p.input;
  const ml = Math.hypot(inp.mx, inp.my);
  if (ml > 0.01) {
    const k = (p.speed * dt) / Math.max(1, ml);
    moveCircle(w.map, p.pos, inp.mx * k, inp.my * k, PLAYER_R);
  }
  if (ml > 0.01) p.facing = { x: inp.mx / ml, y: inp.my / ml };
}

function rollDamage(w: World, atk: number, mult: number, def: number, crit: boolean): number {
  const raw = atk * mult * (0.9 + w.rng.next() * 0.2) - def * 0.5;
  return Math.max(1, Math.round(raw * (crit ? RULES.crit_mult : 1)));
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
    if (p.run.invuln > 0) return;
    p.run.invuln = RULES.hit_invuln;
    amount = Math.max(1, Math.round(amount * runMods(p.run).armor));
  }
  p.hp -= amount;
  w.events.push({ e: 'hit', target: p.id, amount, crit: false });
  if (p.hp <= 0 && p.run && p.run.revives > 0) {
    p.run.revives--;
    p.run.invuln = 2;
    p.hp = Math.round(p.maxHp * 0.5);
    w.events.push({ e: 'fx', k: 'ring', x: p.pos.x, y: p.pos.y, r: 3, c: 2, w: 'revive' });
    w.events.push({ e: 'heal', target: p.id, amount: p.hp });
    return;
  }
  if (p.hp <= 0) {
    p.hp = 0;
    p.alive = false;
    p.respawn = RULES.run_respawn;
    w.stats.deaths++;
    w.events.push({ e: 'die', id: p.id });
  }
}

function killMonster(w: World, m: Monster): void {
  w.monsters.delete(m.id);
  w.stats.kills++;
  w.events.push({ e: 'die', id: m.id });
  runKill(w, m);
}

export function spawnProjectile(w: World, init: Omit<Projectile, 'id' | 'hit' | 'look'> & { look?: string }): void {
  const id = w.nextId++;
  w.projectiles.set(id, { look: init.team === 0 ? 'shot' : 'foe', ...init, id, hit: [] });
}

export function blast(w: World, at: Vec, r: number, atk: number, mult: number, crit: number, by: number, look: string, c: number): void {
  w.events.push({ e: 'fx', k: 'boom', x: at.x, y: at.y, r, c, w: look });
  for (const m of [...w.monsters.values()]) {
    if (dist(m.pos, at) <= r + MONSTERS[m.type].radius) hitMonster(w, m, atk, mult, crit, by);
  }
}

export function stepProjectile(w: World, pr: Projectile, dt: number): void {
  const end = (boom: boolean) => {
    if (boom && pr.explode > 0) blast(w, pr.pos, pr.explode, pr.atk, pr.mult, pr.crit, pr.owner, pr.look, 2);
    w.projectiles.delete(pr.id);
  };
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

export function step(w: World, dt: number): void {
  w.tick++;
  if (w.run) return stepRun(w, dt);
  for (const p of w.players.values()) walkInVillage(w, p, dt);
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function snapshot(w: World) {
  return {
    tick: w.tick,
    floor: w.floor,
    run: w.run
      ? {
          stage: w.run.stage,
          time: Math.round(w.run.time * 10) / 10,
          duration: STAGES[w.run.stage].duration,
          boss: w.run.bossOut,
          wait: w.run.pause > 0 ? Math.ceil(PICK_TIMEOUT - w.run.pause) : 0,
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
      rl: p.run?.level ?? 0,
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
      ...[...w.projectiles.values()].map((p) => ({ id: p.id, team: p.team as number, x: r2(p.pos.x), y: r2(p.pos.y), k: p.look })),
      ...(w.run ? [...w.players.values()].flatMap((p) => orbPositions(w, p).map((o, i) => ({ id: 900000 + p.id * 16 + i, team: 0, x: r2(o.x), y: r2(o.y), k: orbLook(p) }))) : []),
    ],
    drops: [...w.drops.values()].map((d) => ({ id: d.id, kind: d.kind, x: r2(d.pos.x), y: r2(d.pos.y) })),
  };
}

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
    tree: p.tree,
    points: treePoints(p),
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
          revives: p.run.revives,
          gold: p.run.gold,
          kills: p.run.kills,
        }
      : null,
  };
}

export type Snapshot = ReturnType<typeof snapshot>;
export type PrivateView = ReturnType<typeof privateView>;
