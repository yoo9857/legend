// 게임 화면(브라우저). 엔진 없이 Canvas 2D 로 직접 그린다.
// 하는 일은 세 가지뿐: ① 서버가 보낸 상태를 그린다 ② 조작을 서버로 보낸다 ③ 가방 창을 띄운다.
// 게임 규칙은 여기 없다(전부 서버). 그림은 임시 도형이며 나중에 스프라이트로 교체한다.
import { CLASSES, MONSTERS, SKILLS, itemScore } from '../data/content.ts';
import { PASSIVES, STAGES, STAGE_COUNT, WEAPONS, describeChoice } from '../data/saga.ts';
import { sellPrice } from '../sim/world.ts';
import type { ActionDef } from '../data/content.ts';
import { botThink } from '../bot/brain.ts';
import { GameClient } from '../net/client.ts';
import type { Conn } from '../net/transport.ts';
import { VILLAGE_FLOOR, isWall, zoneAt } from '../sim/map.ts';
import type { GameMap } from '../sim/map.ts';
import type { ClassId, GameEvent, Item, Slot, StatKey } from '../sim/types.ts';
import type { Snapshot } from '../sim/world.ts';
import { ISO_H, ISO_W, TILE, WALL_H, buildIsoFloor, drawMonster, drawPlayer, drawWall, edgeWalls, figureHeight, isoX, isoY, loadSprites, unIso } from './sprites.ts';
import type { IsoFloor } from './sprites.ts';
import { GROUND_MINI_COLOR, drawEnvGround, envSprites } from './env.ts';

const TICK_MS = 50;
const CLASS_COLOR: Record<ClassId, string> = { blade: '#e8c15a', archer: '#6fcf7a', mystic: '#6fb7ff' };
const MONSTER_COLOR: Record<string, string> = { imp: '#9b6bd6', hound: '#e2672e', wraith: '#bcd8ff', ogre: '#7d8a4a', serpent: '#2fa37a' };
const RARITY_COLOR = ['#dddddd', '#6fb7ff', '#c98bff', '#ffb347'];
const STAT_NAME: Record<StatKey, string> = { might: '근력', vigor: '체력', mind: '영력', agility: '민첩' };
const SLOT_NAME: Record<Slot, string> = { weapon: '무기', armor: '방어구', charm: '장신구' };
const FONT = '"Malgun Gothic", "맑은 고딕", sans-serif';
const FX_COLOR = ['#e8c15a', '#6fcf7a', '#6fb7ff', '#ff6a5a']; // 검, 활, 주, 요괴
const MAX_FLOATERS = 70;

const el = (id: string) => document.getElementById(id) as HTMLElement;
const canvas = el('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const joinBox = el('join');
const bagBox = el('bag');
const msgBox = el('msg');
const hubBox = el('hub');
const levelBox = el('levelup');
const resultBox = el('result');

type Frame = { snap: Snapshot; time: number; pos: Map<number, { x: number; y: number }> };
type Floater = { x: number; y: number; text: string; color: string; size: number; born: number };
type Effect = { kind: 'ring' | 'arc'; x: number; y: number; r: number; color: string; born: number; life: number; dir?: number; half?: number };

let client: GameClient | undefined;
let prev: Frame | undefined;
let curr: Frame | undefined;
let drawnMap: GameMap | undefined;
let floor: IsoFloor | undefined;
let walls: { x: number; y: number }[] = [];
let miniCanvas: HTMLCanvasElement | undefined;
let miniScale = 3; // 미니맵 1칸 = 몇 px (큰 마을 맵은 1)
const faceDir = new Map<number, number>(); // 요괴가 마지막으로 향한 좌우 방향
let cam = { x: 0, y: 0 };
let banner = { text: '', born: -1e9 };
let toast = { text: '', born: -1e9 };
let lastCd = [0, 0, 0];
let bagOpen = false;
let bagKey = '';
let hubOpen = true;
let hubKey = '';
let levelKey = ''; // 지금 펴 놓은 레벨업 선택지
let pickedKey = ''; // 이미 고른 선택지(서버가 받아들일 때까지 다시 펴지 않는다)
let story = { title: '', lines: [] as string[], born: -1e9 };
let leaveAsked = -1e9;
const floaters: Floater[] = [];
const effects: Effect[] = [];
const lastPos = new Map<number, { x: number; y: number }>();

// ───────────────────────── 접속 ─────────────────────────

function connectWs(url: string): Promise<Conn> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let onMsg = (_m: unknown) => {};
    let onClose = () => {};
    ws.onmessage = (e) => onMsg(JSON.parse(e.data as string));
    ws.onclose = () => onClose();
    ws.onerror = () => reject(new Error('서버에 연결하지 못했습니다'));
    ws.onopen = () =>
      resolve({
        send: (msg) => {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
        },
        onMessage: (cb) => {
          onMsg = cb;
        },
        onClose: (cb) => {
          onClose = cb;
        },
        close: () => ws.close(),
      });
  });
}

