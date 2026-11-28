import { api } from "./client";
import type { Conversation, Message } from "./types";

export async function sendMessage(message: string, conversationId?: string) {
  const { data } = await api.post<{ conversation: Conversation; messages: [Message, Message] }>(
    "/chat/send",
    { message, conversationId },
  );
  return data;
}

export async function listConversations() {
  const { data } = await api.get<{ conversations: Conversation[] }>("/chat/history");
  return data.conversations;
}

export async function getConversation(id: string) {
  const { data } = await api.get<{ conversation: Conversation; messages: Message[] }>(
    `/chat/history/${id}`,
  );
  return data;
}

export async function deleteConversation(id: string) {
  await api.delete(`/chat/history/${id}`);
}
