import { create } from "zustand";
import { getUsageSettings, saveUsageSettings } from "../lib/tauri";
import type { BudgetMode, UsageProviderBudgetEntry, UsageSettings } from "../lib/types";

const DEFAULT_SETTINGS: UsageSettings = {
  providers: [
    { id: "claude", budgetMode: "subscription", monthlyBudget: null },
    { id: "codex", budgetMode: "subscription", monthlyBudget: null },
    { id: "gemini", budgetMode: "subscription", monthlyBudget: null },
    { id: "opencode", budgetMode: "custom", monthlyBudget: 100 },
    { id: "pi", budgetMode: "custom", monthlyBudget: null },
  ],
  showDisabledProviders: false,
  sortMode: "agents",
  customOrder: [],
  quotaDisplay: "used",
};

interface UsageSettingsStore {
  settings: UsageSettings;
  hasLoaded: boolean;
  isSaving: boolean;
  error: string | null;
  loadSettings: () => Promise<void>;
  updateProviderBudget: (
    providerId: string,
    patch: Partial<Pick<UsageProviderBudgetEntry, "budgetMode" | "monthlyBudget">>,
  ) => Promise<void>;
  updateUsagePreferences: (
    patch: Partial<
      Pick<UsageSettings, "showDisabledProviders" | "sortMode" | "customOrder" | "quotaDisplay">
    >,
  ) => Promise<void>;
  reorderCustomUsageProviders: (orderedIds: string[]) => Promise<void>;
  getProviderBudget: (providerId: string) => UsageProviderBudgetEntry;
}

async function persistSettings(next: UsageSettings, prev: UsageSettings, set: (partial: object) => void) {
  set({ settings: next, isSaving: true, error: null });
  try {
    await saveUsageSettings(next);
    set({ isSaving: false });
  } catch (error) {
    set({
      settings: prev,
      isSaving: false,
      error: error instanceof Error ? error.message : "Failed to save usage settings",
    });
  }
}

export const useUsageSettingsStore = create<UsageSettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  hasLoaded: false,
  isSaving: false,
  error: null,

  loadSettings: async () => {
    try {
      const settings = await getUsageSettings();
      set({
        settings: {
          ...DEFAULT_SETTINGS,
          ...settings,
          providers: settings.providers ?? DEFAULT_SETTINGS.providers,
          customOrder: settings.customOrder ?? [],
        },
        hasLoaded: true,
        error: null,
      });
    } catch (error) {
      set({
        hasLoaded: true,
        error: error instanceof Error ? error.message : "Failed to load usage settings",
      });
    }
  },

  updateProviderBudget: async (providerId, patch) => {
    const prev = get().settings;
    const existing = prev.providers.find((entry) => entry.id === providerId);
    const nextProviders = existing
      ? prev.providers.map((entry) =>
          entry.id === providerId ? { ...entry, ...patch } : entry,
        )
      : [
          ...prev.providers,
          {
            id: providerId,
            budgetMode: (patch.budgetMode ?? "subscription") as BudgetMode,
            monthlyBudget: patch.monthlyBudget ?? null,
          },
        ];

    await persistSettings({ ...prev, providers: nextProviders }, prev, set);
  },

  updateUsagePreferences: async (patch) => {
    const prev = get().settings;
    await persistSettings({ ...prev, ...patch }, prev, set);
  },

  reorderCustomUsageProviders: async (orderedIds) => {
    const prev = get().settings;
    await persistSettings({ ...prev, customOrder: orderedIds, sortMode: "custom" }, prev, set);
  },

  getProviderBudget: (providerId) => {
    const entry = get().settings.providers.find((provider) => provider.id === providerId);
    return (
      entry ?? {
        id: providerId,
        budgetMode: "subscription",
        monthlyBudget: null,
      }
    );
  },
}));
