// 던전 생성 + 공간 질의(충돌, 시야, 길찾기).
// 서버와 클라이언트가 같은 시드로 같은 맵을 만들기 때문에 맵 데이터는 네트워크로 보내지 않는다.
import { Rng } from '../shared/rng.ts';
import type { Vec } from './types.ts';
import { buildVillageMap } from './village.ts';
import { STAGES, STAGE_FLOOR } from '../data/saga.ts';

export type Room = { x: number; y: number; w: number; h: number; name?: string; safe?: boolean }; // safe: 요괴를 두지 않는 방(마을 등)
/** 손으로 배치한 맵의 장식물(건물, 나무 등). key = public/assets/env/<key>.png, (x, y) = 그림의 원점(바닥 중심)이 놓이는 월드 좌표 */
export type MapProp = { key: string; x: number; y: number };
export type MapZone = { name: string; x0: number; y0: number; x1: number; y1: number };
export type GameMap = {
  w: number;
  h: number;
  tiles: Uint8Array; // 0 벽, 1 바닥
  rooms: Room[];
  spawnRoom: number;
  exitRoom: number;
  spawn: Vec;
  exit: Vec;
  // ── 아래는 손으로 만든 맵(마을)에만 있다. 무작위 던전에는 없다. ──
  name?: string;
  ground?: Uint8Array; // 바닥 종류(미니맵 색)
  props?: MapProp[];
  zones?: MapZone[]; // 앞의 것이 우선
  guardian?: string; // 수문장 종류를 맵이 정한다
  arena?: boolean; // 사가 모드의 판: 출구가 없는 열린 싸움터
  tint?: string; // 바닥 빛깔
};

/** 0층 = 지상 마을(서관진). 1층부터는 무작위 던전. */
export const VILLAGE_FLOOR = 0;

/** 층 번호로 맵을 만든다. 서버와 클라이언트가 같은 함수를 써서 같은 맵을 얻는다. */
export function buildFloorMap(seed: number, floor: number): GameMap {
  if (floor > STAGE_FLOOR) return buildArenaMap(floorSeed(seed, floor), STAGES[floor - STAGE_FLOOR]?.tint);
  return floor === VILLAGE_FLOOR ? buildVillageMap() : generateMap(floorSeed(seed, floor));
}

export const ARENA_SIZE = 64;

/** 사가 모드의 판: 벽으로 둘러싼 열린 싸움터. 드문드문 바위가 있다(가운데는 비운다). */
export function buildArenaMap(seed: number, tint?: string): GameMap {
  const rng = new Rng(seed);
  const n = ARENA_SIZE;
  const tiles = new Uint8Array(n * n);
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) tiles[y * n + x] = 1;
  const c = n / 2;
  for (let i = 0; i < 24; i++) {
    const x = rng.int(4, n - 5);
    const y = rng.int(4, n - 5);
    if (Math.hypot(x - c, y - c) < 6) continue;
    // 바위끼리 붙어서 막힌 주머니가 생기지 않게 둘레 한 칸이 모두 비어 있을 때만 놓는다
    let free = true;
    for (let dy = -1; dy <= 1 && free; dy++) for (let dx = -1; dx <= 1; dx++) if (tiles[(y + dy) * n + x + dx] === 0) free = false;
    if (free) tiles[y * n + x] = 0;
  }
  const room: Room = { x: 1, y: 1, w: n - 2, h: n - 2, safe: true };
  return { w: n, h: n, tiles, rooms: [room], spawnRoom: 0, exitRoom: 0, spawn: { x: c + 0.5, y: c + 0.5 }, exit: { x: c + 0.5, y: c + 0.5 }, arena: true, tint };
}

/** (x, y) 가 속한 구역 이름 */
export function zoneAt(map: GameMap, x: number, y: number): string | undefined {
  return map.zones?.find((z) => x >= z.x0 && x < z.x1 && y >= z.y0 && y < z.y1)?.name;
}

export const MAP_W = 64;
export const MAP_H = 48;

export function floorSeed(seed: number, floor: number): number {
  return (seed ^ Math.imul(floor, 0x9e3779b1)) >>> 0;
}

