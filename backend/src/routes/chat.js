import { Router } from "express";
import { processChat, ChatError } from "../services/chat-service.js";

const router = Router();

router.post("/", async (req, res) => {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("X-Accel-Buffering", "no");

  try {
    await processChat({
      message: req.body?.message,
      conversationId: req.body?.conversation_id,
      provider: req.body?.provider,
      model: req.body?.model,
      memory: req.body?.memory,
      attachments: req.body?.attachments,
      signal: req.signal,
      emit: (chunk) => res.write(chunk)
    });
    res.end();
  } catch (err) {
    console.error("[chat] Error:", err.message);
    if (res.writableEnded) return;
    const status = err instanceof ChatError ? err.status : 503;
    res.status(status).end(
      err instanceof ChatError
        ? err.message
        : "No se pudo obtener una respuesta de ningún provider. Verifica las API keys y el estado del sistema."
    );
  }
});

export default router;
