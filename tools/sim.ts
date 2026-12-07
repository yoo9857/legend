// 무인 고속 시뮬레이션: 서버 + 봇 3명을 한 프로세스에서 실시간보다 빠르게 돌린다.
// node tools/sim.ts [시드=1] [틱=12000(게임 시간 10분)]
import { botThink } from '../src/bot/brain.ts';
import { GameClient } from '../src/net/client.ts';
import { TICK_RATE } from '../src/net/protocol.ts';
import { GameServer } from '../src/net/server.ts';
import { loopbackPair } from '../src/net/transport.ts';
import type { ClassId } from '../src/sim/types.ts';

const seed = Number(process.argv[2] ?? 1);
const ticks = Number(process.argv[3] ?? 12000);

const server = new GameServer(seed);
const bots = (['blade', 'archer', 'mystic'] as ClassId[]).map((cls, i) => {
  const [a, b] = loopbackPair();
  server.accept(a);
  const c = new GameClient(b);
  c.join(`봇${i + 1}`, cls);
  return c;
});

const started = performance.now();
for (let t = 1; t <= ticks; t++) {
  for (const b of bots) b.sendInput(botThink(b));
  server.tick();
  if (t % 2000 === 0 || t === ticks) {
    const w = server.world;
    const party = [...w.players.values()].map((p) => `${p.name}(${p.cls}) Lv${p.level} ${p.alive ? Math.round(p.hp) + '/' + p.maxHp : '사망'}`).join(' | ');
    console.log(`${String(Math.round(t / TICK_RATE)).padStart(4)}초 | ${w.floor}층 | ${party} | 요괴 ${w.monsters.size} | 처치 ${w.stats.kills} 사망 ${w.stats.deaths}`);
  }
}
const ms = performance.now() - started;
console.log(`완료: ${ticks}틱을 ${Math.round(ms)}ms 에 처리 (틱당 ${(ms / ticks).toFixed(3)}ms, 실시간 예산 ${1000 / TICK_RATE}ms)`);