export const roomCenter = (r: Room): Vec => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** 방 흩뿌리기 -> 최근접 연결(끊긴 방 없음) -> 순환로 추가 -> 시작방에서 가장 먼 방이 출구 */
export function generateMap(seed: number): GameMap {
  const rng = new Rng(seed);
  const w = MAP_W;
  const h = MAP_H;
  const tiles = new Uint8Array(w * h);
  const carve = (x: number, y: number) => {
    if (x > 0 && y > 0 && x < w - 1 && y < h - 1) tiles[y * w + x] = 1;
  };

  const rooms: Room[] = [];
  for (let i = 0; i < 80 && rooms.length < 10; i++) {
    const rw = rng.int(6, 11);
    const rh = rng.int(5, 9);
    const x = rng.int(2, w - rw - 3);
    const y = rng.int(2, h - rh - 3);
    if (rooms.some((r) => x < r.x + r.w + 2 && x + rw + 2 > r.x && y < r.y + r.h + 2 && y + rh + 2 > r.y)) continue;
    rooms.push({ x, y, w: rw, h: rh });
    for (let ty = y; ty < y + rh; ty++) for (let tx = x; tx < x + rw; tx++) carve(tx, ty);
  }

  // 2칸 폭 ㄱ자 통로
  const corridor = (a: Room, b: Room) => {
    const ca = roomCenter(a);
    const cb = roomCenter(b);
    let x = Math.floor(ca.x);
    let y = Math.floor(ca.y);
    const tx = Math.floor(cb.x);
    const ty = Math.floor(cb.y);
    const brush = () => {
      carve(x, y);
      carve(x + 1, y);
      carve(x, y + 1);
      carve(x + 1, y + 1);
    };
    const horizontalFirst = rng.chance(0.5);
    const walkX = () => {
      while (x !== tx) {
        x += Math.sign(tx - x);
        brush();
      }
    };
    const walkY = () => {
      while (y !== ty) {
        y += Math.sign(ty - y);
        brush();
      }
    };
    brush();
    if (horizontalFirst) {
      walkX();
      walkY();
    } else {
      walkY();
      walkX();
    }
  };

  const d2 = (a: Room, b: Room) => {
    const ca = roomCenter(a);
    const cb = roomCenter(b);
    return (ca.x - cb.x) ** 2 + (ca.y - cb.y) ** 2;
  };

  const linked = [0];
  const rest = rooms.map((_, i) => i).slice(1);
  while (rest.length) {
    let bestA = 0;
    let bestB = 0;
    let best = Infinity;
    for (const a of linked) {
      for (let j = 0; j < rest.length; j++) {
        const d = d2(rooms[a], rooms[rest[j]]);
        if (d < best) {
          best = d;
          bestA = a;
          bestB = j;
        }
      }
    }
    corridor(rooms[bestA], rooms[rest[bestB]]);
    linked.push(rest[bestB]);
    rest.splice(bestB, 1);
  }
  for (let i = 0; i < 2 && rooms.length > 2; i++) {
    const a = rng.int(0, rooms.length - 1);
    const b = rng.int(0, rooms.length - 1);
    if (a !== b) corridor(rooms[a], rooms[b]);
  }

  let exitRoom = 0;
  let far = -1;
  for (let i = 1; i < rooms.length; i++) {
    const d = d2(rooms[0], rooms[i]);
    if (d > far) {
      far = d;
      exitRoom = i;
    }
  }

  return { w, h, tiles, rooms, spawnRoom: 0, exitRoom, spawn: roomCenter(rooms[0]), exit: roomCenter(rooms[exitRoom]) };
}

export function isWall(map: GameMap, tx: number, ty: number): boolean {
  return tx < 0 || ty < 0 || tx >= map.w || ty >= map.h || map.tiles[ty * map.w + tx] === 0;
}

/** 원(x, y, r)이 벽과 겹치는가 */
export function blocked(map: GameMap, x: number, y: number, r: number): boolean {
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      if (!isWall(map, tx, ty)) continue;
      const nx = Math.max(tx, Math.min(x, tx + 1));
      const ny = Math.max(ty, Math.min(y, ty + 1));
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
  }
  return false;
}

const NUDGE = 0.5; // 모서리 비켜가기를 시도하는 최대 거리

/**
 * 축을 나눠 이동해 벽을 따라 미끄러진다. 조금이라도 움직였으면 true.
 * 거의 직선으로 가다 모서리에 걸리면(통로 입구 등) 뚫린 쪽으로 옆걸음해 비켜간다.
 */
