import "dotenv/config";

export const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || "127.0.0.1",
  ollamaUrl: process.env.OLLAMA_URL || "http://127.0.0.1:11434",
  defaultModel: process.env.DEFAULT_MODEL || "qwen2.5:7b",
  maxMessageLength: Number(process.env.MAX_MESSAGE_LENGTH || 8000),
  ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS || 3000),

  groqApiKey: process.env.GROQ_API_KEY || "",
  openrouterApiKey: process.env.OPENROUTER_API_KEY || "",

  providerPriority: (process.env.PROVIDER_PRIORITY || "groq,openrouter,ollama")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),

  defaults: {
    ollama: process.env.DEFAULT_MODEL || "qwen2.5:7b",
    groq: process.env.GROQ_DEFAULT_MODEL || "llama-3.3-70b-versatile",
    openrouter: process.env.OPENROUTER_DEFAULT_MODEL || "deepseek/deepseek-chat-v3-0324:free"
  },

  uploads: {
    dir: process.env.UPLOADS_DIR || "",
    maxBytes: Number(process.env.MAX_UPLOAD_MB || 10) * 1024 * 1024,
    maxPerRequest: Number(process.env.MAX_ATTACHMENTS || 5),
    maxExtractChars: Number(process.env.MAX_EXTRACT_CHARS || 50000),
    allowedExt: [".txt", ".md", ".json", ".csv", ".jpg", ".jpeg", ".png", ".webp", ".gif"]
  }
};
