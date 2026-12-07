import { endRun, pickUpgrade, rerollChoices, startStage } from '../sim/run.ts';
import type { Profile } from '../sim/types.ts';
import { addPlayer, createWorld, equipItem, exportProfile, forgeItem, learnNode, privateView, resetTree, recallToVillage, removePlayer, sellItem, snapshot, spendStat, step } from '../sim/world.ts';
import type { World } from '../sim/world.ts';
import { DT, MAX_PLAYERS, PROTOCOL, TICK_RATE, parseClientMsg } from './protocol.ts';
import type { ServerMsg } from './protocol.ts';
import type { Conn } from './transport.ts';

type Client = { pid: number; ack: number; key: string };

export type ProfileStore = { load(key: string): Profile | undefined; save(key: string, profile: Profile): void };

export class GameServer {
  world: World;
  private clients = new Map<Conn, Client>();
  private timer: ReturnType<typeof setInterval> | undefined;

  private store: ProfileStore | undefined;

  constructor(seed: number, startFloor = 1, opts: { saga?: boolean; store?: ProfileStore; allStages?: boolean } = {}) {
    this.world = createWorld(seed, startFloor, opts.saga ?? false);
    this.world.allStages = opts.allStages ?? false;
    this.store = opts.store;
  }

  private persist(c: Client): void {
    const p = this.world.players.get(c.pid);
    if (p && this.store && this.world.saga) this.store.save(c.key, exportProfile(p));
  }

  get playerCount(): number {
    return this.world.players.size;
  }

  accept(conn: Conn): void {
    conn.onMessage((raw) => this.onMessage(conn, raw));
    conn.onClose(() => {
      const c = this.clients.get(conn);
      if (c) {
        this.persist(c);
        removePlayer(this.world, c.pid);
      }
      this.clients.delete(conn);
    });
  }

  private send(conn: Conn, msg: ServerMsg): void {
    conn.send(msg);
  }

  private onMessage(conn: Conn, raw: unknown): void {
    const msg = parseClientMsg(raw);
    if (!msg) return;
    const client = this.clients.get(conn);

    if (msg.t === 'hello') {
      if (client) return;
      if (msg.v !== PROTOCOL) return this.reject(conn, '버전이 다릅니다');
      if (this.clients.size >= MAX_PLAYERS) return this.reject(conn, '방이 가득 찼습니다');
      const key = `${msg.name}/${msg.cls}`;
      for (const c of this.clients.values()) if (c.key === key) return this.reject(conn, '같은 이름과 역할이 이미 들어와 있습니다');
      const p = addPlayer(this.world, msg.name, msg.cls, this.world.saga ? this.store?.load(key) : undefined);
      this.clients.set(conn, { pid: p.id, ack: 0, key });
      this.send(conn, { t: 'welcome', id: p.id, seed: this.world.seed, tickRate: TICK_RATE });
      return;
    }
    if (!client) return;
    const p = this.world.players.get(client.pid);
    if (!p) return;

    if (msg.t === 'input') {
      if (msg.seq <= client.ack) return;
      client.ack = msg.seq;
      p.input = { mx: msg.mx, my: msg.my, ax: msg.ax, ay: msg.ay, attack: msg.attack, skill: msg.skill };
    } else if (msg.t === 'equip') {
      if (equipItem(this.world, p.id, msg.item)) this.persist(client);
    } else if (msg.t === 'recall') {
      if (!this.world.saga) recallToVillage(this.world);
    } else if (msg.t === 'stat') {
      if (spendStat(this.world, p.id, msg.key)) this.persist(client);
    } else if (msg.t === 'start') {
      startStage(this.world, msg.stage);
    } else if (msg.t === 'pick') {
      pickUpgrade(this.world, p.id, msg.i);
    } else if (msg.t === 'reroll') {
      rerollChoices(this.world, p.id);
    } else if (msg.t === 'learn') {
      if (learnNode(this.world, p.id, msg.node)) this.persist(client);
    } else if (msg.t === 'reset') {
      if (resetTree(this.world, p.id)) this.persist(client);
    } else if (msg.t === 'forge') {
      if (forgeItem(this.world, p.id)) this.persist(client);
    } else if (msg.t === 'sell') {
      if (sellItem(this.world, p.id, msg.item)) this.persist(client);
    } else if (this.world.run) {
      endRun(this.world, false);
    }
  }

  private reject(conn: Conn, reason: string): void {
    this.send(conn, { t: 'error', reason });
    conn.close();
  }

  tick(): void {
    if (this.clients.size === 0) return;
    step(this.world, DT);
    const world = snapshot(this.world);
    const events = this.world.events;
    this.world.events = [];
    if (events.some((e) => e.e === 'result')) for (const c of this.clients.values()) this.persist(c);
    const shared = JSON.stringify({ world, events }).slice(1);
    for (const [conn, c] of this.clients) {
      const p = this.world.players.get(c.pid);
      conn.sendText(`{"t":"snap","ack":${c.ack},"you":${JSON.stringify(p ? privateView(p) : null)},${shared}`);
    }
  }

  start(): void {
    const stepMs = 1000 / TICK_RATE;
    let last = performance.now();
    let acc = 0;
    this.timer = setInterval(() => {
      const now = performance.now();
      acc += now - last;
      last = now;
      if (acc > stepMs * 5) acc = stepMs * 5;
      while (acc >= stepMs) {
        this.tick();
        acc -= stepMs;
      }
    }, stepMs / 2);
  }

  stop(): void {
    clearInterval(this.timer);
  }
}
