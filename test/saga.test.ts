import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botThink } from '../src/bot/brain.ts';
import { MONSTERS } from '../src/data/content.ts';
import { PASSIVES, REROLLS, STAGES, STAGE_COUNT, STAGE_FLOOR, STARTER, WEAPONS, WEAPON_MAX, WEAPON_SLOTS, runMods, runNeed, weaponStat } from '../src/data/saga.ts';
import { SEAL_GATE, TIER_NAMES, TREE, treeEarned, treeMods, treeSpent } from '../src/data/tree.ts';
import { GameClient } from '../src/net/client.ts';
import { DT, parseClientMsg } from '../src/net/protocol.ts';
import { GameServer } from '../src/net/server.ts';
import { memoryStore } from '../src/net/store.ts';
import { loopbackPair } from '../src/net/transport.ts';
import { buildFloorMap, findPath, isWall } from '../src/sim/map.ts';
import { pickUpgrade, rerollChoices, startStage, unlockedStage } from '../src/sim/run.ts';
import type { GameEvent } from '../src/sim/types.ts';
import { addPlayer, createWorld, exportProfile, forgeCost, forgeItem, hitPlayer, learnNode, resetTree, sellItem, snapshot, spawnMonster, step, treePoints } from '../src/sim/world.ts';

const results = (events: GameEvent[]) => events.filter((e) => e.e === 'result') as Extract<GameEvent, { e: 'result' }>[];

test('사가 콘텐츠: 열 편이 모두 있고, 표가 가리키는 요괴와 무공이 실제로 있다', () => {
  for (let n = 1; n <= STAGE_COUNT; n++) {
    const st = STAGES[n];
    assert.ok(st, `${n}편이 없음`);
    assert.ok(st.intro.length > 0 && st.outro.length > 0);
    for (const wv of st.waves) for (const t of wv.types) assert.ok(MONSTERS[t], `${n}편: 모르는 요괴 ${t}`);
    for (const e of st.elites) assert.ok(MONSTERS[e.type] && e.t < st.duration, `${n}편: 정예 ${e.type}`);
    for (const b of st.bosses) assert.ok(MONSTERS[b]?.patterns, `${n}편: 우두머리 ${b}`);
    if (n > 1) assert.ok(st.hp > STAGES[n - 1].hp && st.exp > STAGES[n - 1].exp, `${n}편이 앞 편보다 쉽다`);
  }
  for (const id of Object.values(STARTER)) assert.ok(WEAPONS[id]);
  for (const id of Object.keys(WEAPONS)) {
    const def = WEAPONS[id];
    if (def.evolved) continue;
    assert.equal(def.up.length, WEAPON_MAX - 1, `${id}: 단계 수`);
    const top = weaponStat(id, WEAPON_MAX);
    assert.ok(top.mult > weaponStat(id, 1).mult && (def.kind === 'orbit' || top.cd > 0.2), `${id}: 끝 단계 수치`);
    const ev = def.evolve;
    assert.ok(ev && PASSIVES[ev.with] && WEAPONS[ev.to]?.evolved, `${id}: 합의 짝`);
    const merged = weaponStat(ev.to, 1);
    assert.equal(WEAPONS[ev.to].kind, def.kind);
    const dps = (s: typeof top) => (s.mult * Math.max(1, s.count)) / (s.cd || 1);
    assert.ok(dps(merged) > dps(top) * 1.5, `${id}: 합쳐도 세지지 않는다`);
  }
  assert.equal(new Set(Object.values(WEAPONS).map((d) => d.evolve?.with).filter(Boolean)).size, Object.keys(PASSIVES).length, '심법마다 합의 짝이 하나씩 있어야 한다');
  for (const [id, def] of Object.entries(WEAPONS)) {
    if (!def.combo) continue;
    assert.ok(def.evolved && def.kind !== 'orbit', `${id}: 합격기는 금빛이고 돌지 않는다`);
    assert.ok(def.combo.length === 2 && def.combo.every((m) => WEAPONS[m] && !WEAPONS[m].evolved), `${id}: 합격기의 두 무공`);
    const s = weaponStat(id, 1);
    assert.ok(s.cd > s.volleys * s.volleyGap + s.windup, `${id}: 연타가 재사용보다 길다`);
  }
});

