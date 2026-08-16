import { db } from "../db.js";

const MAX_CONTEXT_MESSAGES = 40;
const MAX_FACTS = 50;

class MemoryService {
  conversationExists(id) {
    if (!id) return false;
    return Boolean(db.prepare("SELECT 1 FROM conversations WHERE id = ?").get(id));
  }

  getConversation(id) {
    if (!id) return null;
    const conv = db.prepare("SELECT * FROM conversations WHERE id = ?").get(id);
    if (!conv) return null;
    conv.messages = db
      .prepare("SELECT id, role, content, provider, model, tokens, created_at FROM messages WHERE conversation_id = ? ORDER BY id ASC")
      .all(id);
    return conv;
  }

  listConversations(query) {
    if (query && String(query).trim()) {
      const like = `%${String(query).trim()}%`;
      return db
        .prepare(
          `SELECT DISTINCT c.id, c.title, c.created_at, c.updated_at
           FROM conversations c
           LEFT JOIN messages m ON m.conversation_id = c.id
           WHERE c.title LIKE ? OR m.content LIKE ?
           ORDER BY c.updated_at DESC`
        )
        .all(like, like);
    }
    return db
      .prepare("SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC")
      .all();
  }

  deleteConversation(id) {
    db.prepare("DELETE FROM conversations WHERE id = ?").run(id);
  }

  truncateFrom(conversationId, messageId) {
    if (!conversationId || !messageId) return false;
    const res = db
      .prepare("DELETE FROM messages WHERE conversation_id = ? AND id >= ?")
      .run(conversationId, Number(messageId));
    if (res.changes) {
      db.prepare("UPDATE conversations SET updated_at = ? WHERE id = ?").run(Date.now(), conversationId);
    }
    return res.changes > 0;
  }

  append(id, role, content, meta = {}) {
    if (!id || !content) return;
    const now = Date.now();
    db.prepare(
      `INSERT INTO conversations (id, title, created_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at`
    ).run(id, "Nueva conversación", now, now);

    db.prepare(
      "INSERT INTO messages (conversation_id, role, content, provider, model, tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, role, content, meta.provider || null, meta.model || null, meta.tokens || null, now);

    db.prepare("UPDATE conversations SET updated_at = ? WHERE id = ?").run(now, id);
  }

  setTitle(id, title) {
    if (!id || !title) return;
    db.prepare("UPDATE conversations SET title = ? WHERE id = ?").run(
      String(title).slice(0, 80),
      id
    );
  }

  getContextMessages(conversationId) {
    if (!conversationId) return [];
    return db
      .prepare(
        "SELECT role, content FROM (SELECT id, role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT ?) ORDER BY id ASC"
      )
      .all(conversationId, MAX_CONTEXT_MESSAGES);
  }

  getFacts() {
    return db
      .prepare("SELECT id, fact FROM facts ORDER BY id ASC")
      .all()
      .map((r) => r.fact);
  }

  addFact(fact) {
    const clean = String(fact).trim();
    if (!clean) return;
    const existing = db.prepare("SELECT COUNT(*) AS c FROM facts").get().c;
    if (existing >= MAX_FACTS) {
      const oldest = db.prepare("SELECT id FROM facts ORDER BY id ASC LIMIT 1").get();
      if (oldest) db.prepare("DELETE FROM facts WHERE id = ?").run(oldest.id);
    }
    db.prepare("INSERT OR IGNORE INTO facts (fact, created_at) VALUES (?, ?)").run(clean, Date.now());
  }

  clearUserMemory() {
    db.prepare("DELETE FROM facts").run();
  }

  deleteFact(index) {
    const rows = db.prepare("SELECT id FROM facts ORDER BY id ASC").all();
    const target = rows[index];
    if (target) db.prepare("DELETE FROM facts WHERE id = ?").run(target.id);
  }

  detectFact(message) {
    const patterns = [/^recuerda(?: que)?\s+[:,-]?\s*(.+)/i, /^recuerda\s*:\s*(.+)/i];
    for (const re of patterns) {
      const m = String(message).match(re);
      if (m && m[1] && m[1].trim()) return m[1].trim();
    }
    return null;
  }

  buildMessages({ conversationId, message, memoryOn, provider }) {
    const messages = [];

    messages.push({
      role: "system",
      content:
        "Eres Akashi, un asistente personal amable y conciso. Por defecto responde en TEXTO PLANO: " +
        "sin markdown, sin asteriscos (**), sin tablas, sin encabezados (#), sin negritas ni cursivas. " +
        "Solo usa tablas, listas con viñetas o formato cuando el usuario lo pida explícitamente."
    });

    if (memoryOn) {
      const facts = this.getFacts();
      if (facts.length) {
        messages.push({
          role: "system",
          content: "Hechos que el usuario te ha pedido recordar:\n- " + facts.join("\n- ")
        });
      }
      if (conversationId) {
        messages.push(...this.getContextMessages(conversationId));
      }
    }

    messages.push({ role: "user", content: message });
    return messages;
  }
}

export const memoryService = new MemoryService();
