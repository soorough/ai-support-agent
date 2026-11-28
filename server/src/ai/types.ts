export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/**
 * The one seam between the app and any language model.
 * Production uses OpenRouter; tests inject a fake.
 */
export interface AiClient {
  reply(messages: ChatMessage[]): Promise<string>;
}

export class AiUnavailableError extends Error {
  constructor(message = "The assistant is temporarily unavailable. Please try again.") {
    super(message);
    this.name = "AiUnavailableError";
  }
}

/** The account's daily free-model quota is used up; retrying other free models won't help. */
export class AiQuotaExceededError extends AiUnavailableError {
  constructor() {
    super("The assistant has reached today's usage limit. Please try again later.");
    this.name = "AiQuotaExceededError";
  }
}
