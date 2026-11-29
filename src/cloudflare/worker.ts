import { createRoomHub, MAX_MESSAGE_BYTES } from "../server/room-hub";

interface Environment {
  ROOMS: {
    getByName(name: string): { fetch(request: Request): Promise<Response> };
  };
}

interface CloudflareSocket extends WebSocket {
  accept(): void;
}

declare const WebSocketPair: new () => {
  0: WebSocket;
  1: CloudflareSocket;
};

export default {
  fetch(request: Request, env: Environment): Response | Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/healthz") return new Response("ok");
    if (pathname !== "/ws") return new Response("Not found", { status: 404 });
    // One authority for room codes, the public directory, and online matches.
    return env.ROOMS.getByName("motion-arcade").fetch(request);
  },
};

export class RoomServer {
  private readonly hub = createRoomHub();

  fetch(request: Request): Response {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("WebSocket upgrade required", { status: 426 });

    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    server.addEventListener("message", ({ data }) => {
      if (typeof data !== "string") return server.close(1003, "Text required");
      if (new TextEncoder().encode(data).length > MAX_MESSAGE_BYTES)
        return server.close(1009, "Message too large");
      this.hub.receive(server, data);
    });
    server.addEventListener("close", () => this.hub.disconnect(server));
    server.addEventListener("error", () => {
      server.close(1011, "Connection error");
      this.hub.disconnect(server);
    });

    const response: ResponseInit & { webSocket: WebSocket } = {
      status: 101,
      webSocket: client,
    };
    return new Response(null, response);
  }
}