test('무공의 합: 끝 단계 무공과 짝 심법이 모이면 합이 선택지에 나오고, 고르면 바뀐다', () => {
  const w = createWorld(12);
  const p = addPlayer(w, 'hero', 'blade');
  startStage(w, 1);
  const r = p.run;
  assert.ok(r);
  const levelUp = () => {
    const id = w.nextId++;
    w.drops.set(id, { id, pos: { ...p.pos }, kind: 'exp', amount: runNeed(r.level) + 1 });
    p.hp = p.maxHp;
    step(w, DT);
  };
  r.weapons[0].lv = WEAPON_MAX;
  levelUp();
  assert.ok(!r.choices.some((id) => id.startsWith('e:')), '짝 심법 없이 합이 나옴');
  assert.ok(!r.choices.includes('w:dan'), '끝 단계 무공이 또 나옴');
  pickUpgrade(w, p.id, 0);
  r.passives.haste = 1;
  levelUp();
  assert.equal(r.choices[0], 'e:dan');
  assert.equal(pickUpgrade(w, p.id, 0), true);
  assert.deepEqual(r.weapons.filter((ws) => ws.id === 'dan2').map((ws) => ws.lv), [1]);
  assert.ok(!r.weapons.some((ws) => ws.id === 'dan'));
  for (let i = 0; i < 6; i++) {
    levelUp();
    assert.ok(!r.choices.some((id) => /dan/.test(id)), '합쳐진 무공이 다시 선택지에 나옴');
    pickUpgrade(w, p.id, 0);
  }
});

test('합격기: 두 무공이 끝 단계면 선택지에 나오고, 칸을 차지하지 않고 붙어 연타로 나간다', () => {
  const w = createWorld(14);
  const p = addPlayer(w, 'hero', 'blade');
  startStage(w, 1);
  const r = p.run;
  assert.ok(r);
  const levelUp = () => {
    const id = w.nextId++;
    w.drops.set(id, { id, pos: { ...p.pos }, kind: 'exp', amount: runNeed(r.level) + 1 });
    p.hp = p.maxHp;
    step(w, DT);
  };
  const [combo, def] = Object.entries(WEAPONS).find(([, d]) => d.combo) ?? [];
  assert.ok(combo && def?.combo);
  const [a, b] = def.combo;
  r.weapons = [{ id: a, lv: WEAPON_MAX, cd: 99 }, { id: b, lv: WEAPON_MAX - 1, cd: 99 }];
  levelUp();
  assert.ok(!r.choices.includes('c:' + combo), '한쪽이 끝 단계가 아닌데 합격기가 나옴');
  r.choices = [];
  r.weapons[1] = { id: WEAPONS[b].evolve?.to ?? b, lv: 1, cd: 99 };
  levelUp();
  assert.equal(r.choices[0], 'c:' + combo, '끝 단계와 합쳐진 무공이 모였는데 합격기가 먼저 나오지 않음');
  assert.equal(pickUpgrade(w, p.id, 0), true);
  assert.ok(r.weapons.some((ws) => ws.id === combo));
  r.choices = [];
  levelUp();
  assert.ok(!r.choices.includes('c:' + combo), '가진 합격기가 또 나옴');

  const others = Object.keys(WEAPONS).filter((id) => !WEAPONS[id].evolved && id !== a && id !== b);
  while (r.weapons.filter((ws) => !WEAPONS[ws.id].combo).length < WEAPON_SLOTS + r.tree.slots - 1) r.weapons.push({ id: others.shift() ?? '', lv: 1, cd: 99 });
  let offered = false;
  for (let i = 0; i < 12 && !offered; i++) {
    r.choices = [];
    levelUp();
    offered = r.choices.some((c) => c.startsWith('w:') && !r.weapons.some((ws) => 'w:' + ws.id === c));
  }
  assert.ok(offered, '합격기가 무공의 칸을 차지함');

  r.choices = [];
  r.queued = 0;
  r.invuln = 999;
  for (const ws of r.weapons) ws.cd = 999;
  const armed = r.weapons.find((ws) => ws.id === combo);
  assert.ok(armed);
  armed.cd = 0;
  const s = weaponStat(combo, 1);
  const type = Object.keys(MONSTERS).find((t) => !MONSTERS[t].patterns) ?? '';
  const dummy = spawnMonster(w, type, { x: p.pos.x + 1, y: p.pos.y }, false);
  dummy.hp = dummy.maxHp = 1e9;
  w.events = [];
  let volleys = 0;
  for (let t = 0; t < Math.ceil((s.windup + s.volleys * s.volleyGap + 0.5) / DT); t++) {
    const before = w.events.length;
    dummy.pos = { x: p.pos.x + 1, y: p.pos.y };
    step(w, DT);
    if (w.events.slice(before).some((e) => e.e === 'fx' && e.w === combo && e.k !== 'cast')) volleys++;
  }
  assert.equal(volleys, Math.max(1, s.volleys), '연타 수만큼 나가지 않음');
  assert.equal(w.events.filter((e) => e.e === 'fx' && e.k === 'cast' && e.w === combo).length, 1);
  assert.ok(armed.cd > s.volleyGap && !armed.volley && !armed.primed, '연타가 끝나도 재사용으로 돌아가지 않음');
  const castAt = w.events.findIndex((e) => e.e === 'fx' && e.k === 'cast');
  const firstAt = w.events.findIndex((e) => e.e === 'fx' && e.w === combo && e.k !== 'cast');
  assert.ok(castAt >= 0 && castAt < firstAt, '예비 동작이 첫 타보다 먼저 오지 않음');
});

