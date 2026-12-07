import type { GameMap, MapProp, Room } from './map.ts';
import { VILLAGE } from './village-data.ts';

let cached: GameMap | undefined;

export function buildVillageMap(): GameMap {
  if (cached) return cached;
  const { w, h } = VILLAGE;
  const tiles = new Uint8Array(w * h);
  const ground = new Uint8Array(w * h);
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
