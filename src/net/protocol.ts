// 클라이언트 <-> 서버 메시지 규격. 클라이언트는 "조작"만 보내고 서버가 결과를 정한다.
import { CLASSES } from '../data/content.ts';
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
  | { t: 'recall' } // 일행 전체 마을로 귀환
  // ── 사가 모드 ──
  | { t: 'start'; stage: number } // 그 편의 판을 연다(마을에서)
  | { t: 'pick'; i: number } // 레벨업 선택지 고르기
  | { t: 'reroll' } // 선택지 다시 뽑기
  | { t: 'forge' } // 포가 화로에서 장비 벼리기
  | { t: 'sell'; item: number }
  | { t: 'leave' }; // 판을 접고 마을로

export type ServerMsg =
  | { t: 'welcome'; id: number; seed: number; tickRate: number }
  | { t: 'snap'; ack: number; world: Snapshot; you: PrivateView | null; events: GameEvent[] }
  | { t: 'error'; reason: string };

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const unit = (v: unknown): number => (num(v) ? Math.max(-1, Math.min(1, v)) : 0);
const STAT_KEYS = ['might', 'vigor', 'mind', 'agility'];

/** 받은 데이터는 전부 의심한다. 규격에 맞지 않으면 null. */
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
    case 'sell':
      return num(m.item) ? { t: 'sell', item: m.item } : null;
    case 'leave':
      return { t: 'leave' };
    default:
      return null;
  }
}