test('다시 뽑기: 정해진 횟수만 되고, 선택지가 없을 때는 되지 않는다', () => {
  const w = createWorld(13);
  const p = addPlayer(w, 'hero', 'archer');
  startStage(w, 1);
  const r = p.run;
  assert.ok(r);
  assert.equal(rerollChoices(w, p.id), false, '선택지 없이 다시 뽑힘');
  const id = w.nextId++;
  w.drops.set(id, { id, pos: { ...p.pos }, kind: 'exp', amount: runNeed(1) + 1 });
  step(w, DT);
  assert.equal(r.choices.length, 3);
  for (let i = 0; i < REROLLS; i++) {
    assert.equal(rerollChoices(w, p.id), true);
    assert.equal(new Set(r.choices).size, 3);
  }
  assert.equal(rerollChoices(w, p.id), false, '횟수를 넘겨 다시 뽑힘');
  assert.equal(r.rerolls, 0);
});

test('싸움터: 시작 자리가 열려 있고 네 귀퉁이까지 걸어갈 수 있다', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const map = buildFloorMap(seed, STAGE_FLOOR + 1 + (seed % STAGE_COUNT));
    assert.ok(map.arena);
    assert.ok(!isWall(map, Math.floor(map.spawn.x), Math.floor(map.spawn.y)));
    for (const [x, y] of [[2.5, 2.5], [map.w - 2.5, 2.5], [2.5, map.h - 2.5], [map.w - 2.5, map.h - 2.5]]) {
      assert.ok(findPath(map, map.spawn, { x, y }, 1e6).length > 0, `시드 ${seed}: 귀퉁이가 막힘`);
    }
  }
});

test('거점: 사가 모드의 마을에는 요괴가 없고, 닫힌 편은 열 수 없다', () => {
  const w = createWorld(1);
  const p = addPlayer(w, 'hero', 'blade');
  assert.equal(w.floor, 0);
  assert.equal(w.monsters.size, 0);
  for (let t = 0; t < 40; t++) step(w, DT);
  assert.equal(w.floor, 0, '마을에서 다른 곳으로 넘어감');
  assert.equal(unlockedStage(w), 1);
  assert.equal(startStage(w, 2), false);
  assert.equal(startStage(w, 1), true);
  assert.equal(startStage(w, 1), false, '판 중에 또 열림');
  assert.equal(w.floor, STAGE_FLOOR + 1);
  assert.deepEqual(p.run?.weapons.map((ws) => ws.id), ['dan']);
});

