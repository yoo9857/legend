// 게임 콘텐츠 정의 (데이터). 밸런스 수치는 전부 여기서 조정한다. 시뮬레이션 코드는 이 표만 읽는다.
import type { Rng } from '../shared/rng.ts';
import type { ClassId, Item, Slot, StatKey, Stats } from '../sim/types.ts';

export type ActionDef = {
  name: string;
  kind: 'arc' | 'projectile' | 'heal' | 'dash';
  cooldown: number;
  mp: number;
  mult: number; // 공격력 배수
  range: number; // arc: 도달 거리 / projectile: 사거리 / heal: 반경 / dash: 이동 거리
  arcDeg?: number;
  speed?: number;
  count?: number;
  spreadDeg?: number;
  pierce?: number;
  explode?: number;
};

export type ClassDef = {
  name: string;
  main: StatKey; // 공격력에 반영되는 주 능력치
  base: Stats;
  growth: Stats; // 레벨업당 자동 상승
  attack: ActionDef;
  skills: [string, string];
};

export const CLASSES: Record<ClassId, ClassDef> = {
  blade: {
    name: '검객',
    main: 'might',
    base: { might: 8, vigor: 8, mind: 2, agility: 4 },
    growth: { might: 2, vigor: 2, mind: 0, agility: 1 },
    attack: { name: '베기', kind: 'arc', cooldown: 0.45, mp: 0, mult: 1, range: 1.5, arcDeg: 110 },
    skills: ['whirl', 'rush'],
  },
  archer: {
    name: '궁사',
    main: 'agility',
    base: { might: 4, vigor: 5, mind: 3, agility: 9 },
    growth: { might: 1, vigor: 1, mind: 0, agility: 3 },
    attack: { name: '사격', kind: 'projectile', cooldown: 0.55, mp: 0, mult: 0.85, range: 9, speed: 16 },
    skills: ['volley', 'pierce'],
  },
  mystic: {
    name: '술사',
    main: 'mind',
    base: { might: 2, vigor: 5, mind: 10, agility: 4 },
    growth: { might: 0, vigor: 1, mind: 3, agility: 1 },
    attack: { name: '영력탄', kind: 'projectile', cooldown: 0.6, mp: 0, mult: 0.8, range: 8, speed: 11 },
    skills: ['talisman', 'sanctuary'],
  },
};

export const SKILLS: Record<string, ActionDef> = {
  whirl: { name: '회전베기', kind: 'arc', cooldown: 4, mp: 8, mult: 1.6, range: 2, arcDeg: 360 },
  rush: { name: '돌진', kind: 'dash', cooldown: 6, mp: 10, mult: 1.8, range: 5 },
  volley: { name: '연사', kind: 'projectile', cooldown: 5, mp: 10, mult: 0.7, range: 9, speed: 14, count: 5, spreadDeg: 10 },
  pierce: { name: '관통시', kind: 'projectile', cooldown: 7, mp: 12, mult: 2, range: 12, speed: 18, pierce: 5 },
  talisman: { name: '폭부', kind: 'projectile', cooldown: 3, mp: 10, mult: 1.8, range: 8, speed: 10, explode: 2.2 },
  sanctuary: { name: '정화진', kind: 'heal', cooldown: 10, mp: 18, mult: 2.5, range: 5 },
};

export type MonsterDef = {
  name: string;
  hp: number;
  atk: number;
  def: number;
  speed: number;
  radius: number;
  aggro: number; // 인식 거리
  range: number; // 공격 거리
  windup: number; // 공격 예비동작(피할 수 있는 시간)
  cooldown: number;
  exp: number;
  shot?: number; // 있으면 원거리: 탄속
  // ── 아래는 사가 모드의 우두머리 ──
  look?: string; // 어떤 요괴 그림을 빌려 쓰는가
  scale?: number; // 그림 배율
  hue?: number; // 빛깔 돌리기(도)
  patterns?: BossPattern[]; // 차례로 되풀이하는 공격
};
export type BossPattern = 'slam' | 'burst' | 'summon' | 'charge';

