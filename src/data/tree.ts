import type { ClassId } from '../sim/types.ts';
import { STARTER, WEAPONS } from './saga.ts';

export type TreeMods = {
  dmg: number;
  hp: number;
  crit: number;
  cd: number;
  area: number;
  armor: number;
  regen: number;
  magnet: number;
  exp: number;
  gold: number;
  dashCd: number;
  rerolls: number;
  revives: number;
  startLv: number;
  second: number;
  slots: number;
};

export const NO_TREE: TreeMods = { dmg: 0, hp: 0, crit: 0, cd: 0, area: 0, armor: 0, regen: 0, magnet: 0, exp: 0, gold: 0, dashCd: 0, rerolls: 0, revives: 0, startLv: 0, second: 0, slots: 0 };

export type TreeNode = {
  name: string;
  tier: number;
  col: number;
  max: number;
  req: string[];
  gate?: number;
  per: Partial<TreeMods>;
  text: string;
};

export const TIER_NAMES = ['', '감맥', '통맥', '응기', '화성', '심법', '봉인경'];
export const TREE_COLUMNS = ['공격', '기예', '수비', '기연'];
export const SEAL_GATE = 9;

export const SECOND_WEAPON: Record<ClassId, string> = { blade: 'hoe', archer: 'sansi', mystic: 'pokbu' };

export const TREE: Record<string, TreeNode> = {
  gam: { name: '기맥 열기', tier: 1, col: 1.5, max: 3, req: [], per: { dmg: 0.05 }, text: '피해 +5%' },
  a2: { name: '예기', tier: 2, col: 0, max: 3, req: ['gam'], per: { crit: 0.04 }, text: '치명타 확률 +4%' },
  a3: { name: '연환', tier: 3, col: 0, max: 3, req: ['a2'], per: { cd: 0.04 }, text: '재사용 시간 -4%' },
  a4: { name: '확산', tier: 4, col: 0, max: 3, req: ['a3'], per: { area: 0.06 }, text: '공격 범위 +6%' },
  b2: { name: '숙련', tier: 2, col: 1, max: 2, req: ['gam'], per: { startLv: 1 }, text: '첫 무공이 한 단계 높게 시작한다' },
  b3: { name: '겸수', tier: 3, col: 1, max: 1, req: ['b2'], per: { second: 1 }, text: '제 길의 둘째 무공을 들고 시작한다' },
  b4: { name: '재량', tier: 4, col: 1, max: 2, req: ['b3'], per: { rerolls: 1 }, text: '다시 뽑기 +1' },
  c2: { name: '강골', tier: 2, col: 2, max: 3, req: ['gam'], per: { hp: 0.08 }, text: '최대 체력 +8%' },
  c3: { name: '호체', tier: 3, col: 2, max: 3, req: ['c2'], per: { armor: 0.04 }, text: '받는 피해 -4%' },
  c4: { name: '경신', tier: 4, col: 2, max: 2, req: ['c3'], per: { dashCd: 0.5, regen: 0.001 }, text: '보법 재사용 -0.5초, 회복 증가' },
  d2: { name: '재물운', tier: 2, col: 3, max: 3, req: ['gam'], per: { gold: 0.1 }, text: '판에서 줍는 금화 +10%' },
  d3: { name: '깨달음', tier: 3, col: 3, max: 3, req: ['d2'], per: { exp: 0.05 }, text: '판에서 얻는 경험 +5%' },
  d4: { name: '감응', tier: 4, col: 3, max: 2, req: ['d3'], per: { magnet: 0.2 }, text: '줍는 범위 +20%' },
  s1: { name: '파사', tier: 5, col: 0.5, max: 2, req: ['a4', 'b4'], per: { dmg: 0.1 }, text: '피해 +10%' },
  s2: { name: '기사회생', tier: 5, col: 2.5, max: 1, req: ['c4', 'd4'], per: { revives: 1 }, text: '판마다 한 번, 쓰러지는 대신 체력 절반으로 버틴다' },
  seal: { name: '봉인경', tier: 6, col: 1.5, max: 1, req: ['s1', 's2'], gate: SEAL_GATE, per: { slots: 1 }, text: '무공을 하나 더 지닐 수 있다' },
};

export function treeMods(tree: Record<string, number>): TreeMods {
  const out = { ...NO_TREE };
  for (const [id, rank] of Object.entries(tree)) {
    const node = TREE[id];
    if (!node) continue;
    for (const k of Object.keys(node.per) as (keyof TreeMods)[]) out[k] += (node.per[k] ?? 0) * rank;
  }
  return out;
}

export const treeSpent = (tree: Record<string, number>) => Object.values(tree).reduce((sum, rank) => sum + rank, 0);
export const treeEarned = (level: number, cleared: number) => level - 1 + cleared;

export type LearnBlock = '' | 'run' | 'max' | 'points' | 'req' | 'gate';

export function learnBlock(id: string, tree: Record<string, number>, points: number, cleared: number, inRun: boolean): LearnBlock {
  const node = TREE[id];
  if (inRun) return 'run';
  if ((tree[id] ?? 0) >= node.max) return 'max';
  if (node.req.length > 0 && !node.req.some((r) => (tree[r] ?? 0) > 0)) return 'req';
  if (node.gate !== undefined && cleared < node.gate) return 'gate';
  if (points <= 0) return 'points';
  return '';
}

export function nodeText(id: string, cls: ClassId): string {
  if (id === 'b2') return `${WEAPONS[STARTER[cls]].name}이(가) 한 단계 높게 시작한다`;
  if (id === 'b3') return `${WEAPONS[SECOND_WEAPON[cls]].name}을(를) 들고 시작한다`;
  return TREE[id].text;
}
