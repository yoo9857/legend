import type { TreeMods } from '../data/tree.ts';

export type Vec = { x: number; y: number };

export type ClassId = 'blade' | 'archer' | 'mystic';
export type StatKey = 'might' | 'vigor' | 'mind' | 'agility';
export type Stats = Record<StatKey, number>;
export type Slot = 'weapon' | 'armor' | 'charm';

export type Item = {
  id: number;
  name: string;
  slot: Slot;
  rarity: number;
  ilvl: number;
  atk: number;
  def: number;
  stats: Partial<Stats>;
};

export type Input = {
  mx: number;
  my: number;
  ax: number;
  ay: number;
  attack: boolean;
  skill: number;
};

export type Player = {
  id: number;
  name: string;
  cls: ClassId;
  pos: Vec;
  facing: Vec;
  level: number;
  exp: number;
  statPoints: number;
  base: Stats;
  hp: number;
  mp: number;
  maxHp: number;
  maxMp: number;
  atk: number;
  def: number;
  speed: number;
  crit: number;
  cd: number[];
  alive: boolean;
  respawn: number;
  gold: number;
  equip: Partial<Record<Slot, Item>>;
  bag: Item[];
  input: Input;
  cleared: number;
  tree: Record<string, number>;
  run?: RunState;
};

export type RunState = {
  level: number;
  exp: number;
  weapons: { id: string; lv: number; cd: number; volley?: number; primed?: boolean }[];
  passives: Record<string, number>;
  choices: string[];
  queued: number;
  rerolls: number;
  tree: TreeMods;
  revives: number;
  gold: number;
  kills: number;
  dash: number;
  invuln: number;
};

export type Profile = {
  level: number;
  exp: number;
  statPoints: number;
  base: Stats;
  gold: number;
  equip: Partial<Record<Slot, Item>>;
  bag: Item[];
  cleared: number;
  tree?: Record<string, number>;
};

export type MonsterState = 'idle' | 'chase' | 'windup' | 'return';

export type Monster = {
  id: number;
  type: string;
  pos: Vec;
  home: Vec;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  state: MonsterState;
  target: number;
  timer: number;
  cd: number;
  path: Vec[];
  repath: number;
  guardian: boolean;
  pat: number;
  act: string;
  aim: Vec;
  orb: number;
};

export type Projectile = {
  id: number;
  owner: number;
  team: 0 | 1;
  pos: Vec;
  vel: Vec;
  ttl: number;
  atk: number;
  mult: number;
  crit: number;
  pierce: number;
  explode: number;
  hit: number[];
  look: string;
};

export type Drop = {
  id: number;
  pos: Vec;
  kind: 'gold' | 'potion' | 'item' | 'exp';
  amount: number;
  item?: Item;
};

export type GameEvent =
  | { e: 'swing'; id: number; dx: number; dy: number }
  | { e: 'hit'; target: number; amount: number; crit: boolean }
  | { e: 'heal'; target: number; amount: number }
  | { e: 'die'; id: number }
  | { e: 'level'; id: number; level: number }
  | { e: 'loot'; id: number; name: string }
  | { e: 'floor'; floor: number }
  | { e: 'fx'; k: 'arc' | 'ring' | 'boom' | 'dash' | 'cast'; x: number; y: number; r: number; dir?: number; half?: number; c: number; w?: string }
  | { e: 'stage'; stage: number }
  | { e: 'boss'; name: string }
  | { e: 'result'; id: number; win: boolean; stage: number; time: number; kills: number; gold: number; exp: number; item: string };
