// 화면 검증: 게임을 따로 띄우고(시험용 저장 파일, 다른 포트) 진짜 브라우저로 몰아 본 뒤 화면을 찍어 둔다.
// "빌드가 된다"는 증거가 아니다. 거점 -> 판 시작 -> 레벨업 선택 -> 싸움 -> 결과가 실제로 그려지는지를 본다.
//   node tools/verify-screens.mjs [편=1]      결과: 증거/화면/*.png, 실패하면 종료 코드 1
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const WebSocket = require('ws');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, '증거', '화면');
const stage = Number(process.argv[2] ?? 1);
const PORT = 8197;
const DEBUG_PORT = 9347;
const BROWSERS = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const browser = BROWSERS.find((p) => existsSync(p));
if (!browser) {
  console.log('크롬이나 엣지를 찾지 못했다. tools/verify-screens.mjs 의 BROWSERS 에 경로를 넣는다.');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const temp = mkdtempSync(join(tmpdir(), 'legend-verify-'));
mkdirSync(OUT, { recursive: true });
const game = spawn(process.execPath, [join(ROOT, 'src/play-main.ts')], { env: { ...process.env, PORT: String(PORT), LEGEND_SAVES: join(temp, 'profiles.json') }, stdio: 'ignore' });
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, '--window-size=1600,900', `--user-data-dir=${join(temp, 'profile')}`, '--mute-audio', 'about:blank'], { stdio: 'ignore' });
const problems = [];
const pageErrors = [];

try {
  let tabs;
  for (let i = 0; i < 40 && !tabs; i++) {
    await sleep(500);
    tabs = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`).then((r) => r.json(), () => undefined);
  }
  if (!tabs) throw new Error('브라우저가 뜨지 않음');
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.on('open', r));
  let id = 0;
  const pending = new Map();
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m.result ?? m.error);
      pending.delete(m.id);
    } else if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise((r) => {
    pending.set(++id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const page = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.value;
  const shown = (el) => page(`getComputedStyle(document.getElementById('${el}')).display !== 'none'`);
  const shot = async (name) => writeFileSync(join(OUT, name + '.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const until = async (what, cond, seconds) => {
    for (let i = 0; i < seconds; i++) {
      if (await cond()) return true;
      await sleep(1000);
    }
    problems.push(`${seconds}초 안에 일어나지 않음: ${what}`);
    return false;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  const base = `http://localhost:${PORT}/?name=${encodeURIComponent('검증')}`;

  // 1) 거점: 출정 창이 뜨고 1편만 열려 있다
  await send('Page.navigate', { url: base + '&auto=mystic' });
  await until('거점의 출정 창', () => shown('hub'), 20);
  const openStages = await page(`document.querySelectorAll('#hub .stage:not(:disabled)').length`);
  if (openStages !== 1) problems.push(`새 인물인데 열린 단추가 ${openStages}개 (1편 하나여야 한다. 화로는 금화가 없어 닫혀 있다)`);
  await shot('1-거점');

  // 2) 판을 열면 여는 글이 뜬다
  await page(`document.querySelector('#hub .stage').click()`);
  await sleep(3000);
  if (await shown('hub')) problems.push('판에 들어갔는데 출정 창이 그대로 있음');
  await shot('2-여는-글');

  // 3) 가만히 서 있어도 무공이 저절로 나가 레벨업 선택지 석 장이 뜬다. 고르면 닫힌다.
  if (await until('레벨업 선택지', () => shown('levelup'), 90)) {
    const cards = await page(`document.querySelectorAll('#levelup .card').length`);
    if (cards !== 3) problems.push(`선택지가 ${cards}장`);
    await shot('3-레벨업');
    await page(`document.querySelector('#levelup .card').click()`);
    await sleep(1500);
    if (await shown('levelup')) problems.push('고른 뒤에도 선택지가 닫히지 않음');
  }

  // 4) 시연(봇 조작)으로 한 판을 끝까지: 떼, 우두머리, 결과 창
  await send('Page.navigate', { url: `${base}&auto=blade&demo&stage=${stage}` });
  await sleep(60000);
  await shot('4-싸움');
  if (await until('판 결과 창', () => shown('result'), 600)) {
    await shot('5-결과');
    console.log('결과 창: ' + (await page(`document.getElementById('result').innerText.replace(/\\n+/g, ' / ')`)));
  }
  ws.close();
} catch (e) {
  problems.push(String(e));
} finally {
  chrome.kill();
  game.kill();
  await sleep(800);
  try {
    rmSync(temp, { recursive: true, force: true });
  } catch {
    // 브라우저가 파일을 아직 쥐고 있으면 임시 폴더는 운영체제가 치운다
  }
}
for (const e of pageErrors) problems.push('화면 오류: ' + e);
if (problems.length) {
  console.log('화면 검증 실패\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`화면 검증 통과. 찍은 화면: ${OUT}`);
