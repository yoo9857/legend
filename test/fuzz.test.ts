import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PASSIVE_MAX, PASSIVE_SLOTS, STAGES, STAGE_FLOOR, WEAPONS, WEAPON_MAX, WEAPON_SLOTS } from '../src/data/saga.ts';
import { TREE, treeEarned, treeSpent } from '../src/data/tree.ts';
import { PROTOCOL } from '../src/net/protocol.ts';
import { GameServer } from '../src/net/server.ts';
import { memoryStore } from '../src/net/store.ts';
import { loopbackPair } from '../src/net/transport.ts';
import type { Conn } from '../src/net/transport.ts';
import { Rng } from '../src/shared/rng.ts';
import { isWall } from '../src/sim/map.ts';
import { BAG_MAX, snapshot } from '../src/sim/world.ts';
import type { World } from '../src/sim/world.ts';

const WILD = [0, 1, -1, 0.5, 9999, -9999, 1e308, NaN, Infinity, 'x', null, undefined, true, {}, []];

function randomMessage(rng: Rng, seq: number): unknown {
  const wild = () => rng.pick(WILD);
  const dir = () => (rng.chance(0.9) ? rng.next() * 2 - 1 : wild());
  const r = rng.next();
  if (r < 0.8) return { t: 'input', seq, mx: dir(), my: dir(), ax: dir(), ay: dir(), attack: rng.chance(0.5), skill: rng.chance(0.9) ? rng.int(0, 2) : wild() };
  if (r < 0.88) return { t: 'pick', i: rng.chance(0.85) ? rng.int(0, 2) : wild() };
  if (r < 0.89) return { t: 'reroll' };
  if (r < 0.9) return rng.chance(0.9) ? { t: 'learn', node: rng.pick([...Object.keys(TREE), 'nope', 7]) } : { t: 'reset' };
  if (r < 0.92) return { t: 'start', stage: rng.chance(0.85) ? rng.int(-1, 12) : wild() };
  if (r < 0.94) return { t: 'forge' };
  if (r < 0.96) return { t: rng.pick(['sell', 'equip']), item: rng.chance(0.8) ? rng.int(1, 400) : wild() };
  if (r < 0.975) return { t: 'stat', key: rng.pick(['might', 'vigor', 'mind', 'agility', 'luck', 7]) };
  if (r < 0.978) return { t: 'leave' };
  if (r < 0.985) return { t: 'recall' };
  return rng.pick([null, 'garbage', 42, [], { t: 'hello', v: PROTOCOL, name: 'again', cls: 'blade' }, { t: 'nope' }, { t: 'input' }]);
}