test('판: 요괴가 몰려오고, 무공이 저절로 나가 처치하면 구슬이 떨어진다', () => {
  const w = createWorld(5);
  const p = addPlayer(w, 'hero', 'archer');
  startStage(w, 1);
  let peak = 0;
  for (let t = 0; t < 20 * 40 && w.run; t++) {
    p.hp = p.maxHp;
    if (p.run) while (p.run.choices.length) pickUpgrade(w, p.id, 0);
    step(w, DT);
    peak = Math.max(peak, w.monsters.size);
  }
  assert.ok(peak >= 10, `요괴가 모이지 않음 (${peak})`);
  assert.ok(w.run && w.run.kills > 0, '아무것도 처치하지 못함');
  assert.ok((p.run?.level ?? 0) > 1 || [...w.drops.values()].some((d) => d.kind === 'exp'), '경험 구슬이 없음');
  for (const m of w.monsters.values()) assert.ok(!isWall(w.map, Math.floor(m.pos.x), Math.floor(m.pos.y)), '요괴가 막힌 칸에 있음');
});

test('레벨업: 선택지가 뜨면 세계가 멈추고, 고르면 적용되고 다시 흐른다', () => {
  const w = createWorld(9);
  const p = addPlayer(w, 'hero', 'mystic');
  startStage(w, 1);
  step(w, DT);
  const id = w.nextId++;
  w.drops.set(id, { id, pos: { ...p.pos }, kind: 'exp', amount: runNeed(1) + 1 });
  step(w, DT);
  const r = p.run;
  assert.ok(r && r.level === 2 && r.choices.length === 3, '선택지가 뜨지 않음');
  assert.equal(new Set(r.choices).size, 3, '같은 선택지가 겹침');
  const frozen = w.run?.time;
  for (let t = 0; t < 20; t++) step(w, DT);
  assert.equal(w.run?.time, frozen, '고르는 동안 시간이 흐름');
  assert.ok(snapshot(w).run?.wait, '기다리는 중이라는 표시가 없음');
  assert.equal(pickUpgrade(w, p.id, 7), false);
  const first = r.choices[0];
  assert.equal(pickUpgrade(w, p.id, 0), true);
  assert.equal(r.choices.length, 0);
  const [kind, key] = first.split(':');
  if (kind === 'w') assert.ok(r.weapons.some((ws) => ws.id === key));
  else assert.equal(r.passives[key], 1);
  step(w, DT);
  assert.ok((w.run?.time ?? 0) > (frozen ?? 0), '고른 뒤에도 멈춰 있음');
  const id2 = w.nextId++;
  w.drops.set(id2, { id: id2, pos: { ...p.pos }, kind: 'exp', amount: runNeed(2) + 1 });
  p.hp = p.maxHp;
  step(w, DT);
  assert.equal(r.choices.length, 3);
  for (let t = 0; t < 20 * 21; t++) step(w, DT);
  assert.equal(r.choices.length, 0, '시간이 지나도 저절로 고르지 않음');
});

test('결정성: 같은 시드 + 같은 조작이면 판의 결과가 완전히 같다', () => {
  const play = () => {
    const w = createWorld(7);
    const a = addPlayer(w, 'a', 'blade');
    const b = addPlayer(w, 'b', 'mystic');
    startStage(w, 1);
    for (let t = 0; t < 900 && w.run; t++) {
      const ang = t / 40;
      a.input = { mx: Math.cos(ang), my: Math.sin(ang), ax: 0, ay: 0, attack: false, skill: t % 90 === 0 ? 2 : 0 };
      b.input = { mx: -Math.sin(ang), my: Math.cos(ang), ax: 0, ay: 0, attack: false, skill: 0 };
      for (const p of [a, b]) if (p.run?.choices.length) pickUpgrade(w, p.id, t % 3);
      step(w, DT);
    }
    return JSON.stringify(snapshot(w));
  };
  assert.equal(play(), play());
});

