import { Router } from "express";
import { aiService } from "../services/ai-service.js";

const router = Router();

router.get("/", async (_req, res) => {
  const providers = await aiService.status();

  res.json({
    backend: true,
    database: true,
    esp32: false,
    defaultProvider: aiService.getDefault()?.id || null,
    providers
  });
});

export default router;