async function join(name: string, cls: ClassId): Promise<void> {
  msgBox.textContent = '접속 중...';
  try {
    const conn = await connectWs(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
    const c = new GameClient(conn);
    conn.onClose(() => {
      client = undefined;
      curr = prev = undefined;
      joinBox.style.display = 'flex';
      msgBox.textContent = c.error || '서버와 연결이 끊어졌습니다';
    });
    c.onSnapshot = onSnapshot;
    c.join(name, cls);
    client = c;
    joinBox.style.display = 'none';
    msgBox.textContent = '';
  } catch (e) {
    msgBox.textContent = (e as Error).message;
  }
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('.cls')) {
  btn.addEventListener('click', () => join((el('name') as HTMLInputElement).value, btn.dataset.cls as ClassId));
}
const auto = new URLSearchParams(location.search).get('auto'); // ?auto=blade : 선택 화면 생략(시험용)
if (auto && auto in CLASSES) join(new URLSearchParams(location.search).get('name') ?? '퇴마사', auto as ClassId);
const demo = new URLSearchParams(location.search).has('demo'); // ?auto=blade&demo : 자동 플레이(시연, 화면 점검용)

// ───────────────────────── 서버 상태 수신 ─────────────────────────

function onSnapshot(snap: Snapshot, events: GameEvent[]): void {
  const now = performance.now();
  const pos = new Map<number, { x: number; y: number }>();
  for (const e of [...snap.players, ...snap.monsters, ...snap.projectiles]) pos.set(e.id, { x: e.x, y: e.y });
  prev = curr && curr.snap.floor === snap.floor ? curr : undefined; // 층이 바뀌면 보간하지 않는다
  curr = { snap, time: now, pos };

  for (const ev of events) {
    const at = (id: number) => pos.get(id) ?? lastPos.get(id);
    if (ev.e === 'hit') {
      const p = at(ev.target);
      if (!p) continue;
      const onPlayer = snap.players.some((pl) => pl.id === ev.target);
      floaters.push({ x: p.x + (Math.random() - 0.5) * 0.5, y: p.y, text: String(ev.amount) + (ev.crit ? '!' : ''), color: onPlayer ? '#ff6b6b' : ev.crit ? '#ffd84a' : '#ffffff', size: ev.crit ? 22 : 16, born: now });
    } else if (ev.e === 'heal') {
      const p = at(ev.target);
      if (p) floaters.push({ x: p.x, y: p.y, text: '+' + ev.amount, color: '#7dffa0', size: 16, born: now });
    } else if (ev.e === 'die') {
      const p = at(ev.id);
      if (p) effects.push({ kind: 'ring', x: p.x, y: p.y, r: 1.1, color: '#d9c9ff', born: now, life: 350 });
    } else if (ev.e === 'level') {
      const p = at(ev.id);
      if (p) {
        floaters.push({ x: p.x, y: p.y, text: `레벨 ${ev.level}!`, color: '#ffe27a', size: 22, born: now });
        effects.push({ kind: 'ring', x: p.x, y: p.y, r: 1.8, color: '#ffe27a', born: now, life: 600 });
      }
    } else if (ev.e === 'loot') {
      if (ev.id === client?.id) toast = { text: `획득: ${ev.name}  (I 키로 가방 열기)`, born: now };
    } else if (ev.e === 'fx') {
      const color = FX_COLOR[ev.c] ?? '#ffffff';
      if (ev.k === 'arc') effects.push({ kind: 'arc', x: ev.x, y: ev.y, r: ev.r, color, born: now, life: 170, dir: ev.dir, half: ev.half });
      else effects.push({ kind: 'ring', x: ev.x, y: ev.y, r: ev.r, color, born: now, life: 320 });
    } else if (ev.e === 'stage') {
      const st = STAGES[ev.stage];
      story = { title: `${ev.stage}편 · ${st.title}`, lines: [st.place, ...st.intro], born: now };
      resultBox.style.display = 'none';
    } else if (ev.e === 'boss') {
      banner = { text: ev.name, born: now };
    } else if (ev.e === 'result') {
      if (ev.id === client?.id) showResult(ev);
    } else if (!snap.saga) {
      banner = { text: `지하 ${ev.floor}층`, born: now };
    }
  }
  if (floaters.length > MAX_FLOATERS) floaters.splice(0, floaters.length - MAX_FLOATERS);
  if (effects.length > 120) effects.splice(0, effects.length - 120);
  for (const [id, p] of pos) lastPos.set(id, p);
  if (lastPos.size > 2000) lastPos.clear();

  // 내 행동의 타격 범위 표시: 재사용 시간이 새로 돌기 시작한 순간 = 방금 썼다는 뜻
  const you = client?.you;
  const me = snap.players.find((p) => p.id === client?.id);
  if (you && me && !snap.run) {
    const c = CLASSES[me.cls];
    const defs: ActionDef[] = [c.attack, SKILLS[c.skills[0]], SKILLS[c.skills[1]]];
    you.cd.forEach((cd, i) => {
      if (cd > lastCd[i] + 0.1) {
        const d = defs[i];
        const color = CLASS_COLOR[me.cls];
        if (d.kind === 'arc') effects.push({ kind: 'arc', x: me.x, y: me.y, r: d.range, color, born: now, life: 160, dir: Math.atan2(me.fy, me.fx), half: (((d.arcDeg ?? 90) / 2) * Math.PI) / 180 });
        else if (d.kind === 'heal') effects.push({ kind: 'ring', x: me.x, y: me.y, r: d.range, color: '#7dffa0', born: now, life: 500 });
      }
    });
    lastCd = [...you.cd];
  }
  if (bagOpen) renderBag();
  renderHub(snap);
  renderLevelUp();
}

// ───────────────────────── 사가 모드의 창: 출정, 레벨업 선택, 판 결과 ─────────────────────────

function node(tag: string, text: string, cls: string, parent: HTMLElement): HTMLElement {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  parent.appendChild(n);
  return n;
}

/** 마을(거점)의 출정 창: 열 편 가운데 열린 편을 골라 판을 연다. 포가 화로에서 장비를 벼린다. */
function renderHub(snap: Snapshot): void {
  const you = client?.you;
  const show = snap.saga && !snap.run && hubOpen && !!you;
  hubBox.style.display = show ? 'block' : 'none';
  if (!show || !you) return;
  const unlocked = Math.min(STAGE_COUNT, Math.max(...snap.players.map((p) => p.cleared)) + 1);
  const key = JSON.stringify([unlocked, you.cleared, you.gold, you.forge, you.bag.length]);
  if (key === hubKey) return;
  hubKey = key;
  hubBox.textContent = '';
  node('h3', '출정 — 열 편', '', hubBox);
  for (let n = 1; n <= STAGE_COUNT; n++) {
    const st = STAGES[n];
    const open = n <= unlocked;
    const btn = node('button', '', 'stage' + (n <= you.cleared ? ' done' : ''), hubBox) as HTMLButtonElement;
    btn.disabled = !open;
    node('b', `${n}편  ${open ? st.title : '아직 닫혀 있다'}`, '', btn);
    if (open) {
      const boss = st.bosses.length ? [...new Set(st.bosses)].map((b) => MONSTERS[b].name).join(', ') : '끝까지 버틴다';
      node('span', `${st.place} · ${Math.round(st.duration / 60 * 10) / 10}분 · ${boss}${n <= you.cleared ? ' · 넘김' : ''}`, '', btn);
    }
    btn.addEventListener('click', () => client?.start(n));
  }
  node('h3', `포가 화로  (금화 ${you.gold})`, '', hubBox);
  const forge = node('button', `장비 벼리기 — 금화 ${you.forge}`, 'stage', hubBox) as HTMLButtonElement;
  forge.disabled = you.gold < you.forge;
  forge.addEventListener('click', () => client?.forge());
  node('div', 'M 창 여닫기 · I 가방과 능력치 · 판에서 얻은 수련 경험, 금화, 장비는 남는다', 'dim', hubBox);
}

/** 판 안 레벨업: 셋 가운데 하나. 고르는 동안 세계가 멈춘다. */
function renderLevelUp(): void {
  const run = client?.you?.run;
  const key = run && run.choices.length ? `${run.level}:${run.choices.join()}:${run.weapons.map((w) => w.lv).join('')}` : '';
  if (key === '' || key === pickedKey) {
    levelBox.style.display = 'none';
    levelKey = '';
    return;
  }
  if (!run || key === levelKey) return;
  levelKey = key;
  levelBox.style.display = 'flex';
  const cards = levelBox.querySelector('.cards') as HTMLElement;
  cards.textContent = '';
  run.choices.forEach((id, i) => {
    const d = describeChoice(id, run.weapons, run.passives);
    const btn = node('button', '', 'card ' + d.kind, cards);
    node('i', d.tag, '', btn);
    node('b', d.title, '', btn);
    if (d.max > 0) node('em', '●'.repeat(d.lv) + '○'.repeat(d.max - d.lv), '', btn);
    node('span', d.text, '', btn);
    if (d.hint) node('small', d.hint, '', btn);
    node('kbd', String(i + 1), '', btn);
    btn.addEventListener('click', () => pick(i));
  });
  const again = levelBox.querySelector('.reroll') as HTMLButtonElement;
  again.textContent = `다시 뽑기 (R) · 남은 ${run.rerolls}번`;
  again.disabled = run.rerolls <= 0 || run.choices[0].startsWith('x:');
}

function reroll(): void {
  const run = client?.you?.run;
  if (!client || !run || run.rerolls <= 0 || levelKey === '') return;
  client.reroll();
}
(levelBox.querySelector('.reroll') as HTMLButtonElement).addEventListener('click', reroll);

function pick(i: number): void {
  const run = client?.you?.run;
  if (!client || !run || i >= run.choices.length || levelKey === '') return;
  pickedKey = levelKey;
  levelBox.style.display = 'none';
  client.pick(i);
}

function showResult(ev: Extract<GameEvent, { e: 'result' }>): void {
  const st = STAGES[ev.stage];
  resultBox.textContent = '';
  const box = node('div', '', 'box', resultBox);
  node('h2', ev.win ? `${ev.stage}편을 넘겼다` : '쓰러졌다', ev.win ? 'win' : 'lose', box);
  node('div', `${st.title} · ${st.place}`, 'dim', box);
  if (ev.win) for (const line of st.outro) node('p', line, '', box);
  const mm = Math.floor(ev.time / 60);
  const rows = [`버틴 시간  ${mm}분 ${ev.time % 60}초`, `처치  ${ev.kills}`, `금화  +${ev.gold}`, `수련 경험  +${ev.exp}`];
  if (ev.item) rows.push(`얻은 장비  ${ev.item}`);
  for (const r of rows) node('div', r, 'row', box);
  if (!ev.win) node('div', '능력치를 올리고 장비를 벼린 뒤 다시 나선다', 'dim', box);
  node('button', '마을로  (Enter)', '', box).addEventListener('click', () => (resultBox.style.display = 'none'));
  resultBox.style.display = 'flex';
  hubKey = '';
}

// ───────────────────────── 조작 ─────────────────────────

const keys = new Set<string>();
const mouse = { x: 0, y: 0, left: false, right: false };

addEventListener('keydown', (e) => {
  if (!client) return;
  if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
  if ((e.code === 'KeyI' || e.code === 'Tab') && !e.repeat) {
    bagOpen = !bagOpen;
    bagBox.style.display = bagOpen ? 'block' : 'none';
    bagKey = '';
    if (bagOpen) renderBag();
  }
  const saga = curr?.snap.saga ?? false;
  if (e.code === 'KeyH' && !e.repeat && client.floor > 0 && !saga) {
    client.recall(); // 일행 전체가 지상 마을로 돌아간다
    toast = { text: '마을로 귀환합니다', born: performance.now() };
  }
  if (saga && !e.repeat) {
    const now = performance.now();
    if (e.code === 'Digit1' || e.code === 'Numpad1') pick(0);
    if (e.code === 'Digit2' || e.code === 'Numpad2') pick(1);
    if (e.code === 'Digit3' || e.code === 'Numpad3') pick(2);
    if (e.code === 'KeyR') reroll();
    if (e.code === 'Enter' || e.code === 'NumpadEnter') resultBox.style.display = 'none';
    if (e.code === 'KeyM') {
      hubOpen = !hubOpen;
      hubKey = '';
    }
    if (e.code === 'KeyH' && curr?.snap.run) {
      // 판 접기는 두 번 눌러야 한다(잘못 누름 방지)
      if (now - leaveAsked < 2500) client.leave();
      else toast = { text: '판을 접으려면 H 를 한 번 더 (버틴 만큼만 받는다)', born: now };
      leaveAsked = now;
    }
  }
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  keys.clear();
  mouse.left = mouse.right = false;
});
canvas.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0) mouse.left = true;
  if (e.button === 2) mouse.right = true;
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) mouse.left = false;
  if (e.button === 2) mouse.right = false;
});
addEventListener('contextmenu', (e) => e.preventDefault());

