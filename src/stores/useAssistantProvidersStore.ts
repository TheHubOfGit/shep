import { create } from "zustand";
import type { AssistantProvidersSettings, CustomAssistantProvider } from "../lib/types";
import {
  getAssistantProvidersSettings,
  saveAssistantProvidersSettings,
} from "../lib/tauri";
import {
  computeAssistantOrder,
  isBuiltinAssistantPresetId,
  isValidCustomAssistantId,
  mergeAssistantProviders,
} from "../lib/assistantProvidersResolve";

const DEFAULT_SETTINGS: AssistantProvidersSettings = {
  hiddenBuiltinIds: [],
  customs: [],
  order: [],
};

function normalizeSettings(input: AssistantProvidersSettings): AssistantProvidersSettings {
  const base: AssistantProvidersSettings = {
    hiddenBuiltinIds: [...new Set(input.hiddenBuiltinIds)],
    customs: [...input.customs],
    order: [...input.order],
  };
  return {
    ...base,
    order: computeAssistantOrder(base),
  };
}

interface AssistantProvidersStore {
  settings: AssistantProvidersSettings;
  hasLoaded: boolean;
  isSaving: boolean;
  error: string | null;
  loadSettings: () => Promise<void>;
  /** merged built-in presets (respecting visibility) plus customs */
  getResolvedAssistants: () => ReturnType<typeof mergeAssistantProviders>;
  setBuiltinShown: (id: string, shown: boolean) => Promise<void>;
  reorderAgents: (agentId: string, toIndex: number) => Promise<void>;
  addCustom: (entry: Omit<CustomAssistantProvider, never>) => Promise<string | undefined>;
  removeCustom: (id: string) => Promise<void>;
}

async function persistSettings(
  prev: AssistantProvidersSettings,
  next: AssistantProvidersSettings,
  set: (partial: Partial<AssistantProvidersStore>) => void,
): Promise<boolean> {
  const normalized = normalizeSettings(next);
  set({ settings: normalized, isSaving: true, error: null });
  try {
    await saveAssistantProvidersSettings(normalized);
    set({ isSaving: false });
    return true;
  } catch (error) {
    set({
      settings: prev,
      isSaving: false,
      error: error instanceof Error ? error.message : "Failed to save assistant provider settings",
    });
    return false;
  }
}

export const useAssistantProvidersStore = create<AssistantProvidersStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  hasLoaded: false,
  isSaving: false,
  error: null,

  loadSettings: async () => {
    try {
      const loaded = normalizeSettings(await getAssistantProvidersSettings());
      set({ settings: loaded, hasLoaded: true, error: null });
    } catch (error) {
      set({
        settings: DEFAULT_SETTINGS,
        hasLoaded: true,
        error: error instanceof Error ? error.message : "Failed to load assistant provider settings",
      });
    }
  },

  getResolvedAssistants: () => mergeAssistantProviders(get().settings),

  setBuiltinShown: async (id, shown) => {
    const prev = get().settings;
    const hiddenSet = new Set(prev.hiddenBuiltinIds);
    if (shown) hiddenSet.delete(id);
    else hiddenSet.add(id);
    const next: AssistantProvidersSettings = {
      ...prev,
      hiddenBuiltinIds: [...hiddenSet].sort(),
    };
    await persistSettings(prev, next, set);
  },

  reorderAgents: async (agentId, toIndex) => {
    const prev = get().settings;
    const order = computeAssistantOrder(prev);
    const fromIndex = order.indexOf(agentId);
    if (fromIndex === -1) return;

    const boundedIndex = Math.max(0, Math.min(toIndex, order.length));
    const targetIndex = boundedIndex > fromIndex ? boundedIndex - 1 : boundedIndex;
    if (fromIndex === targetIndex) return;

    const nextOrder = [...order];
    const [moved] = nextOrder.splice(fromIndex, 1);
    nextOrder.splice(targetIndex, 0, moved);

    const next: AssistantProvidersSettings = {
      ...prev,
      order: nextOrder,
    };
    await persistSettings(prev, next, set);
  },

  addCustom: async (entry) => {
    const trimmedId = entry.id.trim();
    if (!isValidCustomAssistantId(trimmedId)) {
      return "Use a lowercase slug (letters, numbers, single hyphens): e.g. my-cli";
    }
    if (isBuiltinAssistantPresetId(trimmedId)) {
      return "That id is reserved for a built-in preset";
    }
    const prev = get().settings;
    if (prev.customs.some((c) => c.id === trimmedId)) {
      return "An agent with that id already exists";
    }
    const prependArgs =
      entry.prependArgs?.map((arg) => arg.trim()).filter((arg) => arg.length > 0) ?? [];

    const custom: CustomAssistantProvider = {
      id: trimmedId,
      name: entry.name.trim() || trimmedId,
      command: entry.command.trim(),
      prependArgs: prependArgs.length > 0 ? prependArgs : undefined,
      yoloFlag: entry.yoloFlag?.trim() ? entry.yoloFlag.trim() : null,
      modelFlag: entry.modelFlag?.trim() ? entry.modelFlag.trim() : null,
      docsUrl: entry.docsUrl?.trim() ? entry.docsUrl.trim() : null,
    };

    if (!custom.command) return "command is required";

    const next: AssistantProvidersSettings = {
      ...prev,
      customs: [...prev.customs, custom],
      order: [...computeAssistantOrder(prev), trimmedId],
    };

    const ok = await persistSettings(prev, next, set);
    if (!ok) return get().error ?? "failed to save";
    return undefined;
  },

  removeCustom: async (id: string) => {
    const prev = get().settings;
    const next: AssistantProvidersSettings = {
      ...prev,
      customs: prev.customs.filter((c) => c.id !== id),
      order: computeAssistantOrder(prev).filter((entryId) => entryId !== id),
    };
    await persistSettings(prev, next, set);
  },
}));
