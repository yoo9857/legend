import { CLASSES } from '../data/content.ts';
import { TREE } from '../data/tree.ts';
import type { PrivateView, Snapshot } from '../sim/world.ts';
import type { ClassId, GameEvent, Input, StatKey } from '../sim/types.ts';

export const PROTOCOL = 2;
export const TICK_RATE = 20;
export const DT = 1 / TICK_RATE;
export const MAX_PLAYERS = 4;

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; cls: ClassId }
  | ({ t: 'input'; seq: number } & Input)
  | { t: 'equip'; item: number }
  | { t: 'stat'; key: StatKey }
  | { t: 'recall' }
  | { t: 'start'; stage: number }
  | { t: 'pick'; i: number }
  | { t: 'reroll' }
  | { t: 'learn'; node: string }
  | { t: 'reset' }
  | { t: 'forge' }
  | { t: 'sell'; item: number }
  | { t: 'leave' };

export type ServerMsg =
  | { t: 'welcome'; id: number; seed: number; tickRate: number }
  | { t: 'snap'; ack: number; world: Snapshot; you: PrivateView | null; events: GameEvent[] }
  | { t: 'error'; reason: string };

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const unit = (v: unknown): number => (num(v) ? Math.max(-1, Math.min(1, v)) : 0);
const STAT_KEYS = ['might', 'vigor', 'mind', 'agility'];

export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  switch (m.t) {
    case 'hello': {
      if (!num(m.v) || typeof m.name !== 'string' || typeof m.cls !== 'string' || !Object.hasOwn(CLASSES, m.cls)) return null;
      const name = m.name.trim().slice(0, 16) || '무명';
      return { t: 'hello', v: m.v, name, cls: m.cls as ClassId };
    }
    case 'input':
      return {
        t: 'input',
        seq: num(m.seq) ? Math.floor(m.seq) : 0,
        mx: unit(m.mx),
        my: unit(m.my),
        ax: unit(m.ax),
        ay: unit(m.ay),
        attack: m.attack === true,
        skill: m.skill === 1 || m.skill === 2 ? m.skill : 0,
      };
    case 'equip':
      return num(m.item) ? { t: 'equip', item: m.item } : null;
    case 'stat':
      return typeof m.key === 'string' && STAT_KEYS.includes(m.key) ? { t: 'stat', key: m.key as StatKey } : null;
    case 'recall':
      return { t: 'recall' };
    case 'start':
      return num(m.stage) ? { t: 'start', stage: Math.floor(m.stage) } : null;
    case 'pick':
      return num(m.i) ? { t: 'pick', i: Math.floor(m.i) } : null;
    case 'forge':
      return { t: 'forge' };
    case 'reroll':
      return { t: 'reroll' };
    case 'learn':
      return typeof m.node === 'string' && Object.hasOwn(TREE, m.node) ? { t: 'learn', node: m.node } : null;
    case 'reset':
      return { t: 'reset' };
    case 'sell':
      return num(m.item) ? { t: 'sell', item: m.item } : null;
    case 'leave':
      return { t: 'leave' };
    default:
      return null;
  }
}