test('승리: 시간이 차면 우두머리가 나오고, 쓰러뜨리면 다음 편이 열리고 성장이 남는다', () => {
  const w = createWorld(3);
  const p = addPlayer(w, 'hero', 'blade');
  startStage(w, 1);
  const run = w.run;
  assert.ok(run);
  run.time = STAGES[1].duration - 0.01;
  p.hp = p.maxHp;
  step(w, DT);
  step(w, DT);
  assert.ok(run.bossOut && run.bosses.length === 1, '우두머리가 나오지 않음');
  assert.ok(w.events.some((e) => e.e === 'boss'));
  const boss = w.monsters.get(run.bosses[0]);
  assert.ok(boss && boss.guardian && MONSTERS[boss.type].patterns);
  w.monsters.delete(boss.id);
  p.hp = p.maxHp;
  step(w, DT);
  const [res] = results(w.events);
  assert.ok(res && res.win && res.stage === 1 && res.exp === STAGES[1].exp && res.item !== '');
  assert.equal(w.run, undefined);
  assert.equal(w.floor, 0, '마을로 돌아오지 않음');
  assert.equal(p.run, undefined);
  assert.equal(p.cleared, 1);
  assert.ok(p.level > 1 && p.gold >= STAGES[1].gold && p.bag.length === 1);
  assert.equal(unlockedStage(w), 2);
  assert.equal(startStage(w, 2), true);
});

test('패배: 모두 쓰러지면 판이 끝나고, 버틴 만큼만 받으며 다음 편은 열리지 않는다', () => {
  const w = createWorld(4);
  const p = addPlayer(w, 'hero', 'archer');
  startStage(w, 1);
  for (let t = 0; t < 20 * 30; t++) {
    p.hp = p.maxHp;
    step(w, DT);
  }
  assert.ok(w.run && p.run, '판이 먼저 끝남');
  p.run.choices = [];
  p.alive = false;
  p.hp = 0;
  step(w, DT);
  const [res] = results(w.events);
  assert.ok(res && !res.win && res.exp > 0 && res.exp < STAGES[1].exp * 0.4);
  assert.equal(p.cleared, 0);
  assert.ok(p.alive && p.hp === p.maxHp, '마을에서 일어나지 않음');
  assert.equal(w.floor, 0);
});

test('포가 화로: 금화로 장비를 벼리고, 판 물건은 금화가 된다(마을에서만)', () => {
  const w = createWorld(6);
  const p = addPlayer(w, 'hero', 'blade');
  assert.equal(forgeItem(w, p.id), false, '금화 없이 벼려짐');
  p.gold = forgeCost(0) + 3;
  assert.equal(forgeItem(w, p.id), true);
  assert.equal(p.gold, 3);
  assert.equal(p.bag.length, 1);
  assert.equal(sellItem(w, p.id, p.bag[0].id), true);
  assert.ok(p.gold > 3);
  assert.deepEqual(p.bag, []);
  p.gold = 9999;
  startStage(w, 1);
  assert.equal(forgeItem(w, p.id), false, '판 안에서 벼려짐');
});

test('규격: 사가 모드의 조작 메시지를 걸러 받는다', () => {
  assert.deepEqual(parseClientMsg({ t: 'start', stage: 3.7 }), { t: 'start', stage: 3 });
  assert.equal(parseClientMsg({ t: 'start', stage: 'x' }), null);
  assert.deepEqual(parseClientMsg({ t: 'pick', i: 1 }), { t: 'pick', i: 1 });
  assert.equal(parseClientMsg({ t: 'pick' }), null);
  assert.deepEqual(parseClientMsg({ t: 'forge', junk: 1 }), { t: 'forge' });
  assert.equal(parseClientMsg({ t: 'sell', item: NaN }), null);
});