export function moveCircle(map: GameMap, pos: Vec, dx: number, dy: number, r: number): boolean {
  let moved = false;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (dx !== 0) {
    if (!blocked(map, pos.x + dx, pos.y, r)) {
      pos.x += dx;
      moved = true;
    } else if (ay < ax * 0.3) {
      for (const s of [1, -1]) {
        if (blocked(map, pos.x + dx, pos.y + s * NUDGE, r) || blocked(map, pos.x, pos.y + s * ax, r)) continue;
        pos.y += s * ax;
        return true;
      }
    }
  }
  if (dy !== 0) {
    if (!blocked(map, pos.x, pos.y + dy, r)) {
      pos.y += dy;
      moved = true;
    } else if (ax < ay * 0.3) {
      for (const s of [1, -1]) {
        if (blocked(map, pos.x + s * NUDGE, pos.y + dy, r) || blocked(map, pos.x + s * ay, pos.y, r)) continue;
        pos.x += s * ay;
        return true;
      }
    }
  }
  return moved;
}

/**
 * a 에서 b 까지 직선이 벽에 막히지 않는가. 선분이 지나는 타일을 하나도 빠짐없이 검사한다(DDA).
 * 표본을 띄엄띄엄 찍으면 모서리를 건너뛰어 "보이는데 화살은 벽에 맞는" 상황이 생긴다.
 */
export function lineOfSight(map: GameMap, a: Vec, b: Vec): boolean {
  let tx = Math.floor(a.x);
  let ty = Math.floor(a.y);
  const ex = Math.floor(b.x);
  const ey = Math.floor(b.y);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const stepX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const stepY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let nextX = dx !== 0 ? (sx > 0 ? tx + 1 - a.x : a.x - tx) * stepX : Infinity;
  let nextY = dy !== 0 ? (sy > 0 ? ty + 1 - a.y : a.y - ty) * stepY : Infinity;
  for (let i = 0; i < map.w + map.h; i++) {
    if (isWall(map, tx, ty)) return false;
    if (tx === ex && ty === ey) return true;
    if (nextX < nextY) {
      nextX += stepX;
      tx += sx;
    } else {
      nextY += stepY;
      ty += sy;
    }
  }
  return false;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** A* (4방향, 이진 힙). 시작 칸을 뺀 경유점(타일 중심) 목록을 돌려준다. 길이 없으면 빈 배열. */
export function findPath(map: GameMap, from: Vec, to: Vec, limit = 4000): Vec[] {
  const w = map.w;
  const sx = Math.floor(from.x);
  const sy = Math.floor(from.y);
  const gx = Math.floor(to.x);
  const gy = Math.floor(to.y);
  if (isWall(map, sx, sy) || isWall(map, gx, gy)) return [];
  const start = sy * w + sx;
  const goal = gy * w + gx;
  if (start === goal) return [{ x: to.x, y: to.y }];

  const size = w * map.h;
  const g = new Float32Array(size).fill(Infinity);
  const f = new Float32Array(size);
  const came = new Int32Array(size).fill(-1);
  const heap: number[] = [];
  const push = (n: number) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (f[heap[p]] <= f[heap[i]]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = (): number => {
    const top = heap[0];
    const last = heap.pop() as number;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && f[heap[l]] < f[heap[m]]) m = l;
        if (r < heap.length && f[heap[r]] < f[heap[m]]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  g[start] = 0;
  f[start] = Math.abs(sx - gx) + Math.abs(sy - gy);
  push(start);
  let expanded = 0;
  while (heap.length && expanded++ < limit) {
    const cur = pop();
    if (cur === goal) {
      const path: Vec[] = [];
      for (let n = goal; n !== start; n = came[n]) path.push({ x: (n % w) + 0.5, y: Math.floor(n / w) + 0.5 });
      path.reverse();
      path[path.length - 1] = { x: to.x, y: to.y };
      return path;
    }
    const cx = cur % w;
    const cy = (cur - cx) / w;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (isWall(map, nx, ny)) continue;
      const n = ny * w + nx;
      const ng = g[cur] + 1;
      if (ng < g[n]) {
        g[n] = ng;
        f[n] = ng + Math.abs(nx - gx) + Math.abs(ny - gy);
        came[n] = cur;
        push(n);
      }
    }
  }
  return [];
}