setInterval(() => {
  if (!client || !curr) return;
  if (demo) {
    // 시연: 마을에 있으면 열린 편 가운데 가장 높은 편(또는 ?stage=N)으로 바로 나선다
    if (curr.snap.saga && !curr.snap.run && curr.snap.tick % 40 === 0) client.start(Number(new URLSearchParams(location.search).get('stage')) || Math.min(STAGE_COUNT, (client.you?.cleared ?? 0) + 1));
    return client.sendInput(botThink(client));
  }
  // 키와 마우스는 화면 방향 기준. 사선 화면이라 월드 방향으로 되돌려(unIso) 서버에 보낸다.
  const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const ky = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const mv = unIso(kx * ISO_W, ky * ISO_W * 0.5);
  const ml = Math.hypot(mv.x, mv.y) || 1;
  const aim = unIso(mouse.x - canvas.width / 2, mouse.y - (canvas.height / 2 - 20)); // 내 캐릭터는 항상 화면 중앙, 몸통 높이에서 겨눈다
  const al = Math.hypot(aim.x, aim.y) || 1;
  const skill = keys.has('KeyQ') || mouse.right ? 1 : keys.has('KeyE') || keys.has('Space') ? 2 : 0;
  client.sendInput({ mx: mv.x / ml, my: mv.y / ml, ax: aim.x / al, ay: aim.y / al, attack: mouse.left, skill });
}, TICK_MS);

