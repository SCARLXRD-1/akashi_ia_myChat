import { WebSocketServer } from "ws";
import { processChat } from "./services/chat-service.js";

export function setupWebSocket(server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws) => {
    ws.isAlive = true;
    ws._abort = null;

    ws.on("pong", () => {
      ws.isAlive = true;
    });

    ws.on("message", async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch (_) {
        return;
      }

      if (msg.type === "chat") {
        if (ws._abort) ws._abort.abort();
        const controller = new AbortController();
        ws._abort = controller;

        try {
          const result = await processChat({
            message: msg.message,
            conversationId: msg.conversation_id,
            provider: msg.provider,
            model: msg.model,
            memory: msg.memory,
            attachments: msg.attachments,
            signal: controller.signal,
            emit: (chunk) => {
              if (ws.readyState === ws.OPEN) {
                ws.send(JSON.stringify({ type: "chunk", id: msg.id, content: chunk }));
              }
            }
          });
          if (ws.readyState === ws.OPEN) {
            ws.send(
              JSON.stringify({
                type: "done",
                id: msg.id,
                conversation_id: result.conversationId || null
              })
            );
          }
        } catch (err) {
          if (err.name === "AbortError") {
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: "stopped", id: msg.id }));
            }
          } else if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify({ type: "error", id: msg.id, message: err.message || "Error" }));
          }
        } finally {
          ws._abort = null;
        }
      } else if (msg.type === "stop") {
        if (ws._abort) ws._abort.abort();
      }
    });

    ws.on("close", () => {
      if (ws._abort) ws._abort.abort();
    });
  });

  const interval = setInterval(() => {
    wss.clients.forEach((client) => {
      if (!client.isAlive) {
        client.terminate();
        return;
      }
      client.isAlive = false;
      client.ping();
    });
  }, 30000);

  wss.on("close", () => clearInterval(interval));

  return wss;
}
