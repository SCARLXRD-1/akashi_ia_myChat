import { config } from "../config.js";
import { AIProvider } from "./base.js";

const BASE_URL = "https://api.groq.com/openai/v1";

export class GroqProvider extends AIProvider {
  constructor(apiKey) {
    super();
    this.apiKey = apiKey;
  }

  get id() {
    return "groq";
  }

  get name() {
    return "Groq";
  }

  get defaultModel() {
    return config.defaults.groq;
  }

  get visionModels() {
    return [];
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  async getUsageInfo() {
    return {
      tokensUsed: this.totalTokens,
      rateLimit: this.lastRateLimit || null
    };
  }

  async listModels() {
    const res = await fetch(`${BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
      signal: AbortSignal.timeout(config.ollamaTimeoutMs)
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (Array.isArray(data.data) ? data.data : [])
      .map((m) => ({ id: m.id, name: m.id }))
      .filter(
        (m) =>
          !m.id.startsWith("whisper") &&
          !/orpheus|prompt-guard|safeguard|saferproxy/i.test(m.id)
      );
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
      throw new Error(`Groq HTTP ${res.status}: ${text.slice(0, 300)}`);
    }

    this.lastRateLimit = {
      limitRequests: res.headers.get("x-ratelimit-limit-requests"),
      remainingRequests: res.headers.get("x-ratelimit-remaining-requests"),
      limitTokens: res.headers.get("x-ratelimit-limit-tokens"),
      remainingTokens: res.headers.get("x-ratelimit-remaining-tokens"),
      resetTokens: res.headers.get("x-ratelimit-reset-tokens")
    };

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
        } else if (json.x_groq && json.x_groq.usage) {
          this.recordUsage(json.x_groq.usage);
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
