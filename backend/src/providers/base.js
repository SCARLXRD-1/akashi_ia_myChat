export class AIProvider {
  constructor() {
    this.totalTokens = 0;
  }

  get id() {
    throw new Error("Not implemented");
  }

  get name() {
    throw new Error("Not implemented");
  }

  get defaultModel() {
    return null;
  }

  get visionModels() {
    return [];
  }

  static buildOpenAIMessages(messages, images) {
    if (!images || !images.length) return messages;
    const result = messages.map((m) => ({ ...m }));
    const last = result[result.length - 1];
    const content = [{ type: "text", text: last.content }];
    for (const img of images) {
      content.push({
        type: "image_url",
        image_url: { url: `data:${img.mimetype};base64,${img.base64}` }
      });
    }
    last.content = content;
    return result;
  }

  isConfigured() {
    return true;
  }

  async isOnline() {
    return this.isConfigured();
  }

  async listModels() {
    return [];
  }

  recordUsage(usage = {}) {
    let total = 0;
    if (Number.isFinite(usage.total_tokens) && usage.total_tokens > 0) {
      total = usage.total_tokens;
    } else if (
      Number.isFinite(usage.prompt_tokens) &&
      Number.isFinite(usage.completion_tokens)
    ) {
      total = usage.prompt_tokens + usage.completion_tokens;
    }
    if (total > 0) this.totalTokens += total;
    return total;
  }

  async getUsageInfo() {
    return { tokensUsed: this.totalTokens };
  }

  async *streamChat({ model, messages, signal, images }) {
    throw new Error("Not implemented");
  }
}
