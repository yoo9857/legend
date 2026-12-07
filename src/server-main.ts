// 전용 서버 실행: node src/server-main.ts [포트] [시드] [--classic]
// 기본은 사가 모드(마을 거점 + 열 편). 성장은 saves/profiles.json 에 남는다.
import { GameServer } from './net/server.ts';
import { TICK_RATE } from './net/protocol.ts';
import { listenTcp } from './net/transport.ts';
import { fileStore } from './net/store.ts';
import { fileURLToPath } from 'node:url';

const nums = process.argv.slice(2).filter((a) => /^\d+$/.test(a));
const port = Number(nums[0] ?? 7777);
const seed = Number(nums[1] ?? Date.now() % 1_000_000);
const saga = !process.argv.includes('--classic');

const server = saga
  ? new GameServer(seed, 0, { saga, store: fileStore(fileURLToPath(new URL('../saves/profiles.json', import.meta.url))) })
  : new GameServer(seed);
listenTcp(port, (conn) => server.accept(conn));
server.start();
console.log(`서버 시작: 포트 ${port}, 시드 ${seed}, 초당 ${TICK_RATE}틱`);

setInterval(() => {
  const w = server.world;
  if (server.playerCount > 0) console.log(`[${w.tick}틱] ${w.run ? `${w.run.stage}편 ${Math.round(w.run.time)}초` : `${w.floor}층`} / 접속 ${server.playerCount}명 / 요괴 ${w.monsters.size} / 처치 ${w.stats.kills}`);
}, 10_000);