test('온라인 흐름: 봇이 1편을 넘기고, 다시 접속하면 키운 인물이 이어진다', () => {
  const store = memoryStore();
  const server = new GameServer(1, { store });
  const [a, b] = loopbackPair();
  server.accept(a);
  const c = new GameClient(b);
  let won = false;
  c.onSnapshot = (_s, events) => {
    for (const e of results(events)) if (e.id === c.id && e.win) won = true;
  };
  c.join('봇', 'blade');
  server.tick();
  for (let attempt = 0; attempt < 6 && !won; attempt++) {
    c.start(1);
    for (let t = 0; t < 20 * 600 && (t < 5 || server.world.run); t++) {
      c.sendInput(botThink(c));
      server.tick();
    }
    for (let t = 0; t < 20; t++) {
      c.sendInput(botThink(c));
      server.tick();
    }
  }
  assert.ok(won, '봇이 여섯 판 안에 1편을 넘지 못함');
  assert.ok(c.map && c.snap && c.snap.floor === 0 && !c.snap.run, '클라이언트가 마을로 돌아오지 않음');
  const before = exportProfile([...server.world.players.values()][0]);
  assert.equal(before.cleared, 1);
  c.close();
  assert.equal(server.playerCount, 0);

  const again = new GameServer(2, { store });
  const [a2, b2] = loopbackPair();
  again.accept(a2);
  const c2 = new GameClient(b2);
  c2.join('봇', 'blade');
  again.tick();
  const p = [...again.world.players.values()][0];
  assert.equal(p.cleared, 1);
  assert.equal(p.level, before.level);
  assert.equal(p.gold, before.gold);
  assert.equal(p.bag.length + Object.keys(p.equip).length, before.bag.length + Object.keys(before.equip).length);
  assert.equal(c2.you?.cleared, 1);
  const [a3, b3] = loopbackPair();
  again.accept(a3);
  new GameClient(b3).join('봇', 'archer');
  assert.equal([...again.world.players.values()][1].cleared, 0);
});

test('경지: 나무의 모든 마디는 아래 층에서 이어지고, 수련점으로는 다 찍지 못한다', () => {
  const ids = Object.keys(TREE);
  assert.equal(new Set(ids.map((id) => TREE[id].name)).size, ids.length, '같은 이름의 마디');
  assert.equal(new Set(ids.map((id) => `${TREE[id].tier}:${TREE[id].col}`)).size, ids.length, '같은 자리에 마디가 겹침');
  for (const id of ids) {
    const node = TREE[id];
    assert.ok(node.tier >= 1 && node.tier < TIER_NAMES.length && node.max >= 1 && Object.keys(node.per).length > 0, id);
    assert.equal(node.req.length === 0, node.tier === 1, `${id}: 뿌리만 앞 마디가 없다`);
    for (const r of node.req) assert.ok(TREE[r] && TREE[r].tier === node.tier - 1, `${id} 의 앞 마디 ${r}`);
  }
  const all = Object.fromEntries(ids.map((id) => [id, TREE[id].max]));
  assert.ok(treeSpent(all) > treeEarned(25, 10), '다 찍을 수 있으면 고를 것이 없다');
  const full = treeMods(all);
  assert.ok(full.cd < 0.5 && full.armor < 0.5, '재사용이나 받는 피해가 바닥까지 줄어듦');
});

test('경지: 수련점, 앞 마디, 관문을 지켜야 익혀지고, 판 안에서는 익히지 못한다', () => {
  const w = createWorld(21);
  const p = addPlayer(w, 'hero', 'blade');
  assert.equal(treePoints(p), 0);
  assert.equal(learnNode(w, p.id, 'gam'), false, '수련점 없이 익힘');
  p.level = 6;
  assert.equal(treePoints(p), 5);
  assert.equal(learnNode(w, p.id, 'a2'), false, '앞 마디 없이 익힘');
  assert.equal(learnNode(w, p.id, 'nope'), false);
  assert.equal(learnNode(w, p.id, 'gam'), true);
  assert.equal(learnNode(w, p.id, 'b2'), true);
  assert.equal(learnNode(w, p.id, 'b3'), true);
  assert.equal(learnNode(w, p.id, 'b3'), false, '끝 단계를 넘겨 익힘');
  assert.equal(treePoints(p), 2);
  p.level = 40;
  for (const id of ['b4', 's1']) assert.equal(learnNode(w, p.id, id), true);
  assert.equal(learnNode(w, p.id, 'seal'), false, '관문을 넘지 않고 봉인경에 오름');
  p.cleared = SEAL_GATE;
  assert.equal(learnNode(w, p.id, 'seal'), true);
  assert.equal(resetTree(w, p.id), true);
  assert.deepEqual(p.tree, {});
  assert.equal(treePoints(p), 39 + SEAL_GATE);
  startStage(w, 1);
  assert.equal(learnNode(w, p.id, 'gam'), false, '판 안에서 익힘');
  assert.equal(resetTree(w, p.id), false);
});

