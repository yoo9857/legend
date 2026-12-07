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
        ws.close();
      }
    });
    ws.on('close', () => onClose());
    ws.on('error', () => {});
    onConn({
      send: (msg) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
      sendText: (json) => {
        if (ws.readyState === ws.OPEN) ws.send(json);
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
