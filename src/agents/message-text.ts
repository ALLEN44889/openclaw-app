import type { AgentMessage } from "@mariozechner/pi-agent-core";

/**
 * Extract the text content from a message.
 * Handles both string content and array content blocks with `.text` fields.
 */
export function extractMessageText(message: AgentMessage): string {
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") {
    return content.trim();
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return (content as { text?: unknown }[])
    .map((b) => (b && typeof b === "object" && typeof b.text === "string" ? b.text : ""))
    .join("")
    .trim();
}

/**
 * Check whether a message carries meaningful (non-boilerplate) content.
 * A message is meaningful if it has non-boilerplate text, or if its content
 * is a non-empty array (e.g., image-only content blocks).
 */
export function isMeaningfulMessage(message: AgentMessage, boilerplatePrefixes: string[]): boolean {
  const text = extractMessageText(message);
  if (text.length > 0) {
    return !boilerplatePrefixes.some((p) => text === p || text.startsWith(p + "\n"));
  }
  const content = (message as { content?: unknown }).content;
  if (Array.isArray(content) && content.length > 0) {
    return true;
  }
  return false;
}
