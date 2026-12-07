// 플레이용 서버: 게임 서버 + 화면(브라우저 클라이언트) 제공을 한 번에.
//   node src/play-main.ts [동료 봇 수=0] [--lan] [--open] [--classic] [--dungeon]
//   기본은 사가 모드: 마을 서관진이 거점이고, 열 편의 판을 차례로 넘는다. 성장은 saves/profiles.json 에 남는다.
//   --all-stages : 시험용. 넘긴 편과 상관없이 열 편을 모두 연다(LEGEND_SAVES 로 다른 저장 파일과 함께 쓴다)
//   --classic : 예전 방식(마을에서 수문장을 잡고 지하로 내려가는 던전)
//   --lan  : 같은 공유기의 다른 PC 에서도 접속 허용 (기본은 이 PC 에서만)
//   --open : 시작하면 브라우저를 자동으로 연다
//   --dungeon : (--classic 과 함께) 지상 마을을 건너뛰고 지하 1층부터 시작
import { exec } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { botThink } from './bot/brain.ts';
import { GameClient } from './net/client.ts';
import { TICK_RATE } from './net/protocol.ts';
import { GameServer } from './net/server.ts';
import { fileStore } from './net/store.ts';
import { loopbackPair } from './net/transport.ts';
import { attachWs } from './net/ws.ts';
import type { ClassId } from './sim/types.ts';

const args = process.argv.slice(2);
const botCount = Math.min(3, Number(args.find((a) => /^\d+$/.test(a)) ?? 0));
const lan = args.includes('--lan');
const port = Number(process.env.PORT ?? 8080);
const seed = Date.now() % 1_000_000;
const saga = !args.includes('--classic');
const startFloor = !saga && args.includes('--dungeon') ? 1 : 0;

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('./client/main.ts', import.meta.url))],
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2022',
});
const js = bundle.outputFiles[0].text;
const html = await readFile(fileURLToPath(new URL('../public/index.html', import.meta.url)), 'utf8');

const web = http.createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html);
  } else if (path === '/game.js') {
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(js);
  } else if (/^\/assets\/([a-z0-9_-]+\/)?[a-z0-9_-]+\.png$/.test(path)) {
    readFile(fileURLToPath(new URL('../public' + path, import.meta.url))).then(
      (buf) => res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' }).end(buf),
      () => res.writeHead(404).end(),
    );
  } else if (/^\/assets\/env\/[a-z0-9_-]+\.jpg$/.test(path)) {
    readFile(fileURLToPath(new URL('../public' + path, import.meta.url))).then(
      (buf) => res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }).end(buf),
      () => res.writeHead(404).end(),
    );
  } else {
    res.writeHead(404).end();
  }
});

const store = fileStore(process.env.LEGEND_SAVES ?? fileURLToPath(new URL('../saves/profiles.json', import.meta.url)));
const allStages = args.includes('--all-stages');
const server = new GameServer(seed, startFloor, { saga, store, allStages });
attachWs(web, (conn) => server.accept(conn));

const classes: ClassId[] = ['archer', 'mystic', 'blade'];
const bots = Array.from({ length: botCount }, (_, i) => {
  const [a, b] = loopbackPair();
  server.accept(a);
  const c = new GameClient(b);
  c.join(`동료${i + 1}`, classes[i]);
  return c;
});
setInterval(() => {
  if (server.playerCount > bots.length) for (const b of bots) b.sendInput(botThink(b));
}, 1000 / TICK_RATE);

server.start();
web.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  const url = `http://localhost:${port}`;
  console.log(`게임 실행 중: ${url}  (동료 봇 ${botCount}명, 시드 ${seed}, ${saga ? '사가 모드: 서관진 거점 + 열 편' : startFloor === 0 ? '예전 방식: 지상 마을 서관진' : '예전 방식: 지하 1층'})`);
  console.log('끄려면 이 창에서 Ctrl+C');
  if (args.includes('--open') && process.platform === 'win32') exec(`start "" ${url}`);
});
