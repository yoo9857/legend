import type { ClassId } from '../sim/types.ts';
import { CLASS_ROWS, PASSIVES, RULES, STAGES, WEAPONS } from './generated.ts';

export type WKind = 'arc' | 'shot' | 'bomb' | 'aura' | 'orbit' | 'rain';
export type WStat = {
  cd: number;
  mult: number;
  range: number;
  arcDeg: number;
  speed: number;
  count: number;
  spreadDeg: number;
  pierce: number;
  explode: number;
  heal: number;
  volleys: number;
  volleyGap: number;
  windup: number;
};
export type WeaponDef = {
  name: string;
  path: string;
  kind: WKind;
  desc: string;
  base: Partial<WStat>;
  up: Partial<WStat>[];
  evolve?: { with: string; to: string };
  evolved?: boolean;
  combo?: string[];
};

export const WEAPON_MAX = RULES.weapon_max;
export const WEAPON_SLOTS = RULES.weapon_slots;
export const PASSIVE_MAX = RULES.passive_max;
export const PASSIVE_SLOTS = RULES.passive_slots;

export { PASSIVES, STAGES, WEAPONS };

export const REROLLS = RULES.rerolls;

export const STARTER: Record<ClassId, string> = { blade: CLASS_ROWS.blade.starter, archer: CLASS_ROWS.archer.starter, mystic: CLASS_ROWS.mystic.starter };

const ZERO: WStat = { cd: 0, mult: 0, range: 0, arcDeg: 0, speed: 0, count: 0, spreadDeg: 0, pierce: 0, explode: 0, heal: 0, volleys: 0, volleyGap: 0, windup: 0 };
const statCache = new Map<string, WStat>();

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
  volleys: (v) => `연타 +${v}`,
  volleyGap: () => '',
  windup: () => '',
};

export function weaponUpText(id: string, lv: number): string {
  const def = WEAPONS[id];
  if (lv <= 1) return def.desc;
  const up = def.up[lv - 2] ?? {};
  return (Object.keys(up) as (keyof WStat)[]).map((k) => UP_TEXT[k](up[k] ?? 0)).filter(Boolean).join(', ');
}

export type ModKey = 'dmg' | 'cd' | 'area' | 'speed' | 'hp' | 'regen' | 'armor' | 'magnet' | 'crit' | 'exp';
export type PassiveDef = { name: string; desc: string; key: ModKey; per: number; power?: boolean; extraKey?: ModKey; extraPer?: number };

export type RunMods = { dmg: number; cd: number; area: number; speed: number; hp: number; regen: number; armor: number; magnet: number; crit: number; exp: number };

export type RunBonus = { dmg: number; hp: number; crit: number; cd: number; area: number; armor: number; regen: number; magnet: number; exp: number };

export function runMods(run: { passives: Record<string, number>; tree: RunBonus }): RunMods {
  const t = run.tree;
  const mods: RunMods = { dmg: 1, cd: 1, area: 1, speed: 1, hp: 1, regen: 0, armor: 1, magnet: 1, crit: 0, exp: 1 };
  for (const [id, level] of Object.entries(run.passives)) {
    const p = PASSIVES[id];
    if (p.power) mods[p.key] *= Math.pow(1 + p.per, level);
    else mods[p.key] += p.per * level;
    if (p.extraKey) mods[p.extraKey] += (p.extraPer ?? 0) * level;
  }
  mods.dmg *= 1 + t.dmg;
  mods.cd *= 1 - t.cd;
  mods.area *= 1 + t.area;
  mods.hp *= 1 + t.hp;
  mods.regen += t.regen;
  mods.armor *= 1 - t.armor;
  mods.magnet *= 1 + t.magnet;
  mods.crit += t.crit;
  mods.exp *= 1 + t.exp;
  return mods;
}

export const runNeed = (level: number) => RULES.run_need_base + level * RULES.run_need_per_level;

export function josa(word: string, withBatchim: string, without: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code <= 11171 && code % 28 !== 0 ? withBatchim : without);
}

