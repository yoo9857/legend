// 사가 모드 무인 시험: 봇이 1편부터 차례로 판을 돈다. 밸런스(어느 편에서 막히는가, 몇 판 만에 넘는가)를 본다.
// node tools/saga-sim.ts [시드=1] [봇 수=1] [판 수=30] [역할=blade] [--strict]
// --strict : 판 수 안에 열 편을 다 넘지 못하거나, 실시간 예산 50ms 를 넘긴 틱이 세 번보다 많으면 실패로 끝낸다(npm run verify).
import { botThink } from '../src/bot/brain.ts';
import { GameClient } from '../src/net/client.ts';
import { GameServer } from '../src/net/server.ts';
import { memoryStore } from '../src/net/store.ts';
import { loopbackPair } from '../src/net/transport.ts';
import type { ClassId, GameEvent } from '../src/sim/types.ts';
import { unlockedStage } from '../src/sim/run.ts';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const seed = Number(args[0] ?? 1);
const count = Number(args[1] ?? 1);
const runs = Number(args[2] ?? 30);
const first = (args[3] ?? 'blade') as ClassId;
if (!['blade', 'archer', 'mystic'].includes(first) || ![seed, count, runs].every(Number.isFinite) || count < 1 || count > 4) {
  console.log('쓰는 법: node tools/saga-sim.ts [시드] [봇 수 1~4] [판 수] [blade|archer|mystic] [--strict]');
  process.exit(1);
}
const order: ClassId[] = [first, ...(['blade', 'archer', 'mystic'] as ClassId[]).filter((c) => c !== first)];

const server = new GameServer(seed, 0, { saga: true, store: memoryStore() });
let result: Extract<GameEvent, { e: 'result' }> | undefined;
const bots = Array.from({ length: count }, (_, i) => {
  const [a, b] = loopbackPair();
  server.accept(a);
  const c = new GameClient(b);
  c.join(`봇${i + 1}`, order[i % 3]);
  if (i === 0) c.onSnapshot = (_s, events) => {
    for (const e of events) if (e.e === 'result' && e.id === c.id) result = e;
  };
  return c;
});
const tickAll = () => {
  for (const b of bots) b.sendInput(botThink(b));
  server.tick();
};

const started = performance.now();
let ticks = 0;
let worst = 0;
let slow = 0;
for (let n = 1; n <= runs; n++) {
  for (let t = 0; t < 40; t++) tickAll();
  const stage = unlockedStage(server.world);
  bots[0].start(stage);
  result = undefined;
  let peak = 0;
  for (let t = 0; t < 20 * 900 && !result; t++) {
    const t0 = performance.now();
    tickAll();
    const took = performance.now() - t0;
    worst = Math.max(worst, took);
    if (took > 50) slow++;
    ticks++;
    peak = Math.max(peak, server.world.monsters.size);
  }
  const p = [...server.world.players.values()][0];
  const r = result as Extract<GameEvent, { e: 'result' }> | undefined;
  if (!r) {
    console.log(`${n}판: ${stage}편이 15분 안에 끝나지 않음`);
    break;
  }
  console.log(`${String(n).padStart(2)}판 | ${stage}편 ${r.win ? '승' : '패'} ${String(r.time).padStart(3)}초 | 처치 ${String(r.kills).padStart(4)} 최대 ${String(peak).padStart(3)}마리 | Lv${p.level} 공${Math.round(p.atk)} 체${p.maxHp} 금${p.gold} | 깬 편 ${p.cleared}`);
  if (p.cleared >= 10) {
    console.log(`열 편을 ${n}판 만에 모두 넘김`);
    break;
  }
}
const ms = performance.now() - started;
console.log(`틱당 평균 ${(ms / Math.max(1, ticks)).toFixed(3)}ms, 가장 느린 틱 ${worst.toFixed(1)}ms, 예산 50ms 를 넘긴 틱 ${slow}번`);
if (process.argv.includes('--strict')) {
  const cleared = [...server.world.players.values()][0].cleared;
  const problems: string[] = [];
  if (cleared < 10) problems.push(`${runs}판 안에 ${cleared}편까지만 넘음`);
  if (slow > 3) problems.push(`예산 50ms 를 넘긴 틱이 ${slow}번 (한두 번은 PC 의 잡음으로 본다)`);
  if (problems.length) {
    console.log('검증 실패: ' + problems.join(', '));
    process.exit(1);
  }
  console.log('검증 통과: 봇이 열 편을 모두 넘겼고, 틱이 예산 안에 든다');
}
