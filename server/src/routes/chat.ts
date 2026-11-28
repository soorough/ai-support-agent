import { Router } from "express";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { AiClient, ChatMessage } from "../ai/types.js";
import { SYSTEM_PROMPT } from "../ai/systemPrompt.js";
import { ConversationModel, toPublicConversation } from "../models/Conversation.js";
import { MessageModel, toPublicMessage } from "../models/Message.js";
import { HttpError } from "../middleware/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { chatLimiter } from "../middleware/rateLimit.js";

const MAX_MESSAGE_LENGTH = 4000;
const TITLE_LENGTH = 60;

const sendSchema = z.object({
  message: z
    .string({ error: "Message is required" })
    .trim()
    .min(1, "Message cannot be empty")
    .max(MAX_MESSAGE_LENGTH, `Message must be at most ${MAX_MESSAGE_LENGTH} characters`),
  conversationId: z.string().optional(),
});

function makeTitle(message: string) {
  const oneLine = message.replace(/\s+/g, " ").trim();
  return oneLine.length > TITLE_LENGTH ? `${oneLine.slice(0, TITLE_LENGTH - 1)}…` : oneLine;
}

async function findOwnedConversation(id: string, userId: string) {
  if (!isValidObjectId(id)) throw new HttpError(404, "Conversation not found");
  // Scoping by userId means another user's conversation looks exactly like a missing one.
  const conversation = await ConversationModel.findOne({ _id: id, userId });
  if (!conversation) throw new HttpError(404, "Conversation not found");
  return conversation;
}

export function chatRouter(config: AppConfig, ai: AiClient) {
  const router = Router();
  router.use(requireAuth(config));

  router.post("/send", chatLimiter(config.rateLimits.chat, config.clientIpHeader), async (req, res) => {
    const userId = req.userId!;
    const { message, conversationId } = sendSchema.parse(req.body);

    const existing = conversationId ? await findOwnedConversation(conversationId, userId) : null;

    const prior = existing
      ? (
          await MessageModel.find({ conversationId: existing._id })
            .sort({ createdAt: -1, _id: -1 })
            .limit(Math.max(config.historyWindow - 1, 0))
        ).reverse()
      : [];

    const prompt: ChatMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      ...prior.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: message },
    ];

    // Ask the model first: if it fails, nothing is stored and the user can simply retry.
    const reply = await ai.reply(prompt);

    const conversation =
      existing ?? (await ConversationModel.create({ userId, title: makeTitle(message) }));

    const [userMessage, assistantMessage] = await MessageModel.insertMany([
      { conversationId: conversation._id, userId, role: "user", content: message },
      { conversationId: conversation._id, userId, role: "assistant", content: reply },
    ]);

    if (existing) {
      existing.set("updatedAt", new Date());
      await existing.save();
    }

    res.status(existing ? 200 : 201).json({
      conversation: toPublicConversation(conversation),
      messages: [toPublicMessage(userMessage!), toPublicMessage(assistantMessage!)],
    });
  });

  router.get("/history", async (req, res) => {
    const conversations = await ConversationModel.find({ userId: req.userId })
      .sort({ updatedAt: -1 })
      .limit(100);
    res.json({ conversations: conversations.map(toPublicConversation) });
  });

  router.get("/history/:conversationId", async (req, res) => {
    const conversation = await findOwnedConversation(req.params.conversationId, req.userId!);
    const messages = await MessageModel.find({ conversationId: conversation._id }).sort({
      createdAt: 1,
      _id: 1,
    });
    res.json({
      conversation: toPublicConversation(conversation),
      messages: messages.map(toPublicMessage),
    });
  });

  router.delete("/history/:conversationId", async (req, res) => {
    const conversation = await findOwnedConversation(req.params.conversationId, req.userId!);
    await MessageModel.deleteMany({ conversationId: conversation._id });
    await conversation.deleteOne();
    res.status(204).end();
  });

  return router;
}
