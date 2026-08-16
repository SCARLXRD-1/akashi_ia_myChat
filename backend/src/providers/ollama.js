import { config } from "../config.js";
import { AIProvider } from "./base.js";

export class OllamaProvider extends AIProvider {
  get id() {
    return "ollama";
  }

  get name() {
    return "Ollama";
  }

  get defaultModel() {
    return config.defaultModel;
  }

  async isOnline() {
    try {
      const res = await fetch(`${config.ollamaUrl}/api/tags`, {
        signal: AbortSignal.timeout(config.ollamaTimeoutMs)
      });
      return res.ok;
    } catch (_) {
      return false;
    }
  }

  async listModels() {
    const res = await fetch(`${config.ollamaUrl}/api/tags`, {
      signal: AbortSignal.timeout(config.ollamaTimeoutMs)
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (Array.isArray(data.models) ? data.models : []).map((m) => ({
      id: m.name,
      name: m.name
    }));
  }

  async *streamChat({ model, messages, signal, images }) {
    const payload = {
      model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream: true
    };
    if (images && images.length) {
      payload.images = images.map((img) => img.base64);
    }

    const res = await fetch(`${config.ollamaUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Ollama HTTP ${res.status}: ${text}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIndex;
      while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);
        if (!line) continue;

        let json;
        try {
          json = JSON.parse(line);
        } catch (_) {
          continue;
        }

        if (json.message && typeof json.message.content === "string") {
          yield json.message.content;
        }

        if (json.done && (json.prompt_eval_count || json.eval_count)) {
          this.recordUsage({
            prompt_tokens: json.prompt_eval_count || 0,
            completion_tokens: json.eval_count || 0
          });
        }
      }
    }
  }
}
