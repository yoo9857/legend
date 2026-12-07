// 사가(서바이벌) 모드의 콘텐츠 표: 판 안에서 자동으로 나가는 무공, 심법(패시브), 열 편의 판 구성.
// 이름과 줄기는 세계관 폴더를 따른다. 밸런스 수치는 전부 여기서 조정한다.
import type { ClassId } from '../sim/types.ts';

// ───────────────────────── 무공 (자동 공격) ─────────────────────────

export type WKind = 'arc' | 'shot' | 'bomb' | 'aura' | 'orbit';
export type WStat = {
  cd: number; // 재사용(초)
  mult: number; // 공격력 배수
  range: number; // arc/aura: 반경, shot/bomb: 사거리, orbit: 도는 반경
  arcDeg: number;
  speed: number; // 탄속. orbit 은 초당 회전(rad)
  count: number;
  spreadDeg: number;
  pierce: number;
  explode: number; // 폭발 반경
  heal: number; // aura: 한 번 울릴 때 최대 체력의 0.5% x heal 회복
};
export type WeaponDef = {
  name: string;
  path: string;
  kind: WKind;
  desc: string;
  base: Partial<WStat>;
  up: Partial<WStat>[];
  evolve?: { with: string; to: string }; // 끝 단계에서 이 심법을 지니고 있으면 합쳐져 to 가 된다
  evolved?: boolean; // 합쳐진 무공. 단계가 없고 선택지에 바로 나오지 않는다.
};

export const WEAPON_MAX = 6;
export const WEAPON_SLOTS = 4;
export const PASSIVE_MAX = 5;
export const PASSIVE_SLOTS = 4;

