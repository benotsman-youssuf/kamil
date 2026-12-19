import type { UIMessage } from "ai";
import {
  PRESENT_VERSES_TOOL,
  safeParsePresentVerses,
  type PresentVersesInput,
} from "@/lib/assistant";

const MAX_REQUEST_MESSAGES = 8;
const MAX_SESSION_MEMORY_CHARS = 6000;

export function getUserText(message: UIMessage): string {
  return message.parts
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join("\n")
    .trim();
}

export function getPresentVerses(
  message: UIMessage
): PresentVersesInput | null {
  let found: PresentVersesInput | null = null;
  for (const part of message.parts) {
    if (part.type === `tool-${PRESENT_VERSES_TOOL}`) {
      const parsed = safeParsePresentVerses(
        (part as { input?: unknown }).input
      );
      if (parsed) found = parsed;
    }
  }
  return found;
}

export function buildSessionMemory(messages: UIMessage[]): string {
  const end =
    messages.length > 0 && messages[messages.length - 1]?.role === "user"
      ? messages.length - 1
      : messages.length;
  const lines: string[] = [];
  for (let index = 0; index < end; index += 1) {
    const message = messages[index];
    if (!message) continue;
    if (message.role === "user") {
      const text = getUserText(message).replace(/\s+/g, " ").slice(0, 600);
      if (text) lines.push(`المستخدم: ${text}`);
    } else if (message.role === "assistant") {
      const present = getPresentVerses(message);
      if (!present) continue;
      const refs = present.verses
        .map((verse) => `${verse.surah}:${verse.ayah}`)
        .join("، ");
      lines.push(
        `المساعد: ${present.intro}${refs ? ` [الآيات: ${refs}]` : " [بدون آيات]"}`
      );
    }
  }
  return lines.join("\n").slice(-MAX_SESSION_MEMORY_CHARS);
}

export function getRecentMessagesForRequest(
  messages: UIMessage[]
): UIMessage[] {
  if (messages.length <= MAX_REQUEST_MESSAGES) return messages;
  const tail = messages.slice(-MAX_REQUEST_MESSAGES);
  const firstUserIndex = tail.findIndex((message) => message.role === "user");
  return firstUserIndex === -1 ? tail : tail.slice(firstUserIndex);
}
