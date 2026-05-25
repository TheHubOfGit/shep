import { useCallback, useMemo, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { assistantLogoSrc, getAssistantLogoClass } from "../../lib/assistantLogos";
import { computeAssistantOrder, isBuiltinAssistantPresetId } from "../../lib/assistantProvidersResolve";
import type { AssistantProvidersSettings } from "../../lib/types";
import { ASSISTANT_INSTALL_URLS, CODING_ASSISTANTS } from "../sidebar/constants";

interface AgentOrderListProps {
  settings: AssistantProvidersSettings;
  disabled?: boolean;
  onReorder: (agentId: string, toIndex: number) => void;
  onSetBuiltinShown: (id: string, shown: boolean) => void;
  onRemoveCustom: (id: string) => void;
}

export default function AgentOrderList({
  settings,
  disabled = false,
  onReorder,
  onSetBuiltinShown,
  onRemoveCustom,
}: AgentOrderListProps) {
  const hiddenSet = useMemo(() => new Set(settings.hiddenBuiltinIds), [settings.hiddenBuiltinIds]);
  const builtinById = useMemo(() => new Map(CODING_ASSISTANTS.map((a) => [a.id, a])), []);
  const customById = useMemo(() => new Map(settings.customs.map((c) => [c.id, c])), [settings.customs]);
  const orderedIds = useMemo(() => computeAssistantOrder(settings), [settings]);

  const [dragAgentId, setDragAgentId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const dragRef = useRef({ startY: 0, didDrag: false, dropIndex: null as number | null });
  const containerRef = useRef<HTMLDivElement>(null);

  const computeDropIndex = useCallback((clientY: number) => {
    const container = containerRef.current;
    if (!container) return null;
    const rowEls = Array.from(container.querySelectorAll<HTMLElement>("[data-agent-index]"));
    for (let i = 0; i < rowEls.length; i++) {
      const rect = rowEls[i].getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) return i;
    }
    return rowEls.length;
  }, []);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent, agentId: string) => {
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
        setDragAgentId(null);
        setDropIndex(null);
        dragState.didDrag = false;
      };

      const onMove = (ev: PointerEvent) => {
        if (!dragState.didDrag && Math.abs(ev.clientY - dragState.startY) > 4) {
          dragState.didDrag = true;
          setDragAgentId(agentId);
        }
        if (dragState.didDrag) {
          const idx = computeDropIndex(ev.clientY);
          dragState.dropIndex = idx;
          setDropIndex(idx);
        }
      };

      const onUp = () => {
        if (dragState.didDrag && dragState.dropIndex !== null) {
          onReorder(agentId, dragState.dropIndex);
        }
        cleanup();
      };

      const onCancel = () => cleanup();

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
    },
    [computeDropIndex, disabled, onReorder],
  );

  return (
    <div ref={containerRef} className="agent-order-list">
      {orderedIds.map((agentId, index) => {
        const isBuiltin = isBuiltinAssistantPresetId(agentId);
        const builtin = builtinById.get(agentId);
        const custom = customById.get(agentId);
        const name = builtin?.name ?? custom?.name ?? agentId;
        const command = custom?.command;
        const shown = isBuiltin ? !hiddenSet.has(agentId) : true;
        const logo = assistantLogoSrc[agentId];
        const docsUrl = builtin?.docsUrl ?? ASSISTANT_INSTALL_URLS[agentId] ?? custom?.docsUrl ?? null;
        const isDragging = agentId === dragAgentId;
        const showDropBefore =
          dropIndex !== null && dragAgentId && agentId !== dragAgentId && dropIndex === index;
        const showDropAfter =
          dropIndex !== null &&
          dragAgentId &&
          agentId !== dragAgentId &&
          dropIndex === index + 1 &&
          index === orderedIds.length - 1;

        return (
          <div
            key={agentId}
            data-agent-index={index}
            className={`agent-order-row usage-provider-row${isDragging ? " dragging" : ""}${showDropBefore ? " drop-before" : ""}${showDropAfter ? " drop-after" : ""}`}
            onPointerDown={(event) => handlePointerDown(event, agentId)}
          >
            <button
              type="button"
              className="agent-order-row__handle"
              aria-label={`Reorder ${name}`}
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
                  className={`shrink-0 ${getAssistantLogoClass(agentId) ?? ""}`}
                />
              )}
              <span>{name}</span>
            </span>

            {!isBuiltin && command && (
              <span className="text-xs text-[var(--text-muted)] truncate">{command}</span>
            )}

            {isBuiltin ? (
              <button
                type="button"
                onClick={() => onSetBuiltinShown(agentId, !shown)}
                disabled={disabled}
                className={`option-card option-card--compact ${shown ? "selected" : ""}`}
              >
                {shown ? "Shown" : "Hidden"}
              </button>
            ) : (
              <span className="text-xs text-[var(--text-muted)]">Custom</span>
            )}

            {docsUrl && (
              <button
                type="button"
                className="text-xs underline text-[var(--text-muted)] hover:text-[var(--text-secondary)] bg-transparent border-0 cursor-pointer p-0"
                onClick={() => import("../../lib/tauri").then((mod) => mod.openUrl(docsUrl))}
              >
                Docs
              </button>
            )}

            {!isBuiltin && (
              <button
                type="button"
                onClick={() => onRemoveCustom(agentId)}
                disabled={disabled}
                className="option-card option-card--compact"
              >
                Remove
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
