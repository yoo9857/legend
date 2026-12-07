import { CLASSES, MONSTERS, itemScore } from '../data/content.ts';
import { WEAPONS } from '../data/saga.ts';
import { learnBlock } from '../data/tree.ts';
import type { GameClient } from '../net/client.ts';
import { findPath, lineOfSight } from '../sim/map.ts';
import type { Input, Vec } from '../sim/types.ts';
import { BAG_MAX } from '../sim/world.ts';

const TREE_ORDER = ['gam', 'c2', 'b2', 'a2', 'c3', 'b3', 'a3', 'c4', 's2', 'a4', 's1', 'seal', 'b4', 'd2', 'd3', 'd4'];
const IDLE: Input = { mx: 0, my: 0, ax: 0, ay: 0, attack: false, skill: 0 };
const memory = new WeakMap<GameClient, { target: number }>();
const picked = new WeakMap<GameClient, string>();

function runThink(c: GameClient, me: { x: number; y: number; hp: number; maxHp: number; cls: string }): Input {
  const s = c.snap;
  const map = c.map;
  const run = c.you?.run;
  if (!s || !map || !run) return IDLE;
  if (run.choices.length > 0) {
    const sig = `${run.level}:${run.choices.join()}`;
    if (picked.get(c) !== sig) {
      picked.set(c, sig);
      const rank = (id: string) => (id.startsWith('e:') ? 4 : run.weapons.some((w) => 'w:' + w.id === id) ? 3 : id.startsWith('p:') && id.slice(2) in run.passives ? 2 : run.weapons.some((w) => 'p:' + WEAPONS[w.id].evolve?.with === id) ? 1 : 0);
      let best = 0;
      run.choices.forEach((id, i) => {
        if (rank(id) > rank(run.choices[best])) best = i;
      });
      c.pick(best);
    }
    return IDLE;
  }
  const cx = map.w / 2;
  const cy = map.h / 2;
  const rx = me.x - cx;
  const ry = me.y - cy;
  const rd = Math.hypot(rx, ry) || 1;
  let mx = -ry / rd + (rx / rd) * (10 - rd) * 0.25;
  let my = rx / rd + (ry / rd) * (10 - rd) * 0.25;
  let crowd = 0;
  const reach = me.cls === 'blade' ? 1.7 : 6;
  for (const m of s.monsters) {
    const dx = me.x - m.x;
    const dy = me.y - m.y;
    const d = Math.hypot(dx, dy);
    if (m.elite && MONSTERS[m.type].patterns && m.state !== 'windup' && d > reach && d < 30) {
      mx -= (dx / d) * 1.6;
      my -= (dy / d) * 1.6;
      continue;
    }
    if (d > 4.5 || d < 0.01) continue;
    const push = (m.state === 'windup' ? 3 : 1.2) / (d * d);
    mx += (dx / d) * push;
    my += (dy / d) * push;
    if (d < 1.6) crowd++;
  }
  let gem: { x: number; y: number } | undefined;
  let near = 5;
  for (const dr of s.drops) {
    const d = Math.hypot(dr.x - me.x, dr.y - me.y);
    if (d < near) {
      near = d;
      gem = dr;
    }
  }
  if (gem && crowd === 0) {
    mx += ((gem.x - me.x) / (near || 1)) * 0.9;
    my += ((gem.y - me.y) / (near || 1)) * 0.9;
  }
  const ml = Math.hypot(mx, my) || 1;
  return { mx: mx / ml, my: my / ml, ax: mx / ml, ay: my / ml, attack: false, skill: crowd >= 3 || me.hp < me.maxHp * 0.3 ? 2 : 0 };
}

