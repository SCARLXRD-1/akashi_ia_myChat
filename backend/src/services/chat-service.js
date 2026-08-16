import fs from "node:fs";
import { config } from "../config.js";
import { aiService } from "./ai-service.js";
import { memoryService } from "./memory-service.js";
import { getAttachment, linkAttachments } from "./uploads-service.js";

export class ChatError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function processChat({
  message,
  conversationId,
  provider,
  model,
  memory,
  attachments,
  signal,
  emit
}) {
  if (typeof message !== "string" || !message.trim()) {
    throw new ChatError(400, "El campo 'message' es obligatorio.");
  }
  if (message.length > config.maxMessageLength) {
    throw new ChatError(400, "El mensaje excede el límite permitido.");
  }

  const memoryOn = memory !== false;
  const selectedProvider = aiService.getProvider(provider) || aiService.getDefault();
  if (!selectedProvider) {
    throw new ChatError(503, "No hay ningún provider configurado.");
  }

  const isNewConversation = conversationId
    ? !memoryService.conversationExists(conversationId)
    : false;

  const attachmentIds = (Array.isArray(attachments) ? attachments : [])
    .filter((id) => typeof id === "string")
    .slice(0, config.uploads.maxPerRequest);

  const images = [];
  const contextMessages = [];
  for (const id of attachmentIds) {
    const row = getAttachment(id);
    if (!row) continue;
    if (row.kind === "image") {
      try {
        images.push({
          base64: await fs.promises.readFile(row.path, "base64"),
          mimetype: row.mimetype
        });
      } catch (err) {
        console.error("[chat] imagen no legible:", err.message);
      }
    } else if (row.content) {
      contextMessages.push({
        role: "user",
        content: `[Contenido del archivo adjunto "${row.filename}" (${row.mimetype})]\n${row.content}`
      });
    }
  }

  if (conversationId && attachmentIds.length) {
    linkAttachments(attachmentIds, conversationId);
  }

  const fact = memoryService.detectFact(message);
  if (memoryOn && fact) {
    memoryService.addFact(fact);
  }

  const messages = memoryService.buildMessages({
    conversationId,
    message,
    memoryOn,
    provider: selectedProvider.id
  });

  if (contextMessages.length) {
    const last = messages.pop();
    messages.push(...contextMessages, last);
  }

  const selectedModel =
    typeof model === "string" && model.trim() ? model.trim() : selectedProvider.defaultModel;

  const tokensBefore = selectedProvider.totalTokens;
  let responseText = "";
  for await (const chunk of aiService.stream({
    providerId: selectedProvider.id,
    model: selectedModel,
    messages,
    images,
    signal
  })) {
    responseText += chunk;
    if (typeof emit === "function") emit(chunk);
  }

  const tokensUsed = selectedProvider.totalTokens - tokensBefore;

  if (memoryOn && conversationId && responseText.trim()) {
    memoryService.append(conversationId, "user", message, {
      provider: selectedProvider.id,
      model: selectedModel
    });
    memoryService.append(conversationId, "assistant", responseText, {
      provider: selectedProvider.id,
      model: selectedModel,
      tokens: tokensUsed
    });
    if (isNewConversation) {
      memoryService.setTitle(conversationId, message);
    }
  }

  return { text: responseText, conversationId, provider: selectedProvider.id, model: selectedModel, tokensUsed };
}