function invariants(w: World, where: string): void {
  const finite = (v: number, what: string) => assert.ok(Number.isFinite(v), `${where}: ${what} = ${v}`);
  const open = (x: number, y: number, what: string) => assert.ok(!isWall(w.map, Math.floor(x), Math.floor(y)), `${where}: ${what} 가 막힌 칸 (${x}, ${y})`);
  if (w.run) {
    assert.equal(w.floor, STAGE_FLOOR + w.run.stage, `${where}: 판과 맵이 어긋남`);
    assert.ok(STAGES[w.run.stage], `${where}: 없는 편 ${w.run.stage}`);
    finite(w.run.time, '판 시간');
  } else {
    assert.equal(w.floor, 0, `${where}: 판이 아닌데 마을이 아님`);
    assert.equal(w.monsters.size, 0, `${where}: 마을에 요괴`);
  }
  const ids = new Set<number>();
  for (const p of w.players.values()) {
    finite(p.pos.x, '위치');
    finite(p.pos.y, '위치');
    open(p.pos.x, p.pos.y, p.name);
    for (const [k, v] of Object.entries({ hp: p.hp, maxHp: p.maxHp, atk: p.atk, def: p.def, speed: p.speed, gold: p.gold, exp: p.exp })) finite(v, k);
    assert.ok(p.hp >= 0 && p.hp <= p.maxHp + 1e-6, `${where}: 체력 ${p.hp} / ${p.maxHp}`);
    assert.ok(p.alive ? p.hp > 0 : p.hp === 0, `${where}: 살아 있음과 체력이 어긋남`);
    assert.ok(p.gold >= 0 && p.statPoints >= 0 && p.level >= 1 && p.speed < 12, `${where}: 금화 ${p.gold} 점수 ${p.statPoints} 속도 ${p.speed}`);
    assert.ok(p.bag.length <= BAG_MAX, `${where}: 가방 ${p.bag.length}`);
    assert.ok(p.cleared >= 0 && p.cleared <= 10);
    assert.ok(treeSpent(p.tree) <= treeEarned(p.level, p.cleared), `${where}: 수련점을 번 것보다 많이 씀`);
    for (const [id, rank] of Object.entries(p.tree)) {
      assert.ok(TREE[id] && rank >= 1 && rank <= TREE[id].max, `${where}: 경지 ${id} ${rank}`);
      assert.ok(TREE[id].req.length === 0 || TREE[id].req.some((q) => p.tree[q] > 0), `${where}: 앞 경지 없이 ${id}`);
    }
    for (const it of [...p.bag, ...Object.values(p.equip)]) {
      assert.ok(!ids.has(it.id), `${where}: 물건 번호 ${it.id} 가 겹침`);
      ids.add(it.id);
    }
    assert.equal(!!p.run, !!w.run, `${where}: 판 상태가 일행과 어긋남`);
    if (p.run) {
      assert.ok(p.run.weapons.length >= 1 && p.run.weapons.length <= WEAPON_SLOTS + p.run.tree.slots);
      for (const ws of p.run.weapons) assert.ok(WEAPONS[ws.id] && ws.lv >= 1 && ws.lv <= (WEAPONS[ws.id].evolved ? 1 : WEAPON_MAX), `${where}: 무공 ${ws.id} ${ws.lv}단`);
      assert.equal(new Set(p.run.weapons.map((ws) => ws.id)).size, p.run.weapons.length, `${where}: 같은 무공이 둘`);
      assert.ok(Object.keys(p.run.passives).length <= PASSIVE_SLOTS);
      for (const lv of Object.values(p.run.passives)) assert.ok(lv >= 1 && lv <= PASSIVE_MAX);
      assert.ok(p.run.choices.length <= 3 && p.run.queued >= 0 && p.run.rerolls >= 0);
      for (const id of p.run.choices) assert.ok(/^[wpex]:/.test(id), `${where}: 모르는 선택지 ${id}`);
    }
  }
  for (const m of w.monsters.values()) {
    finite(m.pos.x, '요괴 위치');
    finite(m.pos.y, '요괴 위치');
    open(m.pos.x, m.pos.y, m.type);
    assert.ok(m.hp > 0 && m.hp <= m.maxHp, `${where}: 요괴 체력 ${m.hp} / ${m.maxHp}`);
  }
  assert.ok(w.monsters.size <= 700 && w.drops.size <= 600 && w.projectiles.size <= 1500, `${where}: 넘침 요괴 ${w.monsters.size} 전리품 ${w.drops.size} 탄 ${w.projectiles.size}`);
  const snap = snapshot(w);
  assert.ok(!JSON.stringify([snap.players, snap.monsters, snap.projectiles, snap.drops]).includes('null'), `${where}: 보내는 상태에 숫자가 아닌 값`);
}

test('퍼징: 마구잡이 조작과 메시지를 쏟아부어도 세계의 불변식이 깨지지 않는다', () => {
  let kills = 0;
  let inRun = 0;
  for (let seed = 1; seed <= 14; seed++) {
    const rng = new Rng(seed * 7919);
    const server = new GameServer(seed, 0, { saga: true, store: memoryStore() });
    const conns: Conn[] = [];
    const count = rng.int(1, 4);
    for (let i = 0; i < count; i++) {
      const [a, b] = loopbackPair();
      server.accept(a);
      b.onMessage(() => {});
      b.send({ t: 'hello', v: PROTOCOL, name: `f${i}`, cls: rng.pick(['blade', 'archer', 'mystic']) });
      conns.push(b);
    }
    for (const p of server.world.players.values()) {
      p.cleared = rng.int(0, 10);
      p.gold = rng.int(0, 3000);
      p.level = rng.int(1, 30);
    }
    let seq = 0;
    for (let t = 1; t <= 2600; t++) {
      for (const c of conns) c.send(randomMessage(rng, ++seq));
      if (rng.chance(0.25)) for (const c of conns) c.send({ t: 'start', stage: rng.int(1, 10) });
      server.tick();
      if (server.world.run) inRun++;
      if (t % 13 === 0 || t < 5) invariants(server.world, `시드 ${seed} 틱 ${t}`);
    }
    kills += server.world.stats.kills;
    conns[0].close();
    assert.equal(server.playerCount, count - 1);
    if (count > 1) {
      server.tick();
      invariants(server.world, `시드 ${seed} 나간 뒤`);
    }
  }
  assert.ok(inRun > 10000 && kills > 200, `판 안 틱 ${inRun}, 처치 ${kills}`);
});

test('퍼징: 같은 시드의 마구잡이 판은 두 번 돌려도 같은 결과다', () => {
  const play = (seed: number) => {
    const rng = new Rng(seed);
    const server = new GameServer(seed, 0, { saga: true });
    const [a, b] = loopbackPair();
    server.accept(a);
    b.onMessage(() => {});
    b.send({ t: 'hello', v: PROTOCOL, name: 'd', cls: 'mystic' });
    for (let t = 1; t <= 1500; t++) {
      b.send(randomMessage(rng, t));
      if (t % 50 === 1) b.send({ t: 'start', stage: 1 });
      server.tick();
    }
    return JSON.stringify(snapshot(server.world));
  };
  for (const seed of [3, 11, 29]) assert.equal(play(seed), play(seed), `시드 ${seed}`);
});
