import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botThink } from '../src/bot/brain.ts';
import { GameClient } from '../src/net/client.ts';
import { DT, MAX_PLAYERS, parseClientMsg } from '../src/net/protocol.ts';
import { GameServer } from '../src/net/server.ts';
import { loopbackPair } from '../src/net/transport.ts';
import { VILLAGE_FLOOR, buildFloorMap, findPath, generateMap, isWall, roomCenter } from '../src/sim/map.ts';
import { addPlayer, createWorld, snapshot, spawnMonster, step } from '../src/sim/world.ts';
import type { ClassId } from '../src/sim/types.ts';

test('맵: 어떤 시드든 모든 방이 시작 지점과 이어져 있다', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const map = generateMap(seed);
    assert.ok(map.rooms.length >= 4, `시드 ${seed}: 방이 ${map.rooms.length}개뿐`);
    assert.notEqual(map.exitRoom, map.spawnRoom);
    assert.ok(!isWall(map, Math.floor(map.spawn.x), Math.floor(map.spawn.y)));
    for (const room of map.rooms.slice(1)) {
      assert.ok(findPath(map, map.spawn, roomCenter(room)).length > 0, `시드 ${seed}: 끊긴 방`);
    }
  }
});

test('결정성: 같은 시드 + 같은 조작이면 결과가 완전히 같다', () => {
  const run = () => {
    const w = createWorld(7);
    const a = addPlayer(w, 'a', 'blade');
    const b = addPlayer(w, 'b', 'mystic');
    for (let t = 0; t < 600; t++) {
      const ang = t / 40;
      a.input = { mx: Math.cos(ang), my: Math.sin(ang), ax: 1, ay: 0, attack: true, skill: t % 90 === 0 ? 1 : 0 };
      b.input = { mx: -Math.sin(ang), my: Math.cos(ang), ax: 0, ay: 1, attack: true, skill: t % 70 === 0 ? 1 : 0 };
      step(w, DT);
    }
    return JSON.stringify(snapshot(w));
  };
  assert.equal(run(), run());
});

test('전투: 요괴를 처치하면 경험치를 얻는다', () => {
  const w = createWorld(3);
  const p = addPlayer(w, 'hero', 'blade');
  w.monsters.clear();
  const m = spawnMonster(w, 'imp', { x: p.pos.x + 1, y: p.pos.y }, false);
  p.input = { mx: 0, my: 0, ax: 1, ay: 0, attack: true, skill: 0 };
  for (let t = 0; t < 200 && w.monsters.has(m.id); t++) step(w, DT);
  assert.ok(!w.monsters.has(m.id), '요괴가 죽지 않음');
  assert.ok(p.exp > 0 || p.level > 1);
  assert.equal(w.stats.kills, 1);
});

test('서버 권위: 조작값을 부풀려 보내도 이동 속도는 그대로다', () => {
  const w = createWorld(5);
  const p = addPlayer(w, 'cheater', 'archer');
  w.monsters.clear();
  const msg = parseClientMsg({ t: 'input', seq: 1, mx: 9999, my: 0, ax: 0, ay: 0, attack: false, skill: 7 });
  assert.ok(msg && msg.t === 'input');
  assert.equal(msg.mx, 1);
  assert.equal(msg.skill, 0);
  const x0 = p.pos.x;
  p.input = { mx: msg.mx, my: msg.my, ax: 0, ay: 0, attack: false, skill: 0 };
  step(w, DT);
  assert.ok(p.pos.x - x0 <= p.speed * DT + 1e-9);
  assert.equal(parseClientMsg({ t: 'hello', v: 1, name: 'x', cls: 'hacker' }), null);
  assert.equal(parseClientMsg('garbage'), null);
});

test('온라인 흐름: 봇 3명이 접속해 협동으로 1층을 돌파한다', () => {
  const server = new GameServer(1);
  const bots = (['blade', 'archer', 'mystic'] as ClassId[]).map((cls, i) => {
    const [a, b] = loopbackPair();
    server.accept(a);
    const c = new GameClient(b);
    c.join(`bot${i}`, cls);
    return c;
  });
  for (let t = 0; t < 12000 && server.world.floor < 2; t++) {
    for (const b of bots) b.sendInput(botThink(b));
    server.tick();
  }
  assert.ok(server.world.floor >= 2, `10분 안에 1층을 못 넘음 (처치 ${server.world.stats.kills}, 사망 ${server.world.stats.deaths})`);
  assert.ok(bots.every((b) => b.snap && b.snap.floor === server.world.floor && b.map), '클라이언트 상태가 서버와 다름');
});