export function botThink(c: GameClient): Input {
  const s = c.snap;
  const map = c.map;
  const you = c.you;
  if (!s || !map || !you) return IDLE;
  const me = s.players.find((p) => p.id === c.id);
  if (!me) return IDLE;
  if (!me.alive) return s.run ? runThink(c, me) : IDLE;

  if (you.statPoints > 0) c.spend(CLASSES[me.cls].main);
  for (const it of you.bag) {
    const cur = you.equip[it.slot];
    if (!cur || itemScore(it) > itemScore(cur)) {
      c.equip(it.id);
      break;
    }
  }

  if (s.run) return runThink(c, me);
  if (s.saga) {
    if (you.points > 0) {
      const next = TREE_ORDER.find((id) => learnBlock(id, you.tree, you.points, you.cleared, false) === '');
      if (next) c.learn(next);
    }
    if (you.gold >= you.forge && you.bag.length < BAG_MAX - 2) c.forge();
    else if (you.bag.length >= BAG_MAX - 2) c.sell(you.bag[0].id);
    return IDLE;
  }

  const ranged = me.cls !== 'blade';
  const toward = (wp: Vec): Input => {
    const d = Math.hypot(wp.x - me.x, wp.y - me.y) || 1;
    const dx = (wp.x - me.x) / d;
    const dy = (wp.y - me.y) / d;
    return { mx: dx, my: dy, ax: dx, ay: dy, attack: false, skill: 0 };
  };
  const firstStep = (path: Vec[]) => path.find((p) => Math.hypot(p.x - me.x, p.y - me.y) > 0.35);

  const mem = memory.get(c) ?? { target: 0 };
  memory.set(c, mem);
  const all = s.monsters.map((m) => ({ m, d: Math.hypot(m.x - me.x, m.y - me.y) }));
  const nearby = all
    .filter((e) => e.d < 12)
    .sort((a, b) => a.d - b.d || a.m.id - b.m.id)
    .slice(0, 3);
  let target: Vec | undefined;
  let best = 0;
  const visible = nearby.find((e) => lineOfSight(map, me, e.m));
  if (visible) {
    mem.target = visible.m.id;
    target = visible.m;
    best = visible.d;
  } else {
    const chase = (goal: Vec, limit: number) => {
      const path = findPath(map, me, goal);
      return path.length > 0 && path.length <= limit ? firstStep(path) : undefined;
    };
    const committed = all.find((e) => e.m.id === mem.target);
    let wp = committed && chase(committed.m, 40);
    if (!wp) {
      mem.target = 0;
      for (const e of nearby) {
        wp = chase(e.m, 16);
        if (wp) {
          mem.target = e.m.id;
          break;
        }
      }
    }
    if (wp) return toward(wp);
  }

  if (target) {
    const d = best || 1;
    const ax = (target.x - me.x) / d;
    const ay = (target.y - me.y) / d;
    let mx = 0;
    let my = 0;
    if (d > (ranged ? 6 : 1.2)) {
      mx = ax;
      my = ay;
    } else if (ranged && d < 3) {
      mx = -ax;
      my = -ay;
    }
    let skill = 0;
    if (me.cls === 'mystic' && me.hp < me.maxHp * 0.5 && you.cd[2] <= 0) skill = 2;
    else if (you.cd[1] <= 0 && d <= (ranged ? 8 : 2)) skill = 1;
    else if (me.cls === 'blade' && you.cd[2] <= 0 && d > 2.5 && d < 5) skill = 2;
    return { mx, my, ax, ay, attack: d <= (ranged ? 8.5 : 1.8), skill };
  }

  let drop: Vec | undefined;
  let near = 8;
  const bagFull = you.bag.length >= BAG_MAX;
  for (const dr of s.drops) {
    if (bagFull && dr.kind === 'item') continue;
    const d = Math.hypot(dr.x - me.x, dr.y - me.y);
    if (d < near) {
      near = d;
      drop = dr;
    }
  }
  let path = drop ? findPath(map, me, drop) : [];
  if (path.length === 0 || path.length > 12) path = findPath(map, me, map.exit);
  const wp = firstStep(path);
  return wp ? toward(wp) : IDLE;
}
