// 게임 클라이언트의 네트워크 쪽 절반. 화면(렌더러)은 snap/map 을 읽어 그리고, 조작은 sendInput 으로 보낸다.
import { buildFloorMap } from '../sim/map.ts';
import type { GameMap } from '../sim/map.ts';
import type { PrivateView, Snapshot } from '../sim/world.ts';
import type { ClassId, GameEvent, Input, StatKey } from '../sim/types.ts';
import { PROTOCOL } from './protocol.ts';
import type { ClientMsg, ServerMsg } from './protocol.ts';
import type { Conn } from './transport.ts';

export class GameClient {
  id = 0;
  seed = 0;
  floor = -1; // 아직 맵 없음 (0층 = 지상 마을이 있으므로 0 이 아니라 -1)
  map: GameMap | undefined;
  snap: Snapshot | undefined;
  you: PrivateView | null = null;
  error = '';
  onSnapshot: ((snap: Snapshot, events: GameEvent[]) => void) | undefined;
  private seq = 0;
  private conn: Conn;

  constructor(conn: Conn) {
    this.conn = conn;
    conn.onMessage((m) => this.handle(m as ServerMsg));
  }

  private send(msg: ClientMsg): void {
    this.conn.send(msg);
  }

  private handle(msg: ServerMsg): void {
    if (msg.t === 'welcome') {
      this.id = msg.id;
      this.seed = msg.seed;
    } else if (msg.t === 'snap') {
      if (msg.world.floor !== this.floor) {
        // 층이 바뀌면 같은 시드로 맵을 직접 다시 만든다(맵 전송 불필요)
        this.floor = msg.world.floor;
        this.map = buildFloorMap(this.seed, this.floor);
      }
      this.snap = msg.world;
      this.you = msg.you;
      this.onSnapshot?.(msg.world, msg.events);
    } else {
      this.error = msg.reason;
    }
  }

  join(name: string, cls: ClassId): void {
    this.send({ t: 'hello', v: PROTOCOL, name, cls });
  }

  sendInput(input: Input): void {
    this.send({ t: 'input', seq: ++this.seq, ...input });
  }

  equip(item: number): void {
    this.send({ t: 'equip', item });
  }

  spend(key: StatKey): void {
    this.send({ t: 'stat', key });
  }

  /** 사가 모드: 그 편의 판을 연다 */
  start(stage: number): void {
    this.send({ t: 'start', stage });
  }

  /** 레벨업 선택지 고르기 */
  pick(i: number): void {
    this.send({ t: 'pick', i });
  }

  reroll(): void {
    this.send({ t: 'reroll' });
  }

  forge(): void {
    this.send({ t: 'forge' });
  }

  sell(item: number): void {
    this.send({ t: 'sell', item });
  }

  /** 판을 접고 마을로 */
  leave(): void {
    this.send({ t: 'leave' });
  }

  /** 일행 전체 마을로 귀환 */
  recall(): void {
    this.send({ t: 'recall' });
  }

  close(): void {
    this.conn.close();
  }
}
