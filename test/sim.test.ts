import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GameClient } from '../src/net/client.ts';
import { DT, MAX_PLAYERS, parseClientMsg } from '../src/net/protocol.ts';
import { GameServer } from '../src/net/server.ts';
import { loopbackPair } from '../src/net/transport.ts';
import { VILLAGE_FLOOR, buildFloorMap, findPath, isWall } from '../src/sim/map.ts';
import { addPlayer, createWorld, step } from '../src/sim/world.ts';

test('서버 권위: 조작값을 부풀려 보내도 이동 속도는 그대로다', () => {
  const w = createWorld(5);
  const p = addPlayer(w, 'cheater', 'archer');
  const msg = parseClientMsg({ t: 'input', seq: 1, mx: 9999, my: 0, ax: 0, ay: 0, attack: false, skill: 7 });
  assert.ok(msg && msg.t === 'input');
  assert.equal(msg.mx, 1);
  assert.equal(msg.skill, 0);
  const x0 = p.pos.x;
  p.input = { mx: msg.mx, my: msg.my, ax: 0, ay: 0, attack: false, skill: 0 };
  step(w, DT);
  assert.ok(p.pos.x - x0 <= p.speed * DT + 1e-9);
  assert.equal(parseClientMsg({ t: 'hello', v: 1, name: 'x', cls: 'hacker' }), null);
  assert.equal(parseClientMsg({ t: 'recall' }), null, '없앤 예전 메시지가 아직 받아들여진다');
  assert.equal(parseClientMsg('garbage'), null);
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

test('마을: 크고, 시작 지점에서 모든 방까지 걸어갈 수 있다', () => {
  const map = buildFloorMap(1, VILLAGE_FLOOR);
  assert.ok(map.w >= 150 && map.h >= 120, `마을이 작음 ${map.w}x${map.h}`);
  assert.ok(map.props && map.props.length > 500, '장식물이 없음');
  assert.ok(!isWall(map, Math.floor(map.spawn.x), Math.floor(map.spawn.y)));
  for (const room of map.rooms) {
    let open: { x: number; y: number } | undefined;
    for (let y = room.y; y < room.y + room.h && !open; y++)
      for (let x = room.x; x < room.x + room.w && !open; x++) if (!isWall(map, x, y)) open = { x: x + 0.5, y: y + 0.5 };
    assert.ok(open, `${room.name}: 걸을 수 있는 칸이 없음`);
    assert.ok(findPath(map, map.spawn, open, 1e6).length > 0, `${room.name}: 끊긴 방`);
  }
});

test('마을: 언제나 마을에서 시작하고, 요괴가 없고, 마을 안을 걸어도 다른 곳으로 넘어가지 않는다', () => {
  const w = createWorld(11);
  const p = addPlayer(w, 'hero', 'blade');
  assert.equal(w.floor, VILLAGE_FLOOR);
  assert.equal(w.monsters.size, 0);
  assert.ok(!isWall(w.map, Math.floor(p.pos.x), Math.floor(p.pos.y)), '시작 위치가 막힌 칸');
  for (let t = 0; t < 20 * 30; t++) {
    p.input = { mx: Math.cos(t / 50), my: Math.sin(t / 50), ax: 0, ay: 0, attack: true, skill: t % 3 };
    step(w, DT);
  }
  assert.equal(w.floor, VILLAGE_FLOOR);
  assert.equal(w.monsters.size + w.projectiles.size + w.drops.size, 0, '마을에서 싸움이 일어남');
});

test('마을: 서버와 클라이언트가 같은 마을 맵을 만든다', () => {
  const server = new GameServer(4);
  const [a, b] = loopbackPair();
  server.accept(a);
  const c = new GameClient(b);
  c.join('p', 'archer');
  server.tick();
  assert.equal(c.snap?.floor, VILLAGE_FLOOR);
  assert.ok(c.map && c.map.w === server.world.map.w && c.map.tiles.every((t, i) => t === server.world.map.tiles[i]));
});
