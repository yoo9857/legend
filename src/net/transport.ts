import net from 'node:net';

export type Conn = {
  send(msg: unknown): void;
  sendText(json: string): void;
  onMessage(cb: (msg: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
};

export function loopbackPair(): [Conn, Conn] {
  const make = () => ({ msg: (_m: unknown) => {}, close: () => {}, open: true });
  const a = make();
  const b = make();
  const end = (self: typeof a, peer: typeof a): Conn => ({
    send: (msg) => {
      if (peer.open) peer.msg(JSON.parse(JSON.stringify(msg)));
    },
    sendText: (json) => {
      if (peer.open) peer.msg(JSON.parse(json));
    },
    onMessage: (cb) => {
      self.msg = cb;
    },
    onClose: (cb) => {
      self.close = cb;
    },
    close: () => {
      if (!self.open) return;
      self.open = false;
      peer.open = false;
      self.close();
      peer.close();
    },
  });
  return [end(a, b), end(b, a)];
}

const MAX_LINE = 256 * 1024;

function wrapSocket(socket: net.Socket): Conn {
  let onMsg = (_m: unknown) => {};
  let onClose = () => {};
  let buf = '';
  socket.setNoDelay(true);
  socket.setEncoding('utf8');
  socket.on('data', (chunk: string) => {
    buf += chunk;
    if (buf.length > MAX_LINE) return void socket.destroy();
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      try {
        onMsg(JSON.parse(line));
      } catch {
        return void socket.destroy();
      }
    }
  });
  socket.on('error', () => {});
  socket.on('close', () => onClose());
  return {
    send: (msg) => {
      if (!socket.destroyed) socket.write(JSON.stringify(msg) + '\n');
    },
    sendText: (json) => {
      if (!socket.destroyed) socket.write(json + '\n');
    },
    onMessage: (cb) => {
      onMsg = cb;
    },
    onClose: (cb) => {
      onClose = cb;
    },
    close: () => socket.destroy(),
  };
}

export function listenTcp(port: number, onConn: (conn: Conn) => void): net.Server {
  return net.createServer((socket) => onConn(wrapSocket(socket))).listen(port);
}

export function connectTcp(host: string, port: number): Promise<Conn> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, host);
    socket.once('error', reject);
    socket.once('connect', () => resolve(wrapSocket(socket)));
  });
}
