import { assistantLogoSrc, getAssistantLogoClass } from "./assistantLogos";

/** map codexbar usage provider ids to assistant logo keys when they differ */
const LOGO_ALIASES: Record<string, string> = {
  antigravity: "agy",
  "kiro-cli": "kiro",
  kiro: "kiro-cli",
  opencodego: "opencode",
};

export function usageProviderLogoId(providerId: string): string {
  return LOGO_ALIASES[providerId] ?? providerId;
}

export function usageProviderLogoSrc(providerId: string): string | undefined {
  return assistantLogoSrc[usageProviderLogoId(providerId)];
}

export function usageProviderLogoClass(providerId: string): string | undefined {
  return getAssistantLogoClass(usageProviderLogoId(providerId));
}

const PROVIDER_LABELS: Record<string, string> = {
  codex: "Codex",
  claude: "Claude",
  gemini: "Gemini",
  opencode: "OpenCode",
  opencodego: "OpenCode Go",
  pi: "pi",
  cursor: "Cursor",
  kiro: "Kiro",
  antigravity: "Antigravity",
  copilot: "Copilot",
  crof: "Crof",
  factory: "Droid",
  zai: "z.ai",
  minimax: "MiniMax",
  kimi: "Kimi",
  vertexai: "Vertex AI",
  openai: "OpenAI",
  openrouter: "OpenRouter",
  grok: "Grok",
  groq: "GroqCloud",
};

export function getUsageProviderLabel(providerId: string, fallbackLabel?: string): string {
  return PROVIDER_LABELS[providerId] ?? fallbackLabel ?? providerId;
}
