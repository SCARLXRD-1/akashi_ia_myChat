import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Router } from "express";
import { config } from "../config.js";
import { storeUpload, isAllowed, getUploadsDir } from "../services/uploads-service.js";

const router = Router();

router.post("/", async (req, res) => {
  const files = Array.isArray(req.body && req.body.files)
    ? req.body.files.slice(0, config.uploads.maxPerRequest)
    : [];

  if (!files.length) {
    return res.status(400).json({ error: "No se recibieron archivos." });
  }

  const uploadsDir = getUploadsDir();
  fs.mkdirSync(uploadsDir, { recursive: true });

  const stored = [];
  for (const f of files) {
    const name = typeof f?.name === "string" && f.name.trim() ? f.name : "archivo";
    const mimetype = typeof f?.type === "string" && f.type ? f.type : "application/octet-stream";
    const data = typeof f?.data === "string" ? f.data.trim() : "";

    if (!data) {
      return res.status(400).json({ error: `El archivo "${name}" está vacío.` });
    }
    if (!isAllowed(name, mimetype)) {
      return res.status(400).json({ error: `Tipo de archivo no permitido: "${name}".` });
    }

    const buffer = Buffer.from(data, "base64");
    if (buffer.length > config.uploads.maxBytes) {
      return res.status(400).json({
        error: `El archivo "${name}" supera el límite de ${Math.round(config.uploads.maxBytes / 1024 / 1024)} MB.`
      });
    }

    const ext = path.extname(name).toLowerCase() || (mimetype.startsWith("image/") ? ".img" : ".txt");
    const storedPath = path.join(uploadsDir, crypto.randomUUID() + ext);
    fs.writeFileSync(storedPath, buffer);

    stored.push(
      await storeUpload({
        originalName: name,
        mimetype,
        size: buffer.length,
        storedPath
      })
    );
  }

  res.json({ files: stored });
});

export default router;
