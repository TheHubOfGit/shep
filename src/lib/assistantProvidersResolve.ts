import { CODING_ASSISTANTS } from "../components/sidebar/constants";
import type { AssistantProvidersSettings, CodingAssistant, CustomAssistantProvider } from "./types";

const BUILTIN_IDS = new Set(CODING_ASSISTANTS.map((a) => a.id));

export function builtinAssistantPresetIds(): string[] {
  return CODING_ASSISTANTS.map((a) => a.id);
}

export function isBuiltinAssistantPresetId(id: string): boolean {
  return BUILTIN_IDS.has(id);
}

/** default + saved order, with any new agents appended */
export function computeAssistantOrder(settings: AssistantProvidersSettings): string[] {
  const defaultOrder = [
    ...CODING_ASSISTANTS.map((a) => a.id),
    ...settings.customs.map((c) => c.id),
  ];
  const knownIds = new Set(defaultOrder);
  const ordered: string[] = [];
  const seen = new Set<string>();

  for (const id of settings.order) {
    if (!knownIds.has(id) || seen.has(id)) continue;
    ordered.push(id);
    seen.add(id);
  }

  for (const id of defaultOrder) {
    if (seen.has(id)) continue;
    ordered.push(id);
    seen.add(id);
  }

  return ordered;
}

export function mergeAssistantProviders(settings: AssistantProvidersSettings): CodingAssistant[] {
  const hidden = new Set(settings.hiddenBuiltinIds);
  const builtinById = new Map(CODING_ASSISTANTS.map((a) => [a.id, a]));
  const customById = new Map(settings.customs.map((c) => [c.id, c]));
  const order = computeAssistantOrder(settings);
  const result: CodingAssistant[] = [];
  const seen = new Set<string>();

  for (const id of order) {
    if (seen.has(id) || hidden.has(id)) continue;
    const preset = builtinById.get(id);
    if (preset) {
      result.push({ ...preset });
      seen.add(id);
      continue;
    }
    const custom = customById.get(id);
    if (custom) {
      result.push(customFromDefinition(custom));
      seen.add(id);
    }
  }

  return result;
}

function customFromDefinition(c: CustomAssistantProvider): CodingAssistant {
  const prependArgs = c.prependArgs?.filter((token) => token.length > 0);
  return {
    id: c.id,
    name: c.name,
    command: c.command,
    prependArgs: prependArgs?.length ? prependArgs : undefined,
    yoloFlag: c.yoloFlag ?? null,
    modelFlag: c.modelFlag ?? null,
    docsUrl: c.docsUrl ?? undefined,
  };
}

export function isValidCustomAssistantId(id: string): boolean {
  return /^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/.test(id);
}
