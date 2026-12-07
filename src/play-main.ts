// 플레이용 서버: 게임 서버 + 화면(브라우저 클라이언트) 제공을 한 번에.
//   node src/play-main.ts [동료 봇 수=0] [--lan] [--open] [--classic] [--dungeon]
//   기본은 사가 모드: 마을 서관진이 거점이고, 열 편의 판을 차례로 넘는다. 성장은 saves/profiles.json 에 남는다.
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
const startFloor = !saga && args.includes('--dungeon') ? 1 : 0; // 0 = 지상 마을 서관진

// 화면 코드(TypeScript)를 브라우저가 읽을 수 있는 한 파일로 묶는다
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
    // 직접 만든 그림: public/assets/<이름>.png 또는 <이름>/<동작>_<방향>_<프레임>.png (규칙은 그 폴더의 읽어보기.txt)
    readFile(fileURLToPath(new URL('../public' + path, import.meta.url))).then(
      (buf) => res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' }).end(buf),
      () => res.writeHead(404).end(),
    );
  } else if (/^\/assets\/env\/[a-z0-9_-]+\.jpg$/.test(path)) {
    // 마을 바닥 조각 이미지 (public/assets/env/ground_<x>_<y>.jpg)
    readFile(fileURLToPath(new URL('../public' + path, import.meta.url))).then(
      (buf) => res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }).end(buf),
      () => res.writeHead(404).end(),
    );
  } else {
    res.writeHead(404).end();
  }
});

// LEGEND_SAVES: 저장 파일 자리를 바꾼다(화면 검증 도구가 진짜 저장을 건드리지 않게)
const store = fileStore(process.env.LEGEND_SAVES ?? fileURLToPath(new URL('../saves/profiles.json', import.meta.url)));
const server = new GameServer(seed, startFloor, { saga, store });
attachWs(web, (conn) => server.accept(conn));

// 동료 봇: 서버 안에서 직접 접속시킨다
const classes: ClassId[] = ['archer', 'mystic', 'blade'];
const bots = Array.from({ length: botCount }, (_, i) => {
  const [a, b] = loopbackPair();
  server.accept(a);
  const c = new GameClient(b);
  c.join(`동료${i + 1}`, classes[i]);
  return c;
});
setInterval(() => {
  if (server.playerCount > bots.length) for (const b of bots) b.sendInput(botThink(b)); // 사람이 있을 때만 움직인다
}, 1000 / TICK_RATE);

server.start();
web.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  const url = `http://localhost:${port}`;
  console.log(`게임 실행 중: ${url}  (동료 봇 ${botCount}명, 시드 ${seed}, ${saga ? '사가 모드: 서관진 거점 + 열 편' : startFloor === 0 ? '예전 방식: 지상 마을 서관진' : '예전 방식: 지하 1층'})`);
  console.log('끄려면 이 창에서 Ctrl+C');
  if (args.includes('--open') && process.platform === 'win32') exec(`start "" ${url}`);
});