export const WEAPONS: Record<string, WeaponDef> = {
  dan: {
    name: '단절', path: '검로', kind: 'arc', desc: '가까운 적 쪽으로 한 칼 벤다',
    base: { cd: 0.9, mult: 1.2, range: 1.9, arcDeg: 120 },
    up: [{ mult: 0.3 }, { range: 0.3, arcDeg: 20 }, { mult: 0.3 }, { cd: -0.15 }, { mult: 0.5, arcDeg: 40 }],
    evolve: { with: 'haste', to: 'dan2' },
  },
  hoe: {
    name: '회환', path: '검로', kind: 'arc', desc: '몸을 돌려 둘레를 모두 벤다',
    base: { cd: 3.2, mult: 1.5, range: 2.3, arcDeg: 360 },
    up: [{ mult: 0.3 }, { range: 0.4 }, { cd: -0.5 }, { mult: 0.4 }, { range: 0.5, cd: -0.4 }],
    evolve: { with: 'area', to: 'hoe2' },
  },
  yuseong: {
    name: '유성', path: '궁로', kind: 'shot', desc: '가까운 적에게 화살 한 발',
    base: { cd: 0.75, mult: 1, range: 10, speed: 16, count: 1, spreadDeg: 8 },
    up: [{ mult: 0.25 }, { count: 1 }, { pierce: 1 }, { cd: -0.12 }, { count: 1, mult: 0.25 }],
    evolve: { with: 'crit', to: 'yuseong2' },
  },
  sansi: {
    name: '산시', path: '궁로', kind: 'shot', desc: '부채꼴로 여러 발을 흩어 쏜다',
    base: { cd: 2.6, mult: 0.7, range: 8, speed: 14, count: 5, spreadDeg: 12 },
    up: [{ count: 2 }, { mult: 0.2 }, { cd: -0.4 }, { count: 2 }, { mult: 0.3, pierce: 1 }],
    evolve: { with: 'speed', to: 'sansi2' },
  },
  gwantong: {
    name: '관통', path: '궁로', kind: 'shot', desc: '줄지어 선 적을 모두 꿰뚫는다',
    base: { cd: 3.5, mult: 2.4, range: 14, speed: 20, count: 1, spreadDeg: 10, pierce: 99 },
    up: [{ mult: 0.5 }, { cd: -0.5 }, { mult: 0.6 }, { count: 1 }, { cd: -0.6, mult: 0.6 }],
    evolve: { with: 'might', to: 'gwantong2' },
  },
  yeongtan: {
    name: '영탄', path: '주로', kind: 'bomb', desc: '닿으면 작게 터지는 영력 덩이',
    base: { cd: 0.9, mult: 1, range: 9, speed: 11, count: 1, spreadDeg: 14, explode: 1.1 },
    up: [{ mult: 0.25 }, { explode: 0.3 }, { count: 1 }, { cd: -0.15 }, { mult: 0.3, explode: 0.3 }],
    evolve: { with: 'exp', to: 'yeongtan2' },
  },
  pokbu: {
    name: '폭부', path: '주로', kind: 'bomb', desc: '크게 터지는 부적을 던진다',
    base: { cd: 3, mult: 2, range: 8, speed: 10, count: 1, spreadDeg: 18, explode: 2.2 },
    up: [{ mult: 0.4 }, { explode: 0.4 }, { count: 1 }, { cd: -0.5 }, { mult: 0.6, explode: 0.4 }],
    evolve: { with: 'magnet', to: 'pokbu2' },
  },
  jeonghwa: {
    name: '정화진', path: '주로', kind: 'aura', desc: '발밑의 원이 적을 씻고 일행을 낫게 한다',
    base: { cd: 1, mult: 0.45, range: 2.4, heal: 1 },
    up: [{ range: 0.4 }, { mult: 0.15 }, { heal: 1 }, { range: 0.4 }, { mult: 0.25, cd: -0.2 }],
    evolve: { with: 'vigor', to: 'jeonghwa2' },
  },
  gwebong: {
    name: '궤봉', path: '주로', kind: 'orbit', desc: '궤에서 나온 혼불이 둘레를 돈다',
    base: { mult: 0.7, range: 2, count: 2, speed: 3 },
    up: [{ count: 1 }, { mult: 0.2 }, { range: 0.4 }, { count: 1 }, { mult: 0.3, speed: 1 }],
    evolve: { with: 'armor', to: 'gwebong2' },
  },
  dan2: { name: '연환단절', path: '검로', kind: 'arc', desc: '쉬지 않고 넓게 벤다', evolved: true, up: [], base: { cd: 0.4, mult: 3.2, range: 2.8, arcDeg: 200 } },
  hoe2: { name: '선풍회환', path: '검로', kind: 'arc', desc: '큰 회오리가 둘레를 쓸어 낸다', evolved: true, up: [], base: { cd: 1.3, mult: 4, range: 4.4, arcDeg: 360 } },
  yuseong2: { name: '유성우', path: '궁로', kind: 'shot', desc: '꿰뚫는 화살 다섯 발을 잇달아 쏜다', evolved: true, up: [], base: { cd: 0.3, mult: 2, range: 11, speed: 18, count: 5, spreadDeg: 7, pierce: 3 } },
  sansi2: { name: '만천산시', path: '궁로', kind: 'shot', desc: '사방으로 화살을 흩뿌린다', evolved: true, up: [], base: { cd: 1.3, mult: 1.9, range: 9, speed: 15, count: 18, spreadDeg: 20, pierce: 2 } },
  gwantong2: { name: '파진관통', path: '궁로', kind: 'shot', desc: '진을 깨는 굵은 세 줄기', evolved: true, up: [], base: { cd: 1.4, mult: 6.5, range: 16, speed: 22, count: 3, spreadDeg: 12, pierce: 99 } },
  yeongtan2: { name: '연쇄영탄', path: '주로', kind: 'bomb', desc: '크게 터지는 영력 덩이 넷', evolved: true, up: [], base: { cd: 0.42, mult: 2.4, range: 10, speed: 13, count: 4, spreadDeg: 16, explode: 2.2 } },
  pokbu2: { name: '천뢰폭부', path: '주로', kind: 'bomb', desc: '벼락 같은 부적 넷이 넓게 터진다', evolved: true, up: [], base: { cd: 1.3, mult: 5.2, range: 9, speed: 12, count: 4, spreadDeg: 24, explode: 3.8 } },
  jeonghwa2: { name: '대정화진', path: '주로', kind: 'aura', desc: '넓은 원이 쉬지 않고 씻고 낫게 한다', evolved: true, up: [], base: { cd: 0.5, mult: 1.3, range: 4.6, heal: 3 } },
  gwebong2: { name: '혼불진', path: '주로', kind: 'orbit', desc: '혼불 여덟이 넓게 돈다', evolved: true, up: [], base: { mult: 2.2, range: 3.2, count: 8, speed: 5 } },
};

