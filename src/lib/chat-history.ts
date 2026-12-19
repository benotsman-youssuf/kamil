import type { UIMessage } from "ai";
import { db } from "@/lib/db";

export interface AiChatRecord {
  id: string;
  title: string;
  messages: UIMessage[];
  createdAt: string;
  updatedAt: string;
}

export function createChatId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function chatTitleFromMessages(messages: UIMessage[]): string {
  const firstUser = messages.find((message) => message.role === "user");
  if (!firstUser) return "محادثة جديدة";
  const text = firstUser.parts
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "محادثة جديدة";
  return text.length > 42 ? `${text.slice(0, 42).trim()}…` : text;
}

export function listChats(): Promise<AiChatRecord[]> {
  return db.aiChats.orderBy("updatedAt").reverse().toArray();
}

export function getChat(id: string): Promise<AiChatRecord | undefined> {
  return db.aiChats.get(id);
}

export async function saveChatMessages(
  id: string,
  messages: UIMessage[]
): Promise<AiChatRecord | null> {
  if (messages.length === 0) return null;
  const existing = await db.aiChats.get(id);
  const now = new Date().toISOString();
  const record: AiChatRecord = {
    id,
    title: existing?.title ?? chatTitleFromMessages(messages),
    messages,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.aiChats.put(record);
  return record;
}

export async function deleteChatRecord(id: string): Promise<void> {
  await db.aiChats.delete(id);
}