export const MONSTERS: Record<string, MonsterDef> = {
  imp: { name: '잡귀', hp: 30, atk: 7, def: 1, speed: 3.2, radius: 0.35, aggro: 7, range: 1, windup: 0.35, cooldown: 1, exp: 8 },
  hound: { name: '불개', hp: 20, atk: 6, def: 0, speed: 4.6, radius: 0.3, aggro: 8, range: 0.9, windup: 0.25, cooldown: 0.8, exp: 10 },
  wraith: { name: '원귀', hp: 22, atk: 9, def: 0, speed: 2.6, radius: 0.35, aggro: 9, range: 6.5, windup: 0.5, cooldown: 1.6, exp: 12, shot: 8 },
  ogre: { name: '두억시니', hp: 160, atk: 14, def: 4, speed: 2.4, radius: 0.6, aggro: 9, range: 1.4, windup: 0.6, cooldown: 1.4, exp: 60 },
  serpent: { name: '이무기', hp: 600, atk: 22, def: 6, speed: 2.8, radius: 0.8, aggro: 11, range: 1.8, windup: 0.7, cooldown: 1.2, exp: 300 },
  // 사가 모드의 우두머리. 체력, 공격력에는 그 편의 배수가 곱해진다. 이름은 세계관/맞서는 자.md 를 따른다.
  b_ogre: { name: '큰 두억시니', hp: 900, atk: 16, def: 4, speed: 2.6, radius: 0.8, aggro: 99, range: 2, windup: 0.7, cooldown: 1.6, exp: 400, look: 'ogre', scale: 1.35, patterns: ['slam', 'summon'] },
  b_serpent: { name: '등룡곡의 이무기', hp: 1020, atk: 17, def: 5, speed: 3, radius: 0.9, aggro: 99, range: 2.2, windup: 0.7, cooldown: 1.5, exp: 500, look: 'serpent', scale: 1.3, patterns: ['charge', 'burst'] },
  seolsan: { name: '설산마', hp: 1140, atk: 17, def: 5, speed: 2.7, radius: 0.9, aggro: 99, range: 2.4, windup: 0.75, cooldown: 1.5, exp: 600, look: 'ogre', scale: 1.5, hue: 150, patterns: ['slam', 'burst', 'slam', 'summon'] },
  galgi: { name: '갈기수', hp: 1080, atk: 17, def: 4, speed: 3.6, radius: 0.85, aggro: 99, range: 2, windup: 0.6, cooldown: 1.3, exp: 700, look: 'hound', scale: 2.6, hue: 60, patterns: ['charge', 'charge', 'summon'] },
  gapryong: { name: '갑룡수', hp: 780, atk: 17, def: 7, speed: 2.9, radius: 0.95, aggro: 99, range: 2.4, windup: 0.7, cooldown: 1.5, exp: 700, look: 'serpent', scale: 1.5, hue: 40, patterns: ['slam', 'charge', 'burst'] },
  daewangho: { name: '대왕호', hp: 1200, atk: 18, def: 5, speed: 3.9, radius: 0.9, aggro: 99, range: 2.2, windup: 0.55, cooldown: 1.2, exp: 900, look: 'hound', scale: 3, hue: 200, patterns: ['charge', 'slam', 'charge', 'burst'] },
  suho: { name: '수호마장', hp: 780, atk: 17, def: 8, speed: 2.5, radius: 0.9, aggro: 99, range: 2.3, windup: 0.75, cooldown: 1.6, exp: 800, look: 'ogre', scale: 1.4, hue: 220, patterns: ['slam', 'slam', 'burst'] },
  jeoksal: { name: '적살마', hp: 1260, atk: 18, def: 5, speed: 3, radius: 0.85, aggro: 99, range: 2.4, windup: 0.65, cooldown: 1.3, exp: 1100, look: 'wraith', scale: 2, hue: 130, patterns: ['burst', 'charge', 'summon', 'slam'] },
  seogok: { name: '서곡마군', hp: 900, atk: 17, def: 5, speed: 2.9, radius: 0.85, aggro: 99, range: 2.2, windup: 0.65, cooldown: 1.4, exp: 1000, look: 'wraith', scale: 1.8, hue: 60, patterns: ['burst', 'summon', 'burst', 'charge'] },
  dongak: { name: '동악마군', hp: 960, atk: 18, def: 7, speed: 2.8, radius: 0.9, aggro: 99, range: 2.4, windup: 0.7, cooldown: 1.4, exp: 1000, look: 'ogre', scale: 1.6, hue: 280, patterns: ['slam', 'charge', 'slam', 'burst'] },
  heukcheon: { name: '흑천마존', hp: 1680, atk: 19, def: 7, speed: 3.2, radius: 0.95, aggro: 99, range: 2.6, windup: 0.6, cooldown: 1.1, exp: 2000, look: 'ogre', scale: 1.9, hue: 250, patterns: ['slam', 'burst', 'charge', 'summon', 'charge', 'burst'] },
};

/** 층별 일반 요괴 출현표 */
export function spawnTable(floor: number): string[] {
  const table = ['imp', 'imp', 'hound'];
  if (floor >= 2) table.push('wraith');
  if (floor >= 4) table.push('wraith', 'hound');
  return table;
}

/** 층의 수문장. 3층마다 우두머리. */
export function guardianOf(floor: number): string {
  return floor % 3 === 0 ? 'serpent' : 'ogre';
}

const RARITY = ['', '정련된 ', '신령한 ', '전설의 '];
const BASE_NAME: Record<Slot, string[]> = {
  weapon: ['무구', '법구'],
  armor: ['도포', '갑주'],
  charm: ['부적', '염주'],
};
const STAT_KEYS: StatKey[] = ['might', 'vigor', 'mind', 'agility'];

/** 전리품 생성: 등급 추첨 -> 부위 -> 기본 수치 -> 등급 수만큼 능력치 옵션 */
export function rollItem(rng: Rng, id: number, ilvl: number, minRarity = 0): Item {
  const r = rng.next();
  const rarity = Math.max(minRarity, r < 0.6 ? 0 : r < 0.87 ? 1 : r < 0.97 ? 2 : 3);
  const slot = rng.pick<Slot>(['weapon', 'armor', 'charm']);
  const power = ilvl * (1 + 0.35 * rarity);
  const stats: Partial<Stats> = {};
  const options = rarity + (slot === 'charm' ? 1 : 0);
  for (let i = 0; i < options; i++) {
    const key = rng.pick(STAT_KEYS);
    stats[key] = (stats[key] ?? 0) + rng.int(1, 1 + Math.ceil(ilvl / 2));
  }
  return {
    id,
    name: RARITY[rarity] + rng.pick(BASE_NAME[slot]),
    slot,
    rarity,
    ilvl,
    atk: slot === 'weapon' ? Math.round(3 + power * 2) : 0,
    def: slot === 'armor' ? Math.round(2 + power * 1.5) : 0,
    stats,
  };
}

/** 장비 비교용 점수 (자동 장착, UI 비교 화살표 등에 사용) */
export function itemScore(it: Item): number {
  let s = it.atk * 1.5 + it.def;
  for (const k of STAT_KEYS) s += (it.stats[k] ?? 0) * 1.2;
  return s;
}