/** 판에서 한 번에 다시 뽑을 수 있는 횟수 */
export const REROLLS = 2;

/** 역할마다 들고 시작하는 무공 */
export const STARTER: Record<ClassId, string> = { blade: 'dan', archer: 'yuseong', mystic: 'yeongtan' };

const ZERO: WStat = { cd: 0, mult: 0, range: 0, arcDeg: 0, speed: 0, count: 0, spreadDeg: 0, pierce: 0, explode: 0, heal: 0 };
const statCache = new Map<string, WStat>();

/** 단계(1~WEAPON_MAX)의 수치 = 기본 + 그 단계까지의 오름폭 합 */
export function weaponStat(id: string, lv: number): WStat {
  const key = id + lv;
  let s = statCache.get(key);
  if (!s) {
    const def = WEAPONS[id];
    s = { ...ZERO, ...def.base };
    for (let i = 0; i < lv - 1 && i < def.up.length; i++) for (const k of Object.keys(def.up[i]) as (keyof WStat)[]) s[k] += def.up[i][k] ?? 0;
    statCache.set(key, s);
  }
  return s;
}

const UP_TEXT: Record<keyof WStat, (v: number) => string> = {
  cd: (v) => `재사용 ${v.toFixed(2).replace(/0$/, '')}초`,
  mult: (v) => `피해 +${Math.round(v * 100)}%`,
  range: (v) => `범위 +${v}`,
  arcDeg: (v) => `각도 +${v}°`,
  speed: () => '더 빠르게',
  count: (v) => `개수 +${v}`,
  spreadDeg: () => '',
  pierce: (v) => `관통 +${v}`,
  explode: (v) => `폭발 범위 +${v}`,
  heal: (v) => `회복 +${v}`,
};

/** 그 단계로 오를 때 달라지는 점을 글로 */
export function weaponUpText(id: string, lv: number): string {
  const def = WEAPONS[id];
  if (lv <= 1) return def.desc;
  const up = def.up[lv - 2] ?? {};
  return (Object.keys(up) as (keyof WStat)[]).map((k) => UP_TEXT[k](up[k] ?? 0)).filter(Boolean).join(', ');
}

// ───────────────────────── 심법 (패시브) ─────────────────────────

export type PassiveDef = { name: string; desc: string };
export const PASSIVES: Record<string, PassiveDef> = {
  might: { name: '근골', desc: '피해 +12%' },
  haste: { name: '정심수', desc: '재사용 시간 -7%' },
  area: { name: '유황', desc: '공격 범위 +10%' },
  speed: { name: '답운혜', desc: '이동 속도 +7%' },
  vigor: { name: '산삼', desc: '최대 체력 +15%, 회복 증가' },
  armor: { name: '창린갑', desc: '받는 피해 -7%' },
  magnet: { name: '계수나무 가지', desc: '줍는 범위 +35%' },
  crit: { name: '주작깃', desc: '치명타 확률 +7%' },
  exp: { name: '석이', desc: '얻는 경험 +10%' },
};

export type RunMods = { dmg: number; cd: number; area: number; speed: number; hp: number; regen: number; armor: number; magnet: number; crit: number; exp: number };

export function runMods(passives: Record<string, number>): RunMods {
  const l = (k: string) => passives[k] ?? 0;
  return {
    dmg: 1 + 0.12 * l('might'),
    cd: Math.pow(0.93, l('haste')),
    area: 1 + 0.1 * l('area'),
    speed: 1 + 0.07 * l('speed'),
    hp: 1 + 0.15 * l('vigor'),
    regen: 0.0025 * l('vigor'),
    armor: 1 - 0.07 * l('armor'),
    magnet: 1 + 0.35 * l('magnet'),
    crit: 0.07 * l('crit'),
    exp: 1 + 0.1 * l('exp'),
  };
}

