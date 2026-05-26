import { create } from "zustand";
import type { GitGraph } from "../lib/types";
import { gitLogGraph } from "../lib/tauri";

export interface RepoGraphState {
  graph: GitGraph | null;
  loading: boolean;
  error: string | null;
  /** Per-repo expanded/collapsed legend preference. Defaults to expanded. */
  legendCollapsed: boolean;
}

interface GitGraphStore {
  perRepo: Record<string, RepoGraphState>;
  refreshGraph: (repoPath: string) => Promise<void>;
  setLegendCollapsed: (repoPath: string, collapsed: boolean) => void;
  removeProject: (repoPath: string) => void;
}

const DEFAULT_STATE: RepoGraphState = {
  graph: null,
  loading: false,
  error: null,
  legendCollapsed: false,
};

function withState(
  prev: Record<string, RepoGraphState>,
  repoPath: string,
  patch: Partial<RepoGraphState>,
): Record<string, RepoGraphState> {
  const current = prev[repoPath] ?? DEFAULT_STATE;
  return { ...prev, [repoPath]: { ...current, ...patch } };
}

export const useGitGraphStore = create<GitGraphStore>((set) => ({
  perRepo: {},

  refreshGraph: async (repoPath: string) => {
    set((state) => ({
      perRepo: withState(state.perRepo, repoPath, { loading: true, error: null }),
    }));
    try {
      const graph = await gitLogGraph(repoPath);
      set((state) => ({
        perRepo: withState(state.perRepo, repoPath, {
          graph,
          loading: false,
          error: null,
        }),
      }));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      set((state) => ({
        perRepo: withState(state.perRepo, repoPath, {
          loading: false,
          error: message,
        }),
      }));
    }
  },

  setLegendCollapsed: (repoPath, collapsed) =>
    set((state) => ({
      perRepo: withState(state.perRepo, repoPath, { legendCollapsed: collapsed }),
    })),

  removeProject: (repoPath) =>
    set((state) => {
      if (!(repoPath in state.perRepo)) return state;
      const { [repoPath]: _drop, ...rest } = state.perRepo;
      void _drop;
      return { perRepo: rest };
    }),
}));
