import claudeSrc from "../../assets/claude.svg";
import codexSrc from "../../assets/openai.svg";
import crofSrc from "../../assets/crof.png";
import cursorSrc from "../../assets/editor-cursor.svg";
import geminiSrc from "../../assets/gemini.svg";
import opencodeSrc from "../../assets/opencode-logo-dark.svg";
import piSrc from "../../assets/pi.svg";

const ANTIGRAVITY_LOGO_SRC =
  "https://antigravity.google/assets/image/brand/antigravity-icon__full-color.png";
const KIRO_LOGO_SRC = "https://kiro.dev/icon.svg?fe599162bb293ea0";
const CLINE_LOGO_SRC = "https://lobehub.com/icons/cline";

export const assistantLogoSrc: Record<string, string> = {
  agy: ANTIGRAVITY_LOGO_SRC,
  antigravity: ANTIGRAVITY_LOGO_SRC,
  claude: claudeSrc,
  cline: CLINE_LOGO_SRC,
  codex: codexSrc,
  gemini: geminiSrc,
  cursor: cursorSrc,
  "kiro-cli": KIRO_LOGO_SRC,
  kiro: KIRO_LOGO_SRC,
  opencode: opencodeSrc,
  opencodego: opencodeSrc,
  copilot: codexSrc,
  crof: crofSrc,
  pi: piSrc,
};

const MONO_ASSISTANT_LOGOS = new Set(["codex", "cursor", "opencode", "pi"]);

export function getAssistantLogoClass(assistantId: string): string | undefined {
  return MONO_ASSISTANT_LOGOS.has(assistantId) ? "themed-mono-logo" : undefined;
}
