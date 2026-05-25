import { useCallback, useMemo, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import type { BudgetMode, CodexBarProviderInfo, UsageSortMode } from "../../lib/types";
import { usageProviderLogoClass, usageProviderLogoSrc } from "../../lib/usageProviderLogos";
import { useUsageSettingsStore } from "../../stores/useUsageSettingsStore";

interface UsageProviderOrderListProps {
  providers: CodexBarProviderInfo[];
  showDisabledProviders: boolean;
  sortMode: UsageSortMode;
  disabled?: boolean;
  onReorder: (orderedIds: string[]) => void;
  onSetEnabled: (id: string, enabled: boolean) => void;
}

function budgetModeLabel(mode: BudgetMode, providerId: string): string {
  if (mode === "subscription" && providerId === "cursor") return "Auto";
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

export default function UsageProviderOrderList({
  providers,
  showDisabledProviders,
  sortMode,
  disabled = false,
  onReorder,
  onSetEnabled,
}: UsageProviderOrderListProps) {
  const getProviderBudget = useUsageSettingsStore((s) => s.getProviderBudget);
  const updateProviderBudget = useUsageSettingsStore((s) => s.updateProviderBudget);
  const usageSaving = useUsageSettingsStore((s) => s.isSaving);

  const visibleProviders = useMemo(
    () => (showDisabledProviders ? providers : providers.filter((provider) => provider.enabled)),
    [providers, showDisabledProviders],
  );

  const [budgetInputs, setBudgetInputs] = useState<Record<string, string>>({});
  const [dragProviderId, setDragProviderId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const dragRef = useRef({ startY: 0, didDrag: false, dropIndex: null as number | null });
  const containerRef = useRef<HTMLDivElement>(null);

  const computeDropIndex = useCallback((clientY: number) => {
    const container = containerRef.current;
    if (!container) return null;
    const rowEls = Array.from(container.querySelectorAll<HTMLElement>("[data-usage-provider-index]"));
    for (let i = 0; i < rowEls.length; i++) {
      const rect = rowEls[i].getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) return i;
    }
    return rowEls.length;
  }, []);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent, providerId: string) => {
      if (disabled) return;
      if (!(event.target as HTMLElement).closest(".agent-order-row__handle")) return;

      event.preventDefault();
      const dragState = dragRef.current;
      dragState.startY = event.clientY;
      dragState.didDrag = false;
      dragState.dropIndex = null;

      const cleanup = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        setDragProviderId(null);
        setDropIndex(null);
        dragState.didDrag = false;
      };

      const onMove = (ev: PointerEvent) => {
        if (!dragState.didDrag && Math.abs(ev.clientY - dragState.startY) > 4) {
          dragState.didDrag = true;
          setDragProviderId(providerId);
        }
        if (dragState.didDrag) {
          const idx = computeDropIndex(ev.clientY);
          dragState.dropIndex = idx;
          setDropIndex(idx);
        }
      };

      const onUp = () => {
        if (dragState.didDrag && dragState.dropIndex !== null) {
          const order = visibleProviders.map((provider) => provider.id);
          const fromIndex = order.indexOf(providerId);
          if (fromIndex !== -1) {
            let toIndex = dragState.dropIndex;
            const bounded = Math.max(0, Math.min(toIndex, order.length));
            toIndex = bounded > fromIndex ? bounded - 1 : bounded;
            if (fromIndex !== toIndex) {
              const next = [...order];
              const [moved] = next.splice(fromIndex, 1);
              next.splice(toIndex, 0, moved);
              onReorder(next);
            }
          }
        }
        cleanup();
      };

      const onCancel = () => cleanup();

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    },
    [computeDropIndex, disabled, onReorder, visibleProviders],
  );

  const hiddenDisabledCount = providers.filter((provider) => !provider.enabled).length;

  return (
    <>
      {!showDisabledProviders && hiddenDisabledCount > 0 && (
        <p className="text-xs text-[var(--text-muted)] mb-2">
          {hiddenDisabledCount} disabled provider{hiddenDisabledCount === 1 ? "" : "s"} hidden.
        </p>
      )}

      {sortMode === "custom" && (
        <p className="text-xs text-[var(--text-muted)] mb-2">
          Drag to set custom usage display order.
        </p>
      )}

      <div ref={containerRef} className="agent-order-list">
        {visibleProviders.map((provider, index) => {
          const logo = usageProviderLogoSrc(provider.id);
          const budget = getProviderBudget(provider.id);
          const budgetInput =
            budgetInputs[provider.id] ??
            (budget.monthlyBudget != null ? String(budget.monthlyBudget) : "");
          const isDragging = provider.id === dragProviderId;
          const showDropBefore =
            dropIndex !== null && dragProviderId && provider.id !== dragProviderId && dropIndex === index;
          const showDropAfter =
            dropIndex !== null &&
            dragProviderId &&
            provider.id !== dragProviderId &&
            dropIndex === index + 1 &&
            index === visibleProviders.length - 1;

          return (
            <div
              key={provider.id}
              data-usage-provider-index={index}
              className={`agent-order-row usage-provider-row flex-wrap${isDragging ? " dragging" : ""}${showDropBefore ? " drop-before" : ""}${showDropAfter ? " drop-after" : ""}`}
              onPointerDown={(event) => handlePointerDown(event, provider.id)}
            >
              <button
                type="button"
                className="agent-order-row__handle"
                aria-label={`Reorder ${provider.label}`}
                disabled={disabled}
                tabIndex={-1}
              >
                <GripVertical size={14} />
              </button>

              <span className="usage-provider-row__name" style={{ width: 140 }}>
                {logo && (
                  <img
                    src={logo}
                    alt=""
                    width={18}
                    height={18}
                    className={`shrink-0 ${usageProviderLogoClass(provider.id) ?? ""}`}
                  />
                )}
                <span>{provider.label}</span>
              </span>

              <button
                type="button"
                onClick={() => onSetEnabled(provider.id, !provider.enabled)}
                disabled={disabled}
                className={`option-card option-card--compact ${provider.enabled ? "selected" : ""}`}
              >
                {provider.enabled ? "On" : "Off"}
              </button>

              {provider.enabled && (
                <>
                  {provider.id === "cursor" && (
                    <button
                      type="button"
                      onClick={() => void updateProviderBudget(provider.id, { budgetMode: "subscription" })}
                      disabled={disabled || usageSaving}
                      className={`option-card option-card--compact ${budget.budgetMode === "subscription" ? "selected" : ""}`}
                    >
                      Auto
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void updateProviderBudget(provider.id, { budgetMode: "custom" })}
                    disabled={disabled || usageSaving}
                    className={`option-card option-card--compact ${budget.budgetMode === "custom" ? "selected" : ""}`}
                  >
                    {provider.id === "cursor" ? "Custom" : budgetModeLabel("custom", provider.id)}
                  </button>

                  {budget.budgetMode === "custom" && (
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="decimal"
                      placeholder="$ / month"
                      value={budgetInput}
                      onChange={(event) =>
                        setBudgetInputs((prev) => ({ ...prev, [provider.id]: event.target.value }))
                      }
                      onBlur={() => {
                        const trimmed = budgetInput.trim();
                        const nextBudget = trimmed === "" ? null : Number(trimmed);
                        if (nextBudget == null || Number.isFinite(nextBudget)) {
                          void updateProviderBudget(provider.id, { monthlyBudget: nextBudget });
                        }
                        setBudgetInputs((prev) => {
                          const next = { ...prev };
                          delete next[provider.id];
                          return next;
                        });
                      }}
                      className="usage-provider-row__budget-input"
                    />
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
