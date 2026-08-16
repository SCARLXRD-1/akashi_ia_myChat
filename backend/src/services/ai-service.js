import { config } from "../config.js";
import { OllamaProvider } from "../providers/ollama.js";
import { GroqProvider } from "../providers/groq.js";
import { OpenRouterProvider } from "../providers/openrouter.js";

class AIService {
  constructor() {
    this.providers = [];
  }

  init() {
    const available = {
      ollama: new OllamaProvider(),
      groq: new GroqProvider(config.groqApiKey),
      openrouter: new OpenRouterProvider(config.openrouterApiKey)
    };

    this.providers = config.providerPriority
      .map((id) => available[id])
      .filter(Boolean);

    if (!this.providers.length) {
      this.providers = Object.values(available);
    }
  }

  getProviders() {
    return this.providers;
  }

  getProvider(id) {
    return this.providers.find((p) => p.id === id) || null;
  }

  getDefault() {
    const configured = this.providers.filter((p) => p.isConfigured());
    return (configured[0] || this.providers[0]) || null;
  }

  async listModels(providerId) {
    const provider = this.getProvider(providerId) || this.getDefault();
    if (!provider || !provider.isConfigured()) return [];
    return provider.listModels();
  }

  providersInOrder(providerId, fallback) {
    const requested = providerId ? this.getProvider(providerId) : null;
    const ordered = [];
    if (requested) ordered.push(requested);
    for (const p of this.providers) {
      if (p !== requested) ordered.push(p);
    }
    if (!fallback) return requested ? [requested] : ordered;
    return ordered;
  }

  async *stream({ providerId, model, messages, images, signal, fallback = true }) {
    const ordered = this.providersInOrder(providerId, fallback);
    const errors = [];

    for (const provider of ordered) {
      if (!provider.isConfigured()) {
        errors.push(`${provider.name}: no configurado`);
        continue;
      }

      let selectedModel = model || provider.defaultModel;
      if (images && images.length) {
        if (provider.visionModels.length && !provider.visionModels.includes(selectedModel)) {
          selectedModel = provider.visionModels[0];
        }
      }

      let started = false;
      try {
        for await (const chunk of provider.streamChat({
          model: selectedModel,
          messages,
          images,
          signal
        })) {
          started = true;
          yield chunk;
        }
        return;
      } catch (err) {
        errors.push(`${provider.name}: ${err.message}`);
        if (started) throw err;
      }
    }

    throw new Error(`Sin provider disponible: ${errors.join(" | ")}`);
  }

  async status() {
    const providers = [];
    for (const p of this.providers) {
      const configured = p.isConfigured();
      let online = false;
      let models = [];
      if (configured) {
        try {
          online = await p.isOnline();
        } catch (_) {
          online = false;
        }
        if (online) {
          try {
            models = await p.listModels();
          } catch (_) {
            models = [];
          }
        }
      }
      providers.push({
        id: p.id,
        name: p.name,
        configured,
        online,
        models
      });
    }
    return providers;
  }
}

const aiService = new AIService();
aiService.init();

export { aiService };
