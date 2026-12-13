import { accents, type BubbleShape, type Chat, type TextSize } from "./model";

export function accentColor(id: string): string {
  return (accents.find((a) => a.id === id) ?? accents[0]).color;
}

export const bubbleRadius: Record<BubbleShape, string> = {
  round: "1.25rem",
  soft: "0.8rem",
  sharp: "0.3rem",
};

export const textSizes: Record<TextSize, string> = {
  sm: "0.84rem",
  md: "0.9375rem",
  lg: "1.075rem",
};

/** Pinned chats first, then newest activity. */
export function chatSortKey(chat: Chat): string {
  return `${chat.pinned ? "1" : "0"}${chat.preview?.at ?? chat.createdAt}`;
}