// ───────────────────────── 가방 / 능력치 창 ─────────────────────────

function describe(it: Item): string {
  const parts: string[] = [];
  if (it.atk) parts.push(`공격 +${it.atk}`);
  if (it.def) parts.push(`방어 +${it.def}`);
  for (const k of Object.keys(it.stats) as StatKey[]) parts.push(`${STAT_NAME[k]} +${it.stats[k]}`);
  return parts.join(', ');
}

function renderBag(): void {
  const you = client?.you;
  if (!you) return;
  const key = JSON.stringify([you.base, you.statPoints, you.equip, you.bag, you.atk, you.def, you.gold]);
  const saga = curr?.snap.saga ?? false;
  if (key === bagKey) return; // 바뀐 게 없으면 다시 그리지 않는다(버튼 클릭이 씹히지 않게)
  bagKey = key;
  bagBox.textContent = '';
  const add = (tag: string, text: string, cls = '', parent: HTMLElement = bagBox) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    parent.appendChild(node);
    return node;
  };

  add('h3', `능력치  (남은 점수 ${you.statPoints})`);
  for (const k of Object.keys(STAT_NAME) as StatKey[]) {
    const row = add('div', '', 'row');
    add('span', `${STAT_NAME[k]}  ${you.base[k]}`, '', row);
    if (you.statPoints > 0) add('button', '+', '', row).addEventListener('click', () => client?.spend(k));
  }
  add('div', `공격력 ${you.atk} · 방어력 ${you.def}`, 'row dim');

  add('h3', '착용 중');
  for (const slot of Object.keys(SLOT_NAME) as Slot[]) {
    const it = you.equip[slot];
    const row = add('div', '', 'row');
    add('span', SLOT_NAME[slot], 'dim', row);
    const name = add('span', it ? `${it.name} (${describe(it)})` : '없음', it ? '' : 'dim', row);
    if (it) name.style.color = RARITY_COLOR[it.rarity];
  }

  add('h3', `가방  ${you.bag.length}칸  (누르면 착용)`);
  if (you.bag.length === 0) add('div', '비어 있음', 'dim');
  for (const it of you.bag) {
    const cur = you.equip[it.slot];
    const better = !cur || itemScore(it) > itemScore(cur);
    const btn = add('button', `${better ? '▲ ' : ''}[${SLOT_NAME[it.slot]}] ${it.name} · ${describe(it)}`, 'item');
    btn.style.color = RARITY_COLOR[it.rarity];
    btn.addEventListener('click', () => client?.equip(it.id));
    if (saga) {
      // 오른쪽 누름 = 판다
      btn.title = `오른쪽 누름: 금화 ${sellPrice(it)} 에 판다`;
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        client?.sell(it.id);
      });
    }
  }
  if (saga && you.bag.length) add('div', '왼쪽 누름 착용 · 오른쪽 누름 판매', 'dim');
}

// ───────────────────────── 맵 그림(층이 바뀔 때 한 번만 그려 둔다) ─────────────────────────

function buildMiniCanvas(map: GameMap): HTMLCanvasElement {
  const s = (miniScale = map.w > 100 ? 1 : 3);
  const cv = document.createElement('canvas');
  cv.width = map.w * s;
  cv.height = map.h * s;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = 'rgba(10,8,14,0.85)';
  g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#4a4260';
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      if (map.ground) g.fillStyle = GROUND_MINI_COLOR[map.ground[y * map.w + x]] ?? '#4a4260';
      if (map.ground && isWall(map, x, y)) g.globalAlpha = 0.45;
      if (map.ground || !isWall(map, x, y)) g.fillRect(x * s, y * s, s, s);
      g.globalAlpha = 1;
    }
  return cv;
}

// ───────────────────────── 그리기 ─────────────────────────

function resize(): void {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}
addEventListener('resize', resize);
resize();

function bar(x: number, y: number, w: number, h: number, ratio: number, color: string): void {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, ratio)) * w, h);
}

