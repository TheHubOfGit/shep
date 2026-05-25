import type {
  ProviderUsageSnapshot,
  UsageProvider,
  UsageProviderBudgetEntry,
  UsageWindowSnapshot,
} from "./types";
import {
  computePace,
  formatCost,
  formatPercent,
  formatReset,
  iterUsageAccounts,
  syntheticBudgetWindow,
  type PaceStatus,
} from "../components/usage/usageHelpers";

export interface UtilizationItem {
  id: string;
  provider: UsageProvider;
  label: string;
  usedPct: number;
  availablePct: number;
  /** @deprecated use usedPct / availablePct with quota display setting */
  pct: number;
  tokens: number;
  sublabel: string;
  pace: { status: PaceStatus; elapsedPct: number } | null;
  meta?: string;
}

type UtilWindow = "5h" | "7d" | "30d" | "365d";

function providerWindows(
  provider: UsageProvider,
  snap: ProviderUsageSnapshot,
  window: UtilWindow,
): UsageWindowSnapshot[] {
  const windows = snap.summaryWindows
    .filter((sw) => sw.usedPercent != null && sw.sourceType === "provider")
    .filter((sw) => sw.window === window || sw.window.startsWith("24h_"));

  if (provider !== "gemini") return windows;

  const pro = windows.find((sw) => sw.window === "24h_pro");
  return pro ? [pro] : windows;
}

function windowTokenTotal(snap: ProviderUsageSnapshot, window: UtilWindow): number {
  if (!snap.localDetails) return 0;
  if (window === "5h") return snap.localDetails.tokens5h;
  if (window === "7d") return snap.localDetails.tokens7d;
  return snap.localDetails.tokens30d;
}

function windowCostTotal(snap: ProviderUsageSnapshot, window: UtilWindow): number | null {
  if (!snap.localDetails) return null;
  if (window === "5h") return snap.localDetails.cost5h;
  if (window === "7d") return snap.localDetails.cost7d;
  if (window === "30d" || window === "365d") return snap.localDetails.costMonth;
  return null;
}

function quotaPercents(usedPercent: number, remainingPercent: number | null | undefined) {
  const usedPct = usedPercent;
  const availablePct =
    remainingPercent != null ? remainingPercent : Math.max(100 - usedPercent, 0);
  return { usedPct, availablePct };
}

function makeItem(
  base: Omit<UtilizationItem, "usedPct" | "availablePct" | "pct"> & { usedPct: number; availablePct?: number },
): UtilizationItem {
  const availablePct = base.availablePct ?? Math.max(100 - base.usedPct, 0);
  return {
    ...base,
    availablePct,
    pct: base.usedPct,
  };
}

function accountLabel(accountId: string, accountEmail: string | null, multi: boolean): string {
  if (!multi) return "";
  return accountEmail ?? accountId;
}

export function buildUtilizationItems(
  snapshots: Record<string, ProviderUsageSnapshot>,
  enabledProviderIds: string[],
  getBudget: (providerId: string) => UsageProviderBudgetEntry,
  window: UtilWindow,
  elapsedMonthPct?: number,
): UtilizationItem[] {
  const items: UtilizationItem[] = [];

  for (const provider of enabledProviderIds) {
    const config = getBudget(provider);
    const snap = snapshots[provider];

    if (
      config.budgetMode === "custom" &&
      config.monthlyBudget != null &&
      config.monthlyBudget > 0 &&
      snap?.localDetails
    ) {
      const periodCost =
        window === "30d" || window === "365d"
          ? snap.localDetails.costMonth
          : windowCostTotal(snap, window);
      const budgetWindow = syntheticBudgetWindow(provider, window === "365d" ? "7d" : (window as "5h" | "7d"), periodCost, config.monthlyBudget);
      if (budgetWindow?.usedPercent != null && budgetWindow.limit != null && budgetWindow.used != null) {
        const pace =
          window === "30d" || window === "365d"
            ? elapsedMonthPct != null
              ? {
                  status: (budgetWindow.usedPercent <= elapsedMonthPct * 0.8
                    ? "under"
                    : budgetWindow.usedPercent >= elapsedMonthPct * 1.2
                      ? "over"
                      : "on") as PaceStatus,
                  elapsedPct: elapsedMonthPct,
                }
              : null
            : computePace(budgetWindow);

        const { usedPct, availablePct } = quotaPercents(
          budgetWindow.usedPercent,
          budgetWindow.remainingPercent,
        );
        items.push(
          makeItem({
            id: `budget-${provider}`,
            provider,
            label: window === "30d" || window === "365d" ? "Monthly Budget" : `${window} Budget`,
            usedPct,
            availablePct,
            tokens: windowTokenTotal(snap, window),
            sublabel: `${formatCost(budgetWindow.used)} spent of ${formatCost(budgetWindow.limit)}`,
            pace,
          }),
        );
      }
    }
  }

  if (window === "5h" || window === "7d") {
    for (const provider of enabledProviderIds) {
      const snap = snapshots[provider];
      if (!snap) continue;

      const accounts = iterUsageAccounts(snap);
      const multi = accounts.length > 1;

      for (const account of accounts) {
        const accountSnap: ProviderUsageSnapshot = {
          ...snap,
          summaryWindows: account.summaryWindows,
          extraWindows: account.extraWindows,
        };
        const prefix = accountLabel(account.accountId, account.accountEmail, multi);

        providerWindows(provider, accountSnap, window).forEach((w) => {
          const pace = computePace(w);
          const windowLabel = w.window.startsWith("24h_") ? w.label : `${w.label} limit`;
          const { usedPct, availablePct } = quotaPercents(w.usedPercent!, w.remainingPercent);
          items.push(
            makeItem({
              id: `${account.accountId}-${w.windowId}`,
              provider,
              label: prefix ? `${prefix} · ${windowLabel}` : windowLabel,
              usedPct,
              availablePct,
              tokens: windowTokenTotal(snap, window),
              sublabel:
                w.remainingPercent != null
                  ? `${formatPercent(w.remainingPercent)} remaining · ${formatPercent(usedPct)} used`
                  : `${formatPercent(usedPct)} used`,
              pace,
              meta: w.resetAt ? `resets in ${formatReset(w.resetAt)}` : undefined,
            }),
          );
        });
      }
    }
  }

  const seenProviders = new Set(items.map((item) => item.provider));
  for (const provider of enabledProviderIds) {
    if (seenProviders.has(provider)) continue;
    const snap = snapshots[provider];
    const config = getBudget(provider);
    const cost = snap?.localDetails ? (windowCostTotal(snap, window) ?? 0) : 0;
    const tokens = snap?.localDetails ? windowTokenTotal(snap, window) : 0;

    if (config.budgetMode === "custom" && config.monthlyBudget != null && config.monthlyBudget > 0) {
      items.push(
        makeItem({
          id: `budget-${provider}`,
          provider,
          label: window === "30d" || window === "365d" ? "Monthly Budget" : `${window} Budget`,
          usedPct: 0,
          availablePct: 100,
          tokens,
          sublabel: `${formatCost(cost)} spent of ${formatCost(config.monthlyBudget)}`,
          pace: null,
        }),
      );
    } else {
      items.push(
        makeItem({
          id: `cost-${provider}`,
          provider,
          label: window === "30d" || window === "365d" ? "Monthly Cost" : `${window} Cost`,
          usedPct: 0,
          availablePct: 100,
          tokens,
          sublabel: formatCost(cost),
          pace: null,
        }),
      );
    }
  }

  return items;
}