/** 판 안 레벨업에 필요한 경험 */
export const runNeed = (level: number) => 30 + level * 24;

export type ChoiceCard = { title: string; tag: string; text: string; hint: string; lv: number; max: number; kind: 'weapon' | 'passive' | 'evolve' | 'supply' };

export function describeChoice(id: string, weapons: { id: string; lv: number }[], passives: Record<string, number>): ChoiceCard {
  const [kind, key] = id.split(':');
  if (kind === 'e') {
    const from = WEAPONS[key];
    const to = WEAPONS[from.evolve?.to ?? key];
    return { title: to.name, tag: `무공의 합 · ${from.name} + ${PASSIVES[from.evolve?.with ?? '']?.name ?? ''}`, text: to.desc, hint: '', lv: 0, max: 0, kind: 'evolve' };
  }
  if (kind === 'w') {
    const lv = (weapons.find((w) => w.id === key)?.lv ?? 0) + 1;
    const def = WEAPONS[key];
    const ev = def.evolve;
    const hint = ev ? `끝 단계에서 ${PASSIVES[ev.with].name}${passives[ev.with] ? '(지님)' : ''}와 합쳐 ${WEAPONS[ev.to].name}` : '';
    return { title: def.name, tag: lv === 1 ? `새 무공 · ${def.path}` : def.path, text: weaponUpText(key, lv), hint, lv, max: WEAPON_MAX, kind: 'weapon' };
  }
  if (kind === 'p') {
    const lv = (passives[key] ?? 0) + 1;
    const pair = Object.values(WEAPONS).find((w) => w.evolve?.with === key);
    return { title: PASSIVES[key].name, tag: lv === 1 ? '새 심법' : '심법', text: PASSIVES[key].desc, hint: pair ? `${pair.name}의 합에 든다` : '', lv, max: PASSIVE_MAX, kind: 'passive' };
  }
  const supply = { hint: '', lv: 0, max: 0, kind: 'supply' as const };
  return key === 'gold' ? { title: '금화', tag: '보급', text: '금화를 얻는다', ...supply } : { title: '숨 고르기', tag: '보급', text: '체력을 30% 회복한다', ...supply };
}

// ───────────────────────── 열 편 (판) ─────────────────────────

export type StageDef = {
  title: string; // 편의 주제 (세계관/시놉시스-열편.md)
  place: string;
  intro: string[]; // 서술만. 대사는 없다.
  outro: string[];
  duration: number; // 버티는 시간(초). 지나면 우두머리가 나온다. 우두머리가 없으면 그대로 끝.
  hp: number; // 요괴 체력 배수
  atk: number; // 요괴 공격력 배수
  base: number; // 시작 때 한꺼번에 살아 있는 요괴 수
  grow: number; // 초당 늘어나는 수
  cap: number;
  waves: { t: number; types: string[] }[]; // 그 시각부터의 출현표
  elites: { t: number; type: string }[];
  bosses: string[];
  exp: number; // 깨면 받는 수련 경험
  gold: number;
  tint: string; // 바닥 빛깔
};

export const STAGE_COUNT = 10;
/** 판의 맵 번호 = STAGE_FLOOR + 편 */
export const STAGE_FLOOR = 100;