export function comboReady(def: WeaponDef, weapons: { id: string; lv: number }[]): boolean {
  const mastered = (id: string) => weapons.some((ws) => (ws.id === id && ws.lv >= WEAPON_MAX) || ws.id === WEAPONS[id].evolve?.to);
  return !!def.combo && def.combo.every(mastered);
}

const baseOf = (id: string) => Object.keys(WEAPONS).find((k) => WEAPONS[k].evolve?.to === id) ?? id;

function comboPartner(id: string, weapons: { id: string }[]): { combo: string; partner: string } | undefined {
  const held = new Set(weapons.map((ws) => baseOf(ws.id)));
  for (const [combo, def] of Object.entries(WEAPONS)) {
    const partner = def.combo?.includes(id) ? def.combo.find((m) => m !== id) : undefined;
    if (partner && held.has(partner) && !held.has(combo)) return { combo, partner };
  }
  return undefined;
}

export type ChoiceCard = { icon: string; title: string; tag: string; text: string; hint: string; lv: number; max: number; kind: 'weapon' | 'passive' | 'evolve' | 'supply' };

export function describeChoice(id: string, weapons: { id: string; lv: number }[], passives: Record<string, number>): ChoiceCard {
  const [kind, key] = id.split(':');
  if (kind === 'e') {
    const from = WEAPONS[key];
    const to = WEAPONS[from.evolve?.to ?? key];
    return { icon: from.evolve?.to ?? key, title: to.name, tag: `무공의 합 · ${from.name} + ${PASSIVES[from.evolve?.with ?? '']?.name ?? ''}`, text: to.desc, hint: '', lv: 0, max: 0, kind: 'evolve' };
  }
  if (kind === 'c') {
    const def = WEAPONS[key];
    return { icon: key, title: def.name, tag: `합격기 · ${(def.combo ?? []).map((id) => WEAPONS[id].name).join(' + ')}`, text: def.desc, hint: '', lv: 0, max: 0, kind: 'evolve' };
  }
  if (kind === 'w') {
    const lv = (weapons.find((w) => w.id === key)?.lv ?? 0) + 1;
    const def = WEAPONS[key];
    const ev = def.evolve;
    const pair = comboPartner(key, weapons);
    const hint = pair ? `${josa(WEAPONS[pair.partner].name, '과', '와')} 함께 끝 단계면 합격기 ${WEAPONS[pair.combo].name}` : ev ?`끝 단계에서 ${josa(PASSIVES[ev.with].name, '과', '와')} 합쳐 ${WEAPONS[ev.to].name}${passives[ev.with] ? ' · 심법은 지녔다' : ''}` : '';
    return { icon: key, title: def.name, tag: lv === 1 ? `새 무공 · ${def.path}` : def.path, text: weaponUpText(key, lv), hint, lv, max: WEAPON_MAX, kind: 'weapon' };
  }
  if (kind === 'p') {
    const lv = (passives[key] ?? 0) + 1;
    const pair = Object.values(WEAPONS).find((w) => w.evolve?.with === key);
    return { icon: key, title: PASSIVES[key].name, tag: lv === 1 ? '새 심법' : '심법', text: PASSIVES[key].desc, hint: pair ? `${pair.name}의 합에 든다` : '', lv, max: PASSIVE_MAX, kind: 'passive' };
  }
  const supply = { icon: '', hint: '', lv: 0, max: 0, kind: 'supply' as const };
  return key === 'gold' ? { title: '금화', tag: '보급', text: '금화를 얻는다', ...supply } : { title: '숨 고르기', tag: '보급', text: '체력을 30% 회복한다', ...supply };
}

export type StageDef = {
  title: string;
  place: string;
  intro: string[];
  outro: string[];
  duration: number;
  hp: number;
  atk: number;
  base: number;
  grow: number;
  cap: number;
  waves: { t: number; types: string[] }[];
  elites: { t: number; type: string }[];
  bosses: string[];
  exp: number;
  gold: number;
  tint: string;
};

export const STAGE_COUNT = Object.keys(STAGES).length;
export const STAGE_FLOOR = 100;