test('경지: 익힌 것이 판에 그대로 나타난다', () => {
  const w = createWorld(22);
  const plain = addPlayer(w, 'plain', 'archer');
  const grown = addPlayer(w, 'grown', 'archer');
  grown.tree = { gam: 3, b2: 2, b3: 1, b4: 2, c2: 3, c3: 1, c4: 1, s2: 1, s1: 1, seal: 1 };
  startStage(w, 1);
  const a = plain.run;
  const b = grown.run;
  assert.ok(a && b);
  assert.deepEqual(a.weapons.map((ws) => [ws.id, ws.lv]), [['yuseong', 1]]);
  assert.deepEqual(b.weapons.map((ws) => [ws.id, ws.lv]), [['yuseong', 3], ['sansi', 1]]);
  assert.equal(b.rerolls, REROLLS + 2);
  assert.ok(grown.maxHp > plain.maxHp * 1.2, '강골이 체력에 들지 않음');
  assert.ok(runMods(b).dmg > runMods(a).dmg * 1.2);
  assert.equal(b.revives, 1);
  grown.hp = 1;
  b.invuln = 0;
  hitPlayer(w, grown, 9999, 1);
  assert.equal(b.revives, 0);
  assert.ok(grown.alive && grown.hp > 1, '기사회생이 듣지 않음');
  b.invuln = 0;
  hitPlayer(w, grown, 9999, 1);
  assert.ok(!grown.alive, '기사회생이 두 번 들음');
  b.weapons = ['yuseong', 'sansi', 'gwantong', 'dan'].map((id) => ({ id, lv: 1, cd: 9 }));
  a.weapons = ['yuseong', 'sansi', 'gwantong', 'dan'].map((id) => ({ id, lv: WEAPON_MAX, cd: 9 }));
  const id = w.nextId++;
  w.drops.set(id, { id, pos: { ...plain.pos }, kind: 'exp', amount: runNeed(1) + 1 });
  plain.hp = plain.maxHp;
  step(w, DT);
  assert.ok(!a.choices.some((c) => c.startsWith('w:')), '자리가 찼는데 새 무공이 나옴');
  assert.ok(b.choices.length === 3);
  const offers = new Set<string>();
  for (let i = 0; i < 40; i++) {
    b.rerolls = 1;
    rerollChoices(w, grown.id);
    for (const c of b.choices) offers.add(c);
  }
  assert.ok([...offers].some((c) => c.startsWith('w:') && !b.weapons.some((ws) => 'w:' + ws.id === c)), '봉인경을 올랐는데 다섯째 무공이 나오지 않음');
});

test('경지: 익힌 것은 저장되고, 번 것보다 많이 적힌 저장은 버린다', () => {
  const w = createWorld(23);
  const p = addPlayer(w, 'hero', 'mystic');
  p.level = 5;
  learnNode(w, p.id, 'gam');
  learnNode(w, p.id, 'c2');
  const saved = exportProfile(p);
  const again = addPlayer(createWorld(24), 'hero', 'mystic', saved);
  assert.deepEqual(again.tree, { gam: 1, c2: 1 });
  const forged = addPlayer(createWorld(25), 'cheat', 'mystic', { ...saved, tree: { gam: 3, a2: 3, a3: 3, bogus: 9 } });
  assert.deepEqual(forged.tree, {});
  const old = addPlayer(createWorld(26), 'old', 'mystic', { ...saved, tree: undefined });
  assert.deepEqual(old.tree, {});
});
