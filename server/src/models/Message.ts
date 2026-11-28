import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";

const messageSchema = new Schema(
  {
    conversationId: { type: Types.ObjectId, ref: "Conversation", required: true },
    userId: { type: Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
  },
  { timestamps: true },
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

export type Message = InferSchemaType<typeof messageSchema>;
export type MessageDoc = HydratedDocument<Message>;
export const MessageModel = model("Message", messageSchema);

export function toPublicMessage(m: Pick<MessageDoc, "id" | "role" | "content" | "createdAt">) {
  return { id: m.id as string, role: m.role, content: m.content, createdAt: m.createdAt };
}
