import { create } from "zustand";
import type { CodexBarCliStatus, CodexBarProviderInfo } from "../lib/types";
import {
  getCodexbarCliStatus,
  getCodexbarProviders,
  reorderCodexbarProviders,
  setCodexbarProviderEnabled,
} from "../lib/tauri";

interface CodexbarProvidersStore {
  providers: CodexBarProviderInfo[];
  cliStatus: CodexBarCliStatus | null;
  hasLoaded: boolean;
  isSaving: boolean;
  error: string | null;
  loadProviders: () => Promise<void>;
  setEnabled: (id: string, enabled: boolean) => Promise<void>;
  reorder: (orderedIds: string[]) => Promise<void>;
  enabledProviderIds: () => string[];
}

export const useCodexbarProvidersStore = create<CodexbarProvidersStore>((set, get) => ({
  providers: [],
  cliStatus: null,
  hasLoaded: false,
  isSaving: false,
  error: null,

  loadProviders: async () => {
    try {
      const [providers, cliStatus] = await Promise.all([
        getCodexbarProviders(),
        getCodexbarCliStatus(),
      ]);
      set({ providers, cliStatus, hasLoaded: true, error: null });
    } catch (error) {
      set({
        hasLoaded: true,
        error: error instanceof Error ? error.message : "Failed to load CodexBar providers",
      });
    }
  },

  setEnabled: async (id, enabled) => {
    const prev = get().providers;
    const next = prev.map((provider) =>
      provider.id === id ? { ...provider, enabled } : provider,
    );
    set({ providers: next, isSaving: true, error: null });
    try {
      await setCodexbarProviderEnabled(id, enabled);
      set({ isSaving: false });
    } catch (error) {
      set({
        providers: prev,
        isSaving: false,
        error: error instanceof Error ? error.message : "Failed to update CodexBar provider",
      });
    }
  },

  reorder: async (orderedIds) => {
    const prev = get().providers;
    const byId = new Map(prev.map((provider) => [provider.id, provider]));
    const next: CodexBarProviderInfo[] = [];
    const seen = new Set<string>();

    for (const id of orderedIds) {
      const provider = byId.get(id);
      if (provider && !seen.has(id)) {
        next.push(provider);
        seen.add(id);
      }
    }
    for (const provider of prev) {
      if (!seen.has(provider.id)) next.push(provider);
    }

    set({ providers: next, isSaving: true, error: null });
    try {
      await reorderCodexbarProviders(next.map((provider) => provider.id));
      set({ isSaving: false });
    } catch (error) {
      set({
        providers: prev,
        isSaving: false,
        error: error instanceof Error ? error.message : "Failed to reorder CodexBar providers",
      });
    }
  },

  enabledProviderIds: () =>
    get()
      .providers.filter((provider) => provider.enabled)
      .map((provider) => provider.id),
}));
