import { Router } from "express";
import { memoryService } from "../services/memory-service.js";
import { aiService } from "../services/ai-service.js";

const router = Router();

router.get("/", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q : "";
  res.json({ conversations: memoryService.listConversations(q) });
});

router.get("/:id", (req, res) => {
  const conv = memoryService.getConversation(req.params.id);
  if (!conv) {
    return res.status(404).json({ error: "Conversación no encontrada." });
  }
  res.json(conv);
});

router.delete("/:id", (req, res) => {
  memoryService.deleteConversation(req.params.id);
  res.json({ ok: true });
});

router.delete("/:id/messages/:messageId", (req, res) => {
  const ok = memoryService.truncateFrom(req.params.id, Number(req.params.messageId));
  if (!ok) {
    return res.status(404).json({ error: "Mensaje no encontrado." });
  }
  res.json({ ok: true });
});

router.post("/:id/summarize", async (req, res) => {
  const conv = memoryService.getConversation(req.params.id);
  if (!conv) {
    res.status(404).end("Conversación no encontrada.");
    return;
  }

  const provider = aiService.getProvider(req.body?.provider) || aiService.getDefault();
  if (!provider) {
    res.status(503).end("Sin provider disponible.");
    return;
  }

  const model =
    typeof req.body?.model === "string" && req.body.model.trim()
      ? req.body.model.trim()
      : provider.defaultModel;

  const transcript = (conv.messages || [])
    .map((m) => `${m.role === "user" ? "Usuario" : "Asistente"}: ${m.content}`)
    .join("\n\n")
    .slice(0, 30000) || "(conversación vacía)";

  const messages = [
    {
      role: "system",
      content:
        "Eres Akashi. Resume la siguiente conversación en TEXTO PLANO, en español, conciso y estructurado. " +
        "Incluye el tema principal, los puntos clave y cualquier decisión o pendiente. " +
        "Sin markdown, sin asteriscos ni encabezados."
    },
    { role: "user", content: `Esta es la conversación a resumir:\n\n${transcript}` }
  ];

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("X-Accel-Buffering", "no");

  try {
    for await (const chunk of aiService.stream({
      providerId: provider.id,
      model,
      messages,
      images: [],
      signal: req.signal
    })) {
      if (res.writableEnded) return;
      res.write(chunk);
    }
    res.end();
  } catch (err) {
    console.error("[summarize] Error:", err.message);
    if (!res.writableEnded) {
      res.status(503).end("No se pudo resumir la conversación.");
    }
  }
});

export default router;