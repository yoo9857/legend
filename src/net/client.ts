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
  floor = -1;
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

  start(stage: number): void {
    this.send({ t: 'start', stage });
  }

  pick(i: number): void {
    this.send({ t: 'pick', i });
  }

  learn(node: string): void {
    this.send({ t: 'learn', node });
  }

  resetTree(): void {
    this.send({ t: 'reset' });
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

  leave(): void {
    this.send({ t: 'leave' });
  }

  recall(): void {
    this.send({ t: 'recall' });
  }

  close(): void {
    this.conn.close();
  }
}
