// 전송 계층. 게임 서버/클라이언트는 Conn 인터페이스만 안다.
// 지금은 메모리 직결(테스트용)과 TCP 두 가지. 스팀 출시 때는 Steam 네트워킹용 Conn 을 하나 더 만들면 된다.
import net from 'node:net';

export type Conn = {
  send(msg: unknown): void;
  onMessage(cb: (msg: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
};

/** 같은 프로세스 안에서 서로 연결된 한 쌍. 실제 전송처럼 JSON 직렬화를 거친다. */
export function loopbackPair(): [Conn, Conn] {
  const make = () => ({ msg: (_m: unknown) => {}, close: () => {}, open: true });
  const a = make();
  const b = make();
  const end = (self: typeof a, peer: typeof a): Conn => ({
    send: (msg) => {
      if (peer.open) peer.msg(JSON.parse(JSON.stringify(msg)));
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

/** TCP 소켓 -> Conn. 한 줄에 JSON 하나. */
function wrapSocket(socket: net.Socket): Conn {
  let onMsg = (_m: unknown) => {};
  let onClose = () => {};
  let buf = '';
  socket.setNoDelay(true);
  socket.setEncoding('utf8');
  socket.on('data', (chunk: string) => {
    buf += chunk;
    if (buf.length > MAX_LINE) return void socket.destroy(); // 비정상적으로 큰 메시지
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      try {
        onMsg(JSON.parse(line));
      } catch {
        return void socket.destroy(); // JSON 이 아니면 끊는다
      }
    }
  });
  socket.on('error', () => {});
  socket.on('close', () => onClose());
  return {
    send: (msg) => {
      if (!socket.destroyed) socket.write(JSON.stringify(msg) + '\n');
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
