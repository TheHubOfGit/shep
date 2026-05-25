import { computeAssistantOrder } from "./assistantProvidersResolve";
import type { AssistantProvidersSettings, UsageQuotaDisplay, UsageSortMode } from "./types";
import { buildUtilizationItems, type UtilizationItem } from "./usageUtilization";
import type { TimeWindow } from "../stores/useUsageStore";
import type { UsageProviderBudgetEntry, ProviderUsageSnapshot } from "./types";
import type { CodexBarProviderInfo } from "./types";

/** map codexbar usage provider ids to agent launcher ids for sort order */
const USAGE_TO_AGENT_ID: Record<string, string> = {
  antigravity: "agy",
  kiro: "kiro-cli",
  opencodego: "opencode",
};

export function usageProviderAgentId(providerId: string): string {
  return USAGE_TO_AGENT_ID[providerId] ?? providerId;
}

function providerSortIndex(
  providerId: string,
  sortMode: UsageSortMode,
  agentOrder: string[],
  customOrder: string[],
  codexbarOrder: string[],
): number {
  if (sortMode === "custom") {
    const idx = customOrder.indexOf(providerId);
    if (idx !== -1) return idx;
    const fallback = codexbarOrder.indexOf(providerId);
    return fallback === -1 ? Number.MAX_SAFE_INTEGER : fallback + customOrder.length;
  }

  if (sortMode === "agents") {
    const agentId = usageProviderAgentId(providerId);
    const idx = agentOrder.indexOf(agentId);
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
  }

  const idx = codexbarOrder.indexOf(providerId);
  return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
}

export function sortUtilizationItems(
  items: UtilizationItem[],
  sortMode: UsageSortMode,
  agentSettings: AssistantProvidersSettings,
  customOrder: string[],
  codexbarOrder: string[],
): UtilizationItem[] {
  if (sortMode === "quota-desc") {
    return [...items].sort(
      (a, b) =>
        b.availablePct - a.availablePct ||
        b.usedPct - a.usedPct ||
        a.label.localeCompare(b.label),
    );
  }

  const agentOrder = computeAssistantOrder(agentSettings);
  return [...items].sort((a, b) => {
    const providerDiff =
      providerSortIndex(a.provider, sortMode, agentOrder, customOrder, codexbarOrder) -
      providerSortIndex(b.provider, sortMode, agentOrder, customOrder, codexbarOrder);
    if (providerDiff !== 0) return providerDiff;
    return a.label.localeCompare(b.label) || b.usedPct - a.usedPct;
  });
}

export function itemDisplayPct(item: UtilizationItem, quotaDisplay: UsageQuotaDisplay): number {
  return quotaDisplay === "available" ? item.availablePct : item.usedPct;
}

export function itemDisplayLabel(quotaDisplay: UsageQuotaDisplay): string {
  return quotaDisplay === "available" ? "Available" : "Used";
}

export function itemTonePct(item: UtilizationItem, quotaDisplay: UsageQuotaDisplay): number {
  return quotaDisplay === "available" ? item.usedPct : item.availablePct;
}

export function buildSortedUtilizationItems(
  snapshots: Record<string, ProviderUsageSnapshot>,
  enabledProviderIds: string[],
  getBudget: (providerId: string) => UsageProviderBudgetEntry,
  window: Extract<TimeWindow, "5h" | "7d" | "30d" | "365d">,
  sortMode: UsageSortMode,
  customOrder: string[],
  quotaDisplay: UsageQuotaDisplay,
  agentSettings: AssistantProvidersSettings,
  codexbarProviders: CodexBarProviderInfo[],
  elapsedMonthPct?: number,
): UtilizationItem[] {
  void quotaDisplay;
  const items = buildUtilizationItems(
    snapshots,
    enabledProviderIds,
    getBudget,
    window,
    elapsedMonthPct,
  );
  return sortUtilizationItems(
    items,
    sortMode,
    agentSettings,
    customOrder,
    codexbarProviders.map((provider) => provider.id),
  );
}
