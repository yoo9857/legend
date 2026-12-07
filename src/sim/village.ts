// 지상 마을 "서관진"과 그 외곽(논밭, 개울, 숲 가장자리, 공동묘지, 창성 폐허).
// 무작위 던전과 달리 손으로 배치한 고정 맵이다. 데이터(village-data.ts)는 tools/env 스크립트가 만든다.
// 서버와 클라이언트가 같은 데이터로 같은 맵을 만들기 때문에 맵은 네트워크로 보내지 않는다.
import type { GameMap, MapProp, Room } from './map.ts';
import { VILLAGE } from './village-data.ts';

let cached: GameMap | undefined;

/** 마을 맵. 바뀌지 않는 데이터라 한 번만 풀어서 같이 쓴다(읽기 전용). */
export function buildVillageMap(): GameMap {
  if (cached) return cached;
  const { w, h } = VILLAGE;
  const tiles = new Uint8Array(w * h);
  const ground = new Uint8Array(w * h);
  // 칸 부호화: 글자 = 'a' + (바닥 종류 * 2 + 걸을 수 있으면 1), 뒤의 숫자 = 반복 횟수
  let i = 0;
  for (const m of VILLAGE.cells.matchAll(/([a-z])(\d+)/g)) {
    const c = m[1].charCodeAt(0) - 97;
    const n = Number(m[2]);
    for (let k = 0; k < n; k++, i++) {
      tiles[i] = c & 1;
      ground[i] = c >> 1;
    }
  }
  if (i !== w * h) throw new Error(`서관진 맵 데이터가 손상됨 (${i} / ${w * h})`);
  const props: MapProp[] = VILLAGE.props.map(([k, x, y]) => ({ key: VILLAGE.keys[k], x, y }));
  const rooms: Room[] = VILLAGE.rooms.map(([name, x, y, rw, rh, safe]) => ({ x, y, w: rw, h: rh, name, safe: safe === 1 }));
  cached = {
    w,
    h,
    tiles,
    rooms,
    spawnRoom: 0,
    exitRoom: 1,
    spawn: { x: VILLAGE.spawn[0], y: VILLAGE.spawn[1] },
    exit: { x: VILLAGE.exit[0], y: VILLAGE.exit[1] },
    name: VILLAGE.name,
    ground,
    props,
    zones: VILLAGE.zones.map(([name, x0, y0, x1, y1]) => ({ name, x0, y0, x1, y1 })),
    guardian: 'ogre',
  };
  return cached;
}
