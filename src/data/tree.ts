import type { ClassId } from '../sim/types.ts';
import { CLASS_ROWS, RULES, TREE } from './generated.ts';
import { STARTER, WEAPONS, josa } from './saga.ts';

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
export const SEAL_GATE = RULES.seal_gate;

export const SECOND_WEAPON: Record<ClassId, string> = { blade: CLASS_ROWS.blade.second, archer: CLASS_ROWS.archer.second, mystic: CLASS_ROWS.mystic.second };

export { TREE };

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
  if (id === 'b2') return `${josa(WEAPONS[STARTER[cls]].name, '이', '가')} 한 단계 높게 시작한다`;
  if (id === 'b3') return `${josa(WEAPONS[SECOND_WEAPON[cls]].name, '을', '를')} 들고 시작한다`;
  return TREE[id].text;
}
