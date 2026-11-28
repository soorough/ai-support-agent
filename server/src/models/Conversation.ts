import { Schema, model, Types, type InferSchemaType, type HydratedDocument } from "mongoose";

const conversationSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, maxlength: 80 },
  },
  { timestamps: true },
);

conversationSchema.index({ userId: 1, updatedAt: -1 });

export type Conversation = InferSchemaType<typeof conversationSchema>;
export type ConversationDoc = HydratedDocument<Conversation>;
export const ConversationModel = model("Conversation", conversationSchema);

export function toPublicConversation(c: ConversationDoc) {
  return { id: c.id as string, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt };
}
