import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { createRoomHub, MAX_MESSAGE_BYTES } from "./room-hub";

/** Serves rooms over WebSocket at `path` on an existing HTTP server. */
export function attachRooms(http: Server, path = "/ws", heartbeatMs = 15_000) {
  const hub = createRoomHub();
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
  });
  // Only claim our own path, so other upgrade listeners (Vite HMR) still work.
  http.on("upgrade", (req, socket, head) => {
    if (new URL(req.url ?? "", "http://x").pathname !== path) return;
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
  });

  // A phone that drops off wifi may never send a close frame.
  const alive = new WeakSet<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) ws.terminate();
      alive.delete(ws);
      ws.ping();
    }
  }, heartbeatMs);
  http.on("close", () => {
    clearInterval(heartbeat);
    hub.dispose();
  });

  wss.on("connection", (ws) => {
    alive.add(ws);
    ws.on("pong", () => alive.add(ws));
    ws.on("close", () => hub.disconnect(ws));
    ws.on("error", () => ws.terminate());
    ws.on("message", (raw) => hub.receive(ws, String(raw)));
  });
}