export const STAGES: Record<number, StageDef> = {
  1: {
    title: '남은 이름은 조각뿐이다', place: '서관진 바깥 들',
    intro: ['천문이 세 사람을 한 길로 보냈다.', '마을 밖에 마물이 늘었다. 사람들이 찾는 월혼도는 부러진 짝의 조각이다.'],
    outro: ['아래로 가려면 증표가 먼저라고 한다.'],
    duration: 150, hp: 1, atk: 1, base: 10, grow: 0.3, cap: 70,
    waves: [{ t: 0, types: ['imp'] }, { t: 45, types: ['imp', 'imp', 'hound'] }, { t: 100, types: ['imp', 'hound', 'wraith'] }],
    elites: [{ t: 80, type: 'ogre' }],
    bosses: ['b_ogre'], exp: 140, gold: 40, tint: 'rgba(70,110,60,0.22)',
  },
  2: {
    title: '봉인된 성이 문을 숨긴다', place: '등룡곡',
    intro: ['길이 창성으로 이어진다. 봉인된 뒤로 죽음의 땅이다.', '등룡곡의 창성굴은 열리지 않는다.'],
    outro: ['문은 설산마의 재료와 유황으로 만든 폭약이라야 열린다고 한다.'],
    duration: 170, hp: 1.6, atk: 1.25, base: 12, grow: 0.34, cap: 85,
    waves: [{ t: 0, types: ['imp', 'hound'] }, { t: 50, types: ['imp', 'hound', 'wraith'] }, { t: 120, types: ['hound', 'wraith', 'imp', 'ogre'] }],
    elites: [{ t: 70, type: 'ogre' }, { t: 130, type: 'ogre' }],
    bosses: ['b_serpent'], exp: 240, gold: 60, tint: 'rgba(90,80,60,0.22)',
  },
  3: {
    title: '문은 재료로 열린다', place: '설산마의 산',
    intro: ['폭약에는 설산마의 재료가 든다.', '포 씨는 화로 앞에서 기다린다.'],
    outro: ['폭약으로 창성굴 문이 열린다. 아들은 굴 안에 있다.'],
    duration: 180, hp: 2.3, atk: 1.5, base: 13, grow: 0.36, cap: 95,
    waves: [{ t: 0, types: ['imp', 'wraith'] }, { t: 60, types: ['imp', 'wraith', 'hound', 'hound'] }, { t: 130, types: ['wraith', 'hound', 'ogre'] }],
    elites: [{ t: 60, type: 'ogre' }, { t: 120, type: 'serpent' }],
    bosses: ['seolsan'], exp: 360, gold: 80, tint: 'rgba(170,190,220,0.2)',
  },
  4: {
    title: '저주받은 돌은 물로 가른다', place: '청림곡',
    intro: ['천성석을 가르려면 정심수가 있어야 한다.', '청림곡의 갈기수가 죽으면 계수나무 가지가 떨어진다.'],
    outro: ['가지가 물이 있는 곳을 가리킨다.'],
    duration: 190, hp: 3.1, atk: 1.8, base: 14, grow: 0.38, cap: 105,
    waves: [{ t: 0, types: ['hound', 'imp'] }, { t: 60, types: ['hound', 'hound', 'imp', 'wraith'] }, { t: 130, types: ['hound', 'wraith', 'ogre'] }],
    elites: [{ t: 60, type: 'ogre' }, { t: 125, type: 'serpent' }],
    bosses: ['galgi'], exp: 500, gold: 100, tint: 'rgba(40,120,80,0.25)',
  },
  5: {
    title: '증표는 왕실의 피가 읽는다', place: '천성석',
    intro: ['정심수를 부으니 돌이 갈라지고 칼이 박혀 있다. 힘으로는 빠지지 않는다.', '진소율이 필사의 글을 외는 동안 버틴다.'],
    outro: ['칼이 뽑힌다. 손잡이에 청명검이라 적혀 있다.'],
    duration: 240, hp: 4.1, atk: 2.1, base: 16, grow: 0.42, cap: 125,
    waves: [{ t: 0, types: ['imp', 'wraith'] }, { t: 60, types: ['imp', 'wraith', 'hound'] }, { t: 140, types: ['wraith', 'hound', 'ogre', 'imp'] }, { t: 200, types: ['ogre', 'wraith', 'hound'] }],
    elites: [{ t: 70, type: 'ogre' }, { t: 140, type: 'serpent' }, { t: 200, type: 'serpent' }],
    bosses: [], exp: 660, gold: 120, tint: 'rgba(120,120,160,0.22)',
  },
  6: {
    title: '대업 옆에 한 사람이 있다', place: '운림촌',
    intro: ['설무진만 밟는 곁가지다. 운림촌에 하린과 하 부인이 있다.', '병을 고칠 산삼을 구하는 길에 마물이 몰린다.'],
    outro: ['병이 낫는다. 혼인에는 자격이 필요하다고 한다.'],
    duration: 200, hp: 5.3, atk: 2.5, base: 16, grow: 0.42, cap: 125,
    waves: [{ t: 0, types: ['imp', 'hound', 'wraith'] }, { t: 80, types: ['hound', 'wraith', 'ogre', 'imp'] }, { t: 150, types: ['ogre', 'hound', 'wraith'] }],
    elites: [{ t: 60, type: 'serpent' }, { t: 130, type: 'serpent' }],
    bosses: ['b_ogre', 'b_ogre'], exp: 840, gold: 140, tint: 'rgba(110,100,50,0.22)',
  },
  7: {
    title: '자격에는 숫자가 있다', place: '백호굴',
    intro: ['자격에는 백호굴의 대왕호가 들어 있다.', '훈련 장로가 기다린다.'],
    outro: ['자격을 받는다. 혼인은 아직 정하지 않는다.'],
    duration: 210, hp: 6.8, atk: 2.9, base: 17, grow: 0.44, cap: 135,
    waves: [{ t: 0, types: ['hound', 'hound', 'imp'] }, { t: 70, types: ['hound', 'wraith', 'ogre'] }, { t: 150, types: ['hound', 'ogre', 'wraith', 'serpent'] }],
    elites: [{ t: 70, type: 'serpent' }, { t: 140, type: 'serpent' }],
    bosses: ['daewangho'], exp: 1040, gold: 160, tint: 'rgba(150,150,150,0.18)',
  },
  8: {
    title: '석상 너머가 아래의 문이다', place: '창성 마문',
    intro: ['막혀 있던 갑룡수를 넘는다.', '증표와 자격이 둘 다 있어야 마문이 열린다. 수호마장이 석상을 지킨다.'],
    outro: ['적살마는 땅 아래로 인도하겠다고 말한다.'],
    duration: 220, hp: 7.2, atk: 3.1, base: 18, grow: 0.46, cap: 145,
    waves: [{ t: 0, types: ['imp', 'hound', 'wraith'] }, { t: 80, types: ['wraith', 'ogre', 'hound'] }, { t: 160, types: ['ogre', 'wraith', 'serpent', 'hound'] }],
    elites: [{ t: 75, type: 'gapryong' }, { t: 160, type: 'suho' }],
    bosses: ['jeoksal'], exp: 1260, gold: 190, tint: 'rgba(140,60,60,0.2)',
  },
  9: {
    title: '눈은 둘로 나뉘어 있다', place: '마루굴',
    intro: ['결계 아래다. 흑천마존은 봉인 직전에 능력을 둘로 나누었다.', '서쪽의 서곡마군, 동쪽의 동악마군. 둘 다 그의 눈을 받았다.'],
    outro: ['두 마군이 없어지자 주술이 약해진다.'],
    duration: 230, hp: 8.3, atk: 3.4, base: 19, grow: 0.48, cap: 155,
    waves: [{ t: 0, types: ['wraith', 'imp', 'hound'] }, { t: 80, types: ['wraith', 'ogre', 'hound'] }, { t: 160, types: ['ogre', 'serpent', 'wraith', 'hound'] }],
    elites: [{ t: 70, type: 'serpent' }, { t: 140, type: 'serpent' }],
    bosses: ['seogok', 'dongak'], exp: 1500, gold: 220, tint: 'rgba(90,50,130,0.24)',
  },
  10: {
    title: '조각과 진검이 맞선다', place: '암맥굴',
    intro: ['흑천성에서 주문으로 한천검을 얻었다. 흑천마존은 성 안에 없다.', '수정 열쇠로 남쪽 통로, 암맥굴이 열린다.'],
    outro: ['싸움이 끝났다.', '그 다음은 적혀 있지 않다.'],
    duration: 240, hp: 10, atk: 3.8, base: 20, grow: 0.5, cap: 165,
    waves: [{ t: 0, types: ['wraith', 'hound', 'imp'] }, { t: 80, types: ['ogre', 'wraith', 'hound'] }, { t: 160, types: ['ogre', 'serpent', 'wraith', 'hound'] }],
    elites: [{ t: 70, type: 'serpent' }, { t: 150, type: 'serpent' }],
    bosses: ['heukcheon'], exp: 2000, gold: 300, tint: 'rgba(30,30,70,0.3)',
  },
};
