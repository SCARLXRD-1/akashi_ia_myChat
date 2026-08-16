import { Router } from "express";
import { memoryService } from "../services/memory-service.js";

const router = Router();

router.get("/", (_req, res) => {
  res.json({
    facts: memoryService.getFacts(),
    conversations: memoryService.listConversations().length
  });
});

router.delete("/", (req, res) => {
  memoryService.clearUserMemory();
  res.json({ ok: true });
});

router.delete("/:index", (req, res) => {
  memoryService.deleteFact(Number(req.params.index));
  res.json({ ok: true });
});

export default router;