test('접속 제한: 정원을 넘으면 거절하고, 나가면 자리가 빈다', () => {
  const server = new GameServer(2);
  const clients: GameClient[] = [];
  for (let i = 0; i <= MAX_PLAYERS; i++) {
    const [a, b] = loopbackPair();
    server.accept(a);
    const c = new GameClient(b);
    c.join(`p${i}`, 'blade');
    clients.push(c);
  }
  assert.equal(server.playerCount, MAX_PLAYERS);
  assert.notEqual(clients[MAX_PLAYERS].error, '');
  clients[0].close();
  assert.equal(server.playerCount, MAX_PLAYERS - 1);
});

// ───────────────────────── 지상 마을 서관진 (0층) ─────────────────────────

test('마을: 크고, 시작 지점에서 모든 방과 지하 입구까지 걸어갈 수 있다', () => {
  const map = buildFloorMap(1, VILLAGE_FLOOR);
  assert.ok(map.w >= 150 && map.h >= 120, `마을이 작음 ${map.w}x${map.h}`);
  assert.ok(map.props && map.props.length > 500, '장식물이 없음');
  assert.ok(!isWall(map, Math.floor(map.spawn.x), Math.floor(map.spawn.y)));
  assert.ok(!isWall(map, Math.floor(map.exit.x), Math.floor(map.exit.y)));
  assert.ok(findPath(map, map.spawn, map.exit, 1e6).length > 0, '지하 입구까지 길이 없음');
  for (const room of map.rooms) {
    let open: { x: number; y: number } | undefined;
    for (let y = room.y; y < room.y + room.h && !open; y++)
      for (let x = room.x; x < room.x + room.w && !open; x++) if (!isWall(map, x, y)) open = { x: x + 0.5, y: y + 0.5 };
    assert.ok(open, `${room.name}: 걸을 수 있는 칸이 없음`);
    assert.ok(findPath(map, map.spawn, open, 1e6).length > 0, `${room.name}: 끊긴 방`);
  }
});

test('마을: 요괴는 막힌 칸과 안전한 방에 생기지 않고, 수문장을 쓰러뜨리고 모이면 지하 1층으로 간다', () => {
  const w = createWorld(11, VILLAGE_FLOOR);
  const p = addPlayer(w, 'hero', 'blade');
  assert.equal(w.floor, VILLAGE_FLOOR);
  assert.ok(!isWall(w.map, Math.floor(p.pos.x), Math.floor(p.pos.y)), '시작 위치가 막힌 칸');
  assert.ok(w.monsters.size >= 15, `요괴가 너무 적음 (${w.monsters.size})`);
  const inside = (r: { x: number; y: number; w: number; h: number }, v: { x: number; y: number }) => v.x >= r.x && v.x < r.x + r.w && v.y >= r.y && v.y < r.y + r.h;
  for (const m of w.monsters.values()) {
    assert.ok(!isWall(w.map, Math.floor(m.pos.x), Math.floor(m.pos.y)), `요괴가 막힌 칸에 생김 (${m.pos.x}, ${m.pos.y})`);
    for (const r of w.map.rooms) if (r.safe) assert.ok(!inside(r, m.pos), `안전한 방(${r.name})에 요괴`);
  }
  const guardians = [...w.monsters.values()].filter((m) => m.guardian);
  assert.equal(guardians.length, 1);
  assert.equal(guardians[0].type, 'ogre');
  w.monsters.delete(guardians[0].id);
  p.pos = { ...w.map.exit };
  step(w, DT);
  assert.equal(w.floor, 1, '지하 1층으로 내려가지 않음');
});

test('마을: 서버가 마을에서 시작하면 클라이언트도 같은 마을 맵을 만든다', () => {
  const server = new GameServer(4, VILLAGE_FLOOR);
  const [a, b] = loopbackPair();
  server.accept(a);
  const c = new GameClient(b);
  c.join('p', 'archer');
  server.tick();
  assert.equal(c.snap?.floor, VILLAGE_FLOOR);
  assert.ok(c.map && c.map.w === server.world.map.w && c.map.tiles.every((t, i) => t === server.world.map.tiles[i]));
});
