import type { CodingAssistant } from "../../lib/types";

export const CODING_ASSISTANTS: CodingAssistant[] = [
  { id: "claude", name: "Claude Code", command: "claude", yoloFlag: "--dangerously-skip-permissions", modelFlag: "--model" },
  { id: "codex", name: "Codex", command: "codex", yoloFlag: "--full-auto", modelFlag: "--model" },
  { id: "gemini", name: "Gemini", command: "gemini", yoloFlag: "--yolo", modelFlag: "--model" },
  { id: "agy", name: "Antigravity", command: "agy", yoloFlag: "--dangerously-skip-permissions", modelFlag: null },
  { id: "cursor", name: "Cursor Agent", command: "agent", yoloFlag: "--yolo", modelFlag: "--model" },
  { id: "opencode", name: "Open Code", command: "opencode", yoloFlag: null, modelFlag: "--model" },
  { id: "pi", name: "pi", command: "pi", yoloFlag: null, modelFlag: "--model" },
  { id: "cline", name: "Cline", command: "cline", prependArgs: ["kanban"], yoloFlag: null, modelFlag: null },
  {
    id: "kiro-cli",
    name: "Kiro",
    command: "kiro-cli",
    prependArgs: ["chat"],
    yoloFlag: "--trust-all-tools",
    modelFlag: "--model",
  },
];

export const ASSISTANT_INSTALL_URLS: Record<string, string> = {
  claude: "https://code.claude.com/docs/en",
  codex: "https://github.com/openai/codex",
  gemini: "https://github.com/google-gemini/gemini-cli",
  agy: "https://antigravity.google/docs/cli-overview",
  cursor: "https://cursor.com/docs/cli/overview",
  opencode: "https://opencode.ai/",
  pi: "https://pi.dev/",
  "kiro-cli": "https://kiro.dev/docs/cli/installation/",
};
