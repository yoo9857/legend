// 실행 중인 서버에 봇을 접속시킨다: node tools/bots.ts [수=3] [호스트=127.0.0.1] [포트=7777] [초=0(무한)]
import { botThink } from '../src/bot/brain.ts';
import { GameClient } from '../src/net/client.ts';
import { TICK_RATE } from '../src/net/protocol.ts';
import { connectTcp } from '../src/net/transport.ts';
import type { ClassId } from '../src/sim/types.ts';

const count = Number(process.argv[2] ?? 3);
const host = process.argv[3] ?? '127.0.0.1';
const port = Number(process.argv[4] ?? 7777);
const seconds = Number(process.argv[5] ?? 0);
const classes: ClassId[] = ['blade', 'archer', 'mystic'];

const bots: GameClient[] = [];
for (let i = 0; i < count; i++) {
  const c = new GameClient(await connectTcp(host, port));
  c.join(`봇${i + 1}`, classes[i % classes.length]);
  bots.push(c);
}
console.log(`봇 ${count}명 접속: ${host}:${port}`);

setInterval(() => {
  const s = bots[0].snap;
  if (s && !s.run && s.tick % 40 === 0) bots[0].start(Math.min(10, (bots[0].you?.cleared ?? 0) + 1));
  for (const b of bots) b.sendInput(botThink(b));
}, 1000 / TICK_RATE);

const report = () => {
  const s = bots[0].snap;
  if (!s) return console.log(bots[0].error || '아직 상태를 받지 못함');
  console.log(`${s.run ? `${s.run.stage}편 ${Math.round(s.run.time)}초` : '마을'} | ` + s.players.map((p) => `${p.name} Lv${p.level} ${p.alive ? `${p.hp}/${p.maxHp}` : '사망'}`).join(' | ') + ` | 요괴 ${s.monsters.length}`);
};
setInterval(report, 5000);

if (seconds > 0) {
  setTimeout(() => {
    report();
    process.exit(0);
  }, seconds * 1000);
}
