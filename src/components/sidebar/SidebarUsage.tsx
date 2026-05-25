import { useMemo, useState, useCallback } from "react";
import { useUsageStore, type TimeWindow } from "../../stores/useUsageStore";
import { useUsageSettingsStore } from "../../stores/useUsageSettingsStore";
import { useCodexbarProvidersStore } from "../../stores/useCodexbarProvidersStore";
import { useAssistantProvidersStore } from "../../stores/useAssistantProvidersStore";
import { useUIStore } from "../../stores/useUIStore";
import { usageProviderLogoClass, usageProviderLogoSrc } from "../../lib/usageProviderLogos";
import { type UtilizationItem } from "../../lib/usageUtilization";
import {
  buildSortedUtilizationItems,
  itemDisplayLabel,
  itemDisplayPct,
  itemTonePct,
} from "../../lib/usageSort";
import {
  TONE_COLORS,
  TONE_TRACK,
  barTone,
  formatPercent,
  formatTokenCount,
  getProviderLabel,
  paceLabel,
  type PaceStatus,
} from "../usage/usageHelpers";
import type { UsageQuotaDisplay } from "../../lib/types";

type SidebarWindow = Extract<TimeWindow, "5h" | "7d">;

const WINDOWS: { key: SidebarWindow; label: string }[] = [
  { key: "5h", label: "5h" },
  { key: "7d", label: "7d" },
];

const PACE_LABEL_COLORS: Record<PaceStatus, string> = {
  under: "var(--status-added)",
  on: "var(--text-muted)",
  over: "var(--status-crashed)",
};

interface TooltipState {
  item: UtilizationItem;
  rect: DOMRect;
  quotaDisplay: UsageQuotaDisplay;
}

function UsageTooltip({ tip }: { tip: TooltipState }) {
  const { item, quotaDisplay } = tip;
  const top = tip.rect.top + tip.rect.height / 2;
  const left = tip.rect.right + 10;
  const logoSrc = usageProviderLogoSrc(item.provider);

  return (
    <div
      className="sidebar-usage__tooltip"
      style={{ top, left, transform: "translateY(-50%)" }}
    >
      <div className="sidebar-usage__tooltip-header">
        {logoSrc && (
          <img
            src={logoSrc}
            alt=""
            className={`sidebar-usage__icon ${usageProviderLogoClass(item.provider) ?? ""}`}
            style={{ opacity: 1 }}
          />
        )}
        <span>{getProviderLabel(item.provider)}</span>
        <span className="sidebar-usage__tooltip-window">{item.label}</span>
      </div>

      <div className="sidebar-usage__tooltip-rows">
        <div className="sidebar-usage__tooltip-row sidebar-usage__tooltip-row--total">
          <span>{itemDisplayLabel(quotaDisplay)}</span>
          <span>{formatPercent(itemDisplayPct(item, quotaDisplay))}</span>
        </div>
        <div className="sidebar-usage__tooltip-row">
          <span>{quotaDisplay === "available" ? "Used" : "Available"}</span>
          <span>
            {formatPercent(quotaDisplay === "available" ? item.usedPct : item.availablePct)}
          </span>
        </div>
        <div className="sidebar-usage__tooltip-row">
          <span>Tokens</span>
          <span>{formatTokenCount(item.tokens)}</span>
        </div>
        {item.sublabel && (
          <div className="sidebar-usage__tooltip-row">
            <span>Detail</span>
            <span>{item.sublabel}</span>
          </div>
        )}
        {item.pace && (
          <div className="sidebar-usage__tooltip-row">
            <span>Pace</span>
            <span style={{ color: PACE_LABEL_COLORS[item.pace.status] }}>{paceLabel(item.pace.status)}</span>
          </div>
        )}
        {item.meta && (
          <div className="sidebar-usage__tooltip-row">
            <span>Reset</span>
            <span>{item.meta.replace(/^resets in /, "")}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SidebarUsage() {
  const snapshots = useUsageStore((s) => s.snapshots);
  const window = useUsageStore((s) => s.sidebarWindow);
  const getProviderBudget = useUsageSettingsStore((s) => s.getProviderBudget);
  const usageSettings = useUsageSettingsStore((s) => s.settings);
  const codexbarProviders = useCodexbarProvidersStore((s) => s.providers);
  const assistantProviders = useAssistantProvidersStore((s) => s.settings);
  const enabledProviderIds = useMemo(
    () => codexbarProviders.filter((provider) => provider.enabled).map((provider) => provider.id),
    [codexbarProviders],
  );
  const { setSidebarWindow } = useUsageStore.getState();
  const { toggleUsagePanel } = useUIStore.getState();

  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const items = useMemo(
    () =>
      buildSortedUtilizationItems(
        snapshots,
        enabledProviderIds,
        getProviderBudget,
        window,
        usageSettings.sortMode,
        usageSettings.customOrder,
        usageSettings.quotaDisplay,
        assistantProviders,
        codexbarProviders,
      ),
    [
      snapshots,
      enabledProviderIds,
      getProviderBudget,
      window,
      usageSettings.sortMode,
      usageSettings.customOrder,
      usageSettings.quotaDisplay,
      assistantProviders,
      codexbarProviders,
    ],
  );

  const handleMouseLeave = useCallback(() => setTooltip(null), []);

  if (items.length === 0) return null;

  return (
    <div className="sidebar-usage">
      <div className="sidebar-usage__header">
        <div className="section-label !p-0">Utilization</div>
        <div className="sidebar-usage__window-toggle">
          {WINDOWS.map((tw) => (
            <button
              key={tw.key}
              type="button"
              className={`sidebar-usage__window-btn ${window === tw.key ? "sidebar-usage__window-btn--active" : ""}`}
              onClick={() => setSidebarWindow(tw.key)}
            >
              {tw.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sidebar-usage__providers">
        {items.map((item) => {
          const displayPct = itemDisplayPct(item, usageSettings.quotaDisplay);
          const tone = barTone(item.pace, itemTonePct(item, usageSettings.quotaDisplay));
          const logoSrc = usageProviderLogoSrc(item.provider);

          return (
            <button
              key={item.id}
              type="button"
              className="sidebar-usage__row"
              onClick={toggleUsagePanel}
              onMouseEnter={(e) =>
                setTooltip({
                  item,
                  rect: e.currentTarget.getBoundingClientRect(),
                  quotaDisplay: usageSettings.quotaDisplay,
                })
              }
              onMouseLeave={handleMouseLeave}
            >
              {logoSrc ? (
                <img src={logoSrc} alt={item.provider} className={`sidebar-usage__icon ${usageProviderLogoClass(item.provider) ?? ""}`} />
              ) : (
                <span className="sidebar-usage__name">{item.provider}</span>
              )}

              <div className="sidebar-usage__bar-wrap">
                <div className="sidebar-usage__bar">
                  <div className="sidebar-usage__bar-track" style={{ background: TONE_TRACK[tone] }} />
                  <div
                    className="sidebar-usage__bar-fill"
                    style={{ width: `${Math.min(displayPct, 100)}%`, background: TONE_COLORS[tone] }}
                  />
                  {item.pace && (
                    <div
                      className="sidebar-usage__bar-pace"
                      style={{ left: `${Math.min(item.pace.elapsedPct, 100)}%` }}
                      title={`${Math.round(item.pace.elapsedPct)}% of window elapsed`}
                    />
                  )}
                </div>
              </div>

              <span className="sidebar-usage__value">
                {formatPercent(displayPct)}
              </span>
            </button>
          );
        })}
      </div>

      {tooltip && <UsageTooltip tip={tooltip} />}
    </div>
  );
}
