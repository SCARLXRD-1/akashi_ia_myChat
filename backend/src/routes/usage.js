import { Router } from "express";
import { aiService } from "../services/ai-service.js";

const router = Router();

router.get("/", async (_req, res) => {
  const result = [];
  for (const p of aiService.getProviders()) {
    if (!p.isConfigured()) continue;
    let usage = { tokensUsed: p.totalTokens };
    try {
      usage = await p.getUsageInfo();
    } catch (_) {
      /* quota API no disponible */
    }
    result.push({ id: p.id, name: p.name, ...usage });
  }
  res.json({ providers: result });
});

export default router;
