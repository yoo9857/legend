import type { Rng } from '../shared/rng.ts';
import type { ClassId, Item, Slot, StatKey, Stats } from '../sim/types.ts';
import { BOSS_SKILLS, CLASS_ROWS, ITEM_BASES, MONSTERS, MONSTER_INFO, RARITIES, RULES } from './generated.ts';

export type ActionDef = {
  name: string;
  kind: 'arc' | 'projectile' | 'heal' | 'dash';
  cooldown: number;
  mp: number;
  mult: number;
  range: number;
  arcDeg?: number;
  speed?: number;
  count?: number;
  spreadDeg?: number;
  pierce?: number;
  explode?: number;
};

export type ClassDef = {
  name: string;
  main: StatKey;
  base: Stats;
  growth: Stats;
  attack: ActionDef;
  skills: [string, string];
};

const CLASSIC_ACTIONS: Record<ClassId, Pick<ClassDef, 'attack' | 'skills'>> = {
  blade: { attack: { name: '베기', kind: 'arc', cooldown: 0.45, mp: 0, mult: 1, range: 1.5, arcDeg: 110 }, skills: ['whirl', 'rush'] },
  archer: { attack: { name: '사격', kind: 'projectile', cooldown: 0.55, mp: 0, mult: 0.85, range: 9, speed: 16 }, skills: ['volley', 'pierce'] },
  mystic: { attack: { name: '영력탄', kind: 'projectile', cooldown: 0.6, mp: 0, mult: 0.8, range: 8, speed: 11 }, skills: ['talisman', 'sanctuary'] },
};

const classDef = (id: ClassId): ClassDef => ({ name: CLASS_ROWS[id].name, main: CLASS_ROWS[id].main, base: CLASS_ROWS[id].base, growth: CLASS_ROWS[id].growth, ...CLASSIC_ACTIONS[id] });
export const CLASSES: Record<ClassId, ClassDef> = { blade: classDef('blade'), archer: classDef('archer'), mystic: classDef('mystic') };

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
  aggro: number;
  range: number;
  windup: number;
  cooldown: number;
  exp: number;
  shot?: number;
  look?: string;
  scale?: number;
  hue?: number;
  patterns?: BossPattern[];
};
export type BossPattern = 'slam' | 'burst' | 'summon' | 'charge';

export type BossSkill = { name: string; windup?: number; mult: number; count: number; speed: number; reach: number; rest?: number; desc: string };
export type MonsterInfo = { group: string; grade: string; exorcism: string; note: string };
export type ItemBase = { id: string; slot: Slot; name: string; group: string; atk: number; atkPer: number; def: number; defPer: number; options: number };
export type Rarity = { name: string; prefix: string; chance: number; power: number; options: number; color: string };

export { BOSS_SKILLS, ITEM_BASES, MONSTERS, MONSTER_INFO, RARITIES, RULES };

export function spawnTable(floor: number): string[] {
  const table = ['imp', 'imp', 'hound'];
  if (floor >= 2) table.push('wraith');
  if (floor >= 4) table.push('wraith', 'hound');
  return table;
}

export function guardianOf(floor: number): string {
  return floor % 3 === 0 ? 'serpent' : 'ogre';
}

const STAT_KEYS: StatKey[] = ['might', 'vigor', 'mind', 'agility'];
const SLOTS: Slot[] = ['weapon', 'armor', 'charm'];

function rollRarity(roll: number): number {
  let left = roll;
  for (let i = 0; i < RARITIES.length; i++) {
    left -= RARITIES[i].chance;
    if (left < 0) return i;
  }
  return RARITIES.length - 1;
}

export function rollItem(rng: Rng, id: number, ilvl: number, minRarity = 0): Item {
  const rarity = Math.max(minRarity, rollRarity(rng.next()));
  const slot = rng.pick(SLOTS);
  const base = rng.pick(ITEM_BASES.filter((b) => b.slot === slot));
  const grade = RARITIES[rarity];
  const power = ilvl * grade.power;
  const stats: Partial<Stats> = {};
  for (let i = 0; i < grade.options + base.options; i++) {
    const key = rng.pick(STAT_KEYS);
    stats[key] = (stats[key] ?? 0) + rng.int(1, 1 + Math.ceil(ilvl / 2));
  }
  return {
    id,
    name: grade.prefix + base.name,
    slot,
    rarity,
    ilvl,
    atk: base.atkPer > 0 ? Math.round(base.atk + power * base.atkPer) : 0,
    def: base.defPer > 0 ? Math.round(base.def + power * base.defPer) : 0,
    stats,
  };
}

export function itemScore(it: Item): number {
  let s = it.atk * 1.5 + it.def;
  for (const k of STAT_KEYS) s += (it.stats[k] ?? 0) * 1.2;
  return s;
}
