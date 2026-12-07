// 브라우저 클라이언트용 전송 계층: 웹소켓 -> Conn. 메시지 하나 = JSON 하나.
import type { Server } from 'node:http';
import { WebSocketServer } from 'ws';
import type { Conn } from './transport.ts';

export function attachWs(server: Server, onConn: (conn: Conn) => void): void {
  const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
  wss.on('connection', (ws) => {
    let onMsg = (_m: unknown) => {};
    let onClose = () => {};
    ws.on('message', (data) => {
      try {
        onMsg(JSON.parse(data.toString()));
      } catch {
        ws.close(); // JSON 이 아니면 끊는다
      }
    });
    ws.on('close', () => onClose());
    ws.on('error', () => {});
    onConn({
      send: (msg) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
      onMessage: (cb) => {
        onMsg = cb;
      },
      onClose: (cb) => {
        onClose = cb;
      },
      close: () => ws.close(),
    });
  });
}