function text(s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left'): void {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function frame(now: number): void {
  loadSprites();
  requestAnimationFrame(frame);
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#07060a';
  ctx.fillRect(0, 0, W, H);
  const c = client;
  const f = curr;
  if (!c || !f || !c.map) return;
  const snap = f.snap;
  const map = c.map;
  if (map !== drawnMap) {
    drawnMap = map;
    // 손으로 만든 맵(마을)은 미리 구운 바닥 이미지와 장식물을 쓰고, 던전식 벽 블록은 그리지 않는다
    floor = map.props ? undefined : buildIsoFloor(map);
    walls = map.props ? [] : edgeWalls(map);
    if (map.name) banner = { text: map.name, born: now };
    faceDir.clear();
    miniCanvas = buildMiniCanvas(map);
  }

  // 서버는 초당 20번만 알려 주므로, 직전 상태와 지금 상태 사이를 부드럽게 이어 그린다(보간)
  const a = Math.min(1, (now - f.time) / TICK_MS);
  const at = (e: { id: number; x: number; y: number }) => {
    const p = prev?.pos.get(e.id);
    return p ? { x: p.x + (e.x - p.x) * a, y: p.y + (e.y - p.y) * a } : { x: e.x, y: e.y };
  };
  const me = snap.players.find((p) => p.id === c.id);
  if (me) cam = at(me);
  // 월드 -> 화면(사선 투영). 내 캐릭터 발밑이 화면 중앙.
  const sx = (x: number, y: number) => Math.round(isoX(x - cam.x, y - cam.y) + W / 2);
  const sy = (x: number, y: number) => Math.round(isoY(x - cam.x, y - cam.y) + H / 2);
  /** 월드 좌표계(바닥 평면)에서 도형을 그린다. 원은 바닥에 누운 타원이 된다. */
  const onGround = (wx: number, wy: number, draw: () => void) => {
    ctx.save();
    ctx.translate(sx(wx, wy), sy(wx, wy));
    ctx.transform(ISO_W / 2, ISO_H / 2, -ISO_W / 2, ISO_H / 2, 0, 0);
    draw();
    ctx.restore();
  };
  /** 바닥 평면의 경로만 만든다(선 굵기는 화면 px 그대로 쓰려고 변환을 풀고 칠한다) */
  const groundPath = (wx: number, wy: number, build: () => void) => {
    ctx.save();
    ctx.translate(sx(wx, wy), sy(wx, wy));
    ctx.transform(ISO_W / 2, ISO_H / 2, -ISO_W / 2, ISO_H / 2, 0, 0);
    ctx.beginPath();
    build();
    ctx.restore();
  };
  /** 월드 방향 -> 화면 방향 */
  const toScreenDir = (dx: number, dy: number) => ({ x: isoX(dx, dy), y: isoY(dx, dy) });

  if (floor) ctx.drawImage(floor.canvas, sx(0, 0) - floor.ox, sy(0, 0) - floor.oy);
  if (map.props) drawEnvGround(ctx, sx(0, 0), sy(0, 0), W, H);
  const env = map.props ? envSprites(ctx, map, sx, sy, W, H, me ? { x: W / 2, y: H / 2, depth: cam.x + cam.y } : undefined) : undefined;
  if (env) for (const u of env.under) u.draw();

  // 출구
  if (!snap.saga) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 300);
    const col = snap.open ? '120,230,255' : '255,80,80';
    onGround(map.exit.x, map.exit.y, () => {
      const grad = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1.6);
      grad.addColorStop(0, `rgba(${col},${0.55 + pulse * 0.25})`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
      ctx.fill();
    });
    groundPath(map.exit.x, map.exit.y, () => ctx.arc(0, 0, 0.7 + pulse * 0.1, 0, Math.PI * 2));
    ctx.strokeStyle = `rgba(${col},0.9)`;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(snap.open ? (snap.floor === VILLAGE_FLOOR ? '지하 입구' : '출구') : '봉인됨', sx(map.exit.x, map.exit.y), sy(map.exit.x, map.exit.y) + 5, 14, '#ffffff', 'center');
  }

  // 공격 예고: 바닥의 붉은 원 = 곧 그 범위를 친다. 원 밖으로 피하면 빗나간다.
  for (const m of snap.monsters) {
    if (m.state !== 'windup') continue;
    const def = MONSTERS[m.type];
    const p = at(m);
    const r = def.shot ? def.radius + 0.4 : def.range + def.radius;
    groundPath(p.x, p.y, () => ctx.arc(0, 0, r, 0, Math.PI * 2));
    ctx.fillStyle = `rgba(255,50,50,${0.14 + 0.1 * Math.sin(now / 40)})`;
    ctx.strokeStyle = 'rgba(255,80,80,0.85)';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
  }

  // 벽, 전리품, 요괴, 플레이어를 한데 모아 먼 쪽(x+y 가 작은 쪽)부터 그린다. 그래야 앞의 것이 뒤의 것을 가린다.
  const sprites: { depth: number; draw: () => void }[] = [];
  const movedFrom = (e: { id: number; x: number; y: number }) => {
    const b = prev?.pos.get(e.id);
    return b ? { dx: e.x - b.x, dy: e.y - b.y } : { dx: 0, dy: 0 };
  };
  const meDepth = me ? cam.x + cam.y : -1e9;
  if (env) sprites.push(...env.sorted);

  for (const w of walls) {
    const x = sx(w.x, w.y);
    const y = sy(w.x, w.y);
    if (x < -ISO_W || x > W + ISO_W || y < -ISO_H * 2 || y > H + WALL_H + ISO_H) continue;
    const depth = w.x + w.y + 1;
    // 내 캐릭터 앞을 가리는 벽은 반투명하게(사선 화면에서 벽 뒤에 숨어 안 보이는 일을 막는다)
    const hides = me && depth > meDepth && Math.abs(x - W / 2) < ISO_W * 1.1 && y - WALL_H < H / 2 && y + ISO_H > H / 2 - 70 && depth - meDepth < 4;
    sprites.push({ depth, draw: () => drawWall(ctx, map, w.x, w.y, x, y, now, hides ? 0.35 : 1) });
  }

  const onScreen = (x: number, y: number, pad: number) => x > -pad && x < W + pad && y > -pad && y < H + pad * 2;
  for (const d of snap.drops) {
    if (!onScreen(sx(d.x, d.y), sy(d.x, d.y), 30)) continue;
    if (d.kind === 'exp') {
      // 경험 구슬: 수가 많으므로 가볍게 그린다
      sprites.push({
        depth: d.x + d.y,
        draw: () => {
          const x = sx(d.x, d.y);
          const y = sy(d.x, d.y) - 6 + Math.sin(now / 250 + d.id) * 1.5;
          ctx.fillStyle = '#7fe9ff';
          ctx.beginPath();
          ctx.moveTo(x, y - 6);
          ctx.lineTo(x + 5, y);
          ctx.lineTo(x, y + 6);
          ctx.lineTo(x - 5, y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,40,60,0.8)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        },
      });
      continue;
    }
    sprites.push({
      depth: d.x + d.y,
      draw: () => {
        const x = sx(d.x, d.y);
        const gy = sy(d.x, d.y);
        const y = gy - 8 + Math.sin(now / 250 + d.id) * 2.5;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, gy + 3, 8, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = d.kind === 'gold' ? '#ffd84a' : d.kind === 'potion' ? '#ff5d73' : '#c98bff';
        ctx.beginPath();
        if (d.kind === 'item') {
          ctx.moveTo(x, y - 11);
          ctx.lineTo(x + 9, y);
          ctx.lineTo(x, y + 11);
          ctx.lineTo(x - 9, y);
          ctx.closePath();
        } else {
          ctx.arc(x, y, d.kind === 'gold' ? 6 : 8, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(x - 3, y - 4, 2.5, 2.5);
      },
    });
  }

  for (const m of snap.monsters) {
    const def = MONSTERS[m.type];
    const p = at(m);
    if (!onScreen(sx(p.x, p.y), sy(p.x, p.y), 160)) continue;
    const mv = movedFrom(m);
    const smx = toScreenDir(mv.dx, mv.dy).x; // 좌우 뒤집기는 화면 기준
    if (Math.abs(smx) > 0.3) faceDir.set(m.id, Math.sign(smx));
    const look = def.look ?? m.type; // 우두머리는 요괴 그림을 빌려 크기와 빛깔만 바꾼다
    const sc = def.scale ?? 1;
    const big = snap.run ? m.elite : def.hp >= 100; // 판에서는 정예, 우두머리만 이름과 체력을 띄운다
    sprites.push({
      depth: p.x + p.y,
      draw: () => {
        const x = sx(p.x, p.y);
        const y = sy(p.x, p.y);
        const moving = Math.hypot(mv.dx, mv.dy) > 0.01;
        if (sc !== 1 || def.hue) {
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(sc, sc);
          if (def.hue) ctx.filter = `hue-rotate(${def.hue}deg)`;
          drawMonster(ctx, 0, 0, look, faceDir.get(m.id) ?? 1, moving, now, true);
          ctx.restore();
        } else {
          drawMonster(ctx, x, y, look, faceDir.get(m.id) ?? 1, moving, now, m.state !== 'idle');
        }
        const top = y - figureHeight(look) * sc;
        const w = Math.max(30, def.radius * TILE * 2);
        if (big || (!snap.run && m.hp < m.maxHp)) bar(x - w / 2, top - 10, w, 4, m.hp / m.maxHp, '#e0483e');
        if (big) text(def.name, x, top - 15, 13, '#ffb3a8', 'center');
        if (m.state === 'windup') text('!', x, top - (big ? 32 : 16), 20, '#ff5a4a', 'center');
      },
    });
  }

  for (const pl of snap.players) {
    const p = at(pl);
    const mv = movedFrom(pl);
    const face = toScreenDir(pl.fx, pl.fy); // 보는 방향도 화면 기준으로 바꿔 넘긴다
    sprites.push({
      depth: p.x + p.y + 0.01,
      draw: () => {
        const x = sx(p.x, p.y);
        const y = sy(p.x, p.y);
        if (pl.id === c.id && pl.alive) {
          ctx.strokeStyle = 'rgba(255,255,255,0.55)'; // 내 캐릭터 발밑 표시
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(x, y, 19, 9, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawPlayer(ctx, x, y, pl.cls, CLASS_COLOR[pl.cls], face.x, face.y * 2, Math.hypot(mv.dx, mv.dy) > 0.01, now, pl.alive);
        const top = y - figureHeight(pl.cls);
        text(pl.name, x, top - 12, 13, pl.id === c.id ? '#ffffff' : '#cfc8dd', 'center');
        if (pl.alive) bar(x - 18, top - 8, 36, 4, pl.hp / pl.maxHp, '#58d06a');
      },
    });
  }

  // 투사체(땅 그림자 + 허리 높이로 떠서 날아간다)
  for (const pr of snap.projectiles) {
    const p = at(pr);
    sprites.push({
      depth: p.x + p.y,
      draw: () => {
        const x = sx(p.x, p.y);
        const gy = sy(p.x, p.y);
        const y = gy - 26;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(x, gy, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        const col = pr.team === 0 ? '160,230,255' : '255,110,90';
        const grad = ctx.createRadialGradient(x, y, 1, x, y, 11);
        grad.addColorStop(0, `rgba(${col},1)`);
        grad.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      },
    });
  }

  sprites.sort((s1, s2) => s1.depth - s2.depth);
  for (const s of sprites) s.draw();

  // 효과(베기 궤적, 폭발 고리) — 바닥에 눕혀 그린다
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    const t = (now - e.born) / e.life;
    if (t >= 1) {
      effects.splice(i, 1);
      continue;
    }
    if (e.kind === 'ring') {
      groundPath(e.x, e.y, () => ctx.arc(0, 0, e.r * (0.3 + 0.7 * t), 0, Math.PI * 2));
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 4;
      ctx.stroke();
    } else {
      groundPath(e.x, e.y, () => {
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, e.r, (e.dir ?? 0) - (e.half ?? 1), (e.dir ?? 0) + (e.half ?? 1));
        ctx.closePath();
      });
      ctx.globalAlpha = (1 - t) * 0.45;
      ctx.fillStyle = e.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 어둠(시야 가장자리)
  {
    const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  // 떠오르는 숫자 (y 를 1.1 만큼 빼 둔 값 = 머리 위. 사선 화면에선 화면 높이로 올린다)
  for (let i = floaters.length - 1; i >= 0; i--) {
    const fl = floaters[i];
    const t = (now - fl.born) / 800;
    if (t >= 1) {
      floaters.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = 1 - t * t;
    text(fl.text, sx(fl.x, fl.y), sy(fl.x, fl.y) - 30 - t * 34, fl.size, fl.color, 'center');
    ctx.globalAlpha = 1;
  }

  drawHud(now, snap, map, W, H);
}

function drawHud(now: number, snap: Snapshot, map: GameMap, W: number, H: number): void {
  const c = client;
  const you = c?.you;
  const me = snap.players.find((p) => p.id === c?.id);
  if (!c || !you || !me) return;

  // 좌하단: 내 상태
  const bx = 20;
  const by = H - 92;
  text(`${me.name}  ·  ${CLASSES[me.cls].name}  Lv ${me.level}`, bx, by - 8, 15, '#ffffff');
  bar(bx, by, 260, 18, me.hp / me.maxHp, '#d8453c');
  text(`${me.hp} / ${me.maxHp}`, bx + 130, by + 14, 12, '#ffffff', 'center');
  bar(bx, by + 24, 260, 14, me.mp / me.maxMp, '#3f7fe0');
  text(`${me.mp} / ${me.maxMp}`, bx + 130, by + 36, 11, '#ffffff', 'center');
  bar(bx, by + 44, 260, 5, you.exp / you.need, '#e8c15a');
  text(`금화 ${you.gold}`, bx, by + 70, 13, '#ffd84a');
  if (you.statPoints > 0) text(`능력치 점수 ${you.statPoints} (I 키)`, bx + 90, by + 70, 13, '#7dffa0');

  if (snap.saga) drawSagaHud(now, snap, W, H);
  // 하단 중앙: 행동 칸
  const cls = CLASSES[me.cls];
  const defs = [cls.attack, SKILLS[cls.skills[0]], SKILLS[cls.skills[1]]];
  const labels = ['좌클릭', 'Q / 우클릭', 'E / Space'];
  const size = 62;
  const gap = 10;
  const x0 = W / 2 - (size * 3 + gap * 2) / 2;
  defs.forEach((d, i) => {
    if (snap.saga) return; // 사가 모드의 칸은 drawSagaHud 가 그린다
    const x = x0 + i * (size + gap);
    const y = H - size - 34;
    const lack = me.mp < d.mp;
    ctx.fillStyle = 'rgba(16,13,23,0.9)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = lack ? '#5a3040' : CLASS_COLOR[me.cls];
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, size, size);
    text(d.name, x + size / 2, y + 28, 14, lack ? '#77708a' : '#ffffff', 'center');
    if (d.mp > 0) text(`영력 ${d.mp}`, x + size / 2, y + 48, 11, lack ? '#ff7a7a' : '#8fb8ff', 'center');
    const cd = you.cd[i];
    if (cd > 0.05 && d.cooldown >= 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(x, y + size * (1 - cd / d.cooldown), size, size * (cd / d.cooldown));
      text(cd.toFixed(1), x + size / 2, y + size / 2 + 8, 20, '#ffffff', 'center');
    }
    text(labels[i], x + size / 2, y + size + 16, 11, '#9a90ad', 'center');
  });

  // 상단 중앙: 목표
  if (snap.saga) {
    // drawSagaHud
  } else if (snap.floor === VILLAGE_FLOOR) {
    const zone = zoneAt(map, me.x, me.y);
    text(`${map.name ?? '지상'}${zone && zone !== map.name ? ` · ${zone}` : ''}`, W / 2, 30, 18, '#f0d48a', 'center');
    text(snap.open ? '지하 입구가 열렸다 — 창성 폐허 제단으로 모이자' : '동쪽 창성 폐허의 두억시니를 쓰러뜨려 지하 입구의 봉인을 풀자', W / 2, 52, 13, snap.open ? '#8fe9ff' : '#cfc8dd', 'center');
  } else {
    text(`지하 ${snap.floor}층`, W / 2, 30, 18, '#f0d48a', 'center');
    text(snap.open ? '출구가 열렸다 — 전원 출구로 모이자' : '수문장을 쓰러뜨려 출구의 봉인을 풀자', W / 2, 52, 13, snap.open ? '#8fe9ff' : '#cfc8dd', 'center');
    text('H : 마을로 귀환 (일행 전체)', W / 2, 72, 12, '#9a90ad', 'center');
  }

  // 좌상단: 일행
  snap.players.forEach((p, i) => {
    const y = 26 + i * 34;
    text(`${p.name}  Lv ${p.level}${p.alive ? '' : '  (쓰러짐)'}`, 20, y, 13, CLASS_COLOR[p.cls]);
    bar(20, y + 5, 130, 6, p.hp / p.maxHp, '#58d06a');
  });

  // 우상단: 지도
  if (miniCanvas) {
    const mx = W - miniCanvas.width - 16;
    const my = 16;
    ctx.drawImage(miniCanvas, mx, my);
    ctx.strokeStyle = '#4a4058';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx - 0.5, my - 0.5, miniCanvas.width + 1, miniCanvas.height + 1);
    const dot = (x: number, y: number, color: string, r: number) => {
      ctx.fillStyle = color;
      ctx.fillRect(mx + x * miniScale - r, my + y * miniScale - r, r * 2, r * 2);
    };
    dot(map.exit.x, map.exit.y, snap.open ? '#78e6ff' : '#ff5050', 3);
    for (const m of snap.monsters) dot(m.x, m.y, '#c05050', 1);
    for (const p of snap.players) dot(p.x, p.y, p.id === c.id ? '#ffffff' : CLASS_COLOR[p.cls], 2);
  }

  // 출구 방향 화살표(열렸을 때)
  if (snap.open && !snap.saga) {
    const dx = map.exit.x - cam.x;
    const dy = map.exit.y - cam.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) {
      const ang = Math.atan2(isoY(dx, dy), isoX(dx, dy)); // 화면 기준 방향
      ctx.save();
      ctx.translate(W / 2 + Math.cos(ang) * 110, H / 2 + Math.sin(ang) * 110);
      ctx.rotate(ang);
      ctx.fillStyle = '#8fe9ff';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -9);
      ctx.lineTo(-8, 9);
      ctx.fill();
      ctx.restore();
    }
  }

  // 알림
  const tb = (now - banner.born) / 2200;
  if (tb < 1) {
    ctx.globalAlpha = tb < 0.15 ? tb / 0.15 : 1 - (tb - 0.15) / 0.85;
    text(banner.text, W / 2, H * 0.3, 54, '#f0d48a', 'center');
    ctx.globalAlpha = 1;
  }
  if (now - toast.born < 3000) text(toast.text, W / 2, H - 150, 14, '#e2c8ff', 'center');
  if (!me.alive) {
    ctx.fillStyle = 'rgba(40,0,0,0.45)';
    ctx.fillRect(0, 0, W, H);
    text('쓰러졌다', W / 2, H / 2 - 10, 44, '#ff8a8a', 'center');
    text(snap.run ? '일행이 버티면 그 곁에서 다시 일어난다' : '곧 시작 지점에서 다시 일어난다', W / 2, H / 2 + 24, 15, '#e8e4f0', 'center');
  }
}

/** 사가 모드의 화면 글: 마을에서는 길잡이, 판에서는 시간, 판 레벨, 무공과 심법, 우두머리 체력 */
function drawSagaHud(now: number, snap: Snapshot, W: number, H: number): void {
  const you = client?.you;
  const me = snap.players.find((p) => p.id === client?.id);
  if (!you || !me) return;
  const run = snap.run;
  const mine = you.run;
  if (!run || !mine) {
    text('서관진 · 거점', W / 2, 30, 18, '#f0d48a', 'center');
    text(you.cleared >= STAGE_COUNT ? '열 편을 모두 넘겼다. 어느 편이든 다시 나설 수 있다' : `왼쪽 창에서 편을 골라 나선다 · 다음은 ${Math.min(STAGE_COUNT, you.cleared + 1)}편`, W / 2, 52, 13, '#cfc8dd', 'center');
    return;
  }
  const st = STAGES[run.stage];

  // 맨 위: 판 레벨 경험 줄
  bar(0, 0, W, 8, mine.exp / mine.need, '#58c8e8');
  text(`판 레벨 ${mine.level}`, W / 2, 26, 13, '#bff3ff', 'center');

  // 시간 / 우두머리
  const left = Math.max(0, st.duration - run.time);
  const clock = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  text(`${run.stage}편 · ${st.place}`, W / 2, 50, 15, '#f0d48a', 'center');
  if (!run.boss) text(clock, W / 2, 84, 30, left < 20 ? '#ff9a8a' : '#ffffff', 'center');
  text(`처치 ${mine.kills} · 금화 +${mine.gold}`, W / 2, run.boss ? 72 : 104, 12, '#9a90ad', 'center');

  // 우두머리, 정예의 체력
  const bosses = snap.monsters.filter((m) => m.elite && MONSTERS[m.type].patterns);
  bosses.slice(0, 2).forEach((b, i) => {
    const bw = Math.min(520, W * 0.5);
    const y = 96 + i * 34 + (run.boss ? 0 : 24);
    text(MONSTERS[b.type].name, W / 2, y, 15, '#ffb3a8', 'center');
    bar(W / 2 - bw / 2, y + 6, bw, 10, b.hp / b.maxHp, '#e0483e');
  });

  // 아래 가운데: 무공, 심법, 보법
  const size = 54;
  const gap = 8;
  const items: { name: string; lv: string; color: string; cd?: number }[] = [
    ...mine.weapons.map((w) => ({ name: WEAPONS[w.id].name, lv: WEAPONS[w.id].evolved ? '합' : `${w.lv}단`, color: WEAPONS[w.id].evolved ? '#ffd84a' : CLASS_COLOR[me.cls] })),
    ...Object.keys(mine.passives).map((k) => ({ name: PASSIVES[k].name, lv: `${mine.passives[k]}단`, color: '#9a90ad' })),
    { name: '보법', lv: 'Space', color: '#ffffff', cd: you.cd[2] },
  ];
  const x0 = W / 2 - (items.length * (size + gap) - gap) / 2;
  items.forEach((it, i) => {
    const x = x0 + i * (size + gap);
    const y = H - size - 22;
    ctx.fillStyle = 'rgba(16,13,23,0.9)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = it.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, size, size);
    text(it.name.length > 4 ? it.name.slice(0, 4) : it.name, x + size / 2, y + 24, it.name.length > 3 ? 11 : 13, '#ffffff', 'center');
    text(it.lv, x + size / 2, y + 43, 11, it.color, 'center');
    if (it.cd && it.cd > 0.05) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(x, y + size * (1 - it.cd / 4), size, size * (it.cd / 4));
      text(it.cd.toFixed(1), x + size / 2, y + size / 2 + 7, 18, '#ffffff', 'center');
    }
  });

  // 판을 여는 글(서술). 몇 초 뒤 사라진다.
  const ts = (now - story.born) / 9000;
  if (ts < 1) {
    ctx.globalAlpha = ts < 0.08 ? ts / 0.08 : ts > 0.8 ? (1 - ts) / 0.2 : 1;
    text(story.title, W / 2, H * 0.24, 30, '#f0d48a', 'center');
    story.lines.forEach((line, i) => text(line, W / 2, H * 0.24 + 34 + i * 24, i === 0 ? 14 : 16, i === 0 ? '#9a90ad' : '#e8e4f0', 'center'));
    ctx.globalAlpha = 1;
  }

  // 일행이 고르는 중(나는 이미 골랐다)
  if (run.wait > 0 && levelBox.style.display === 'none') text(`일행이 고르는 중 · ${run.wait}`, W / 2, H / 2 - 90, 18, '#bff3ff', 'center');
  text('H 두 번 : 판 접기', W - 16, H - 14, 11, '#6f6880', 'right');
}

requestAnimationFrame(frame);
