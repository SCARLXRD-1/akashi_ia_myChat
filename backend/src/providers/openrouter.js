import { config } from "../config.js";
import { AIProvider } from "./base.js";

const BASE_URL = "https://openrouter.ai/api/v1";

export class OpenRouterProvider extends AIProvider {
  constructor(apiKey) {
    super();
    this.apiKey = apiKey;
  }

  get id() {
    return "openrouter";
  }

  get name() {
    return "OpenRouter";
  }

  get defaultModel() {
    return config.defaults.openrouter;
  }

  get visionModels() {
    return [
      "qwen/qwen2.5-vl-32b-instruct:free",
      "qwen/qwen2.5-vl-72b-instruct:free",
      "google/gemma-3-27b-it:free",
      "meta-llama/llama-3.2-11b-vision-instruct:free"
    ];
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  async getUsageInfo() {
    const info = { tokensUsed: this.totalTokens, quota: null };
    try {
      const res = await fetch(`${BASE_URL}/auth/key`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(config.ollamaTimeoutMs)
      });
      if (!res.ok) return info;
      const body = await res.json();
      const d = body.data || {};
      info.quota = {
        isFreeTier: Boolean(d.is_free_tier),
        usage: d.usage ?? null,
        limit: d.limit ?? null,
        rateLimit: d.rate_limit || null
      };
    } catch (_) {}
    return info;
  }

  async listModels() {
    const res = await fetch(`${BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
      signal: AbortSignal.timeout(config.ollamaTimeoutMs)
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (Array.isArray(data.data) ? data.data : [])
      .filter((m) => m.id.endsWith(":free"))
      .map((m) => ({ id: m.id, name: m.id }));
  }

  async *streamChat({ model, messages, signal, images }) {
    const payloadMessages = AIProvider.buildOpenAIMessages(messages, images);
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({ model, messages: payloadMessages, stream: true }),
      signal
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`OpenRouter HTTP ${res.status}: ${text.slice(0, 300)}`);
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
        if (!line.startsWith("data:")) continue;

        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;

        let json;
        try {
          json = JSON.parse(payload);
        } catch (_) {
          continue;
        }

        if (json.usage) {
          this.recordUsage(json.usage);
        }

        const delta =
          json.choices &&
          json.choices[0] &&
          json.choices[0].delta &&
          json.choices[0].delta.content;
        if (typeof delta === "string" && delta.length) {
          yield delta;
        }
      }
    }
  }
}
