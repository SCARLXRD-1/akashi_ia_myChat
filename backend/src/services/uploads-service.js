import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { db } from "../db.js";
import { config } from "../config.js";

const IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const TEXT_EXTS = [".txt", ".md", ".json", ".csv"];

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function getUploadsDir() {
  if (config.uploads.dir) return path.resolve(config.uploads.dir);
  return path.resolve(__dirname, "../../data/uploads");
}

export function isImage(mimetype) {
  return IMAGE_MIMES.includes(mimetype);
}

export function isAllowed(filename, mimetype) {
  const ext = path.extname(filename).toLowerCase();
  return config.uploads.allowedExt.includes(ext) || isImage(mimetype);
}

function sanitize(text) {
  return String(text).replace(/\0/g, "").slice(0, config.uploads.maxExtractChars);
}

export function extractText(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!TEXT_EXTS.includes(ext)) return "";
  const buffer = fs.readFileSync(filePath);
  return sanitize(buffer.toString("utf-8"));
}

export async function storeUpload({ originalName, mimetype, size, storedPath }) {
  const id = crypto.randomUUID();
  const kind = isImage(mimetype) ? "image" : "text";
  let content = null;

  if (kind === "text") {
    try {
      content = extractText(storedPath);
    } catch (err) {
      console.error("[upload] extracción fallida:", err.message);
      content = null;
    }
  }

  db.prepare(
    `INSERT INTO attachments (id, conversation_id, filename, mimetype, size, path, kind, content, created_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, originalName, mimetype, size, storedPath, kind, content, Date.now());

  return { id, filename: originalName, mimetype, size, kind };
}

export function getAttachment(id) {
  return db.prepare("SELECT * FROM attachments WHERE id = ?").get(id) || null;
}

export function linkAttachments(ids, conversationId) {
  if (!ids || !ids.length || !conversationId) return;
  const stmt = db.prepare("UPDATE attachments SET conversation_id = ? WHERE id = ?");
  for (const id of ids) {
    stmt.run(conversationId, id);
  }
}

export function deleteAttachmentFile(id) {
  const row = db.prepare("SELECT * FROM attachments WHERE id = ?").get(id);
  if (!row) return;
  fs.promises.unlink(row.path).catch(() => {});
  db.prepare("DELETE FROM attachments WHERE id = ?").run(id);
}
