import { ChevronDown, ChevronRight } from "lucide-react";

interface Props {
  collapsed: boolean;
  onToggle: () => void;
}

/**
 * Beginner-friendly explainer that lives at the top of the visual git panel.
 * Collapsed state is owned by the parent (persisted per-repo in
 * `useGitGraphStore`) so it stays consistent as users switch repos.
 */
export default function GitGraphLegend({ collapsed, onToggle }: Props) {
  return (
    <div className="git-graph__legend">
      <button
        type="button"
        className="git-graph__legend-header"
        onClick={onToggle}
        aria-expanded={!collapsed}
        title={collapsed ? "Show legend" : "Hide legend"}
      >
        {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
        <span>How to read this</span>
      </button>
      {!collapsed && (
        <div className="git-graph__legend-body">
          <div className="git-graph__legend-row">
            <span
              className="git-graph__legend-swatch git-graph__legend-swatch--dot"
              aria-hidden="true"
            />
            <span>
              <strong>Dot</strong> — one commit (a saved snapshot of your work)
            </span>
          </div>
          <div className="git-graph__legend-row">
            <span
              className="git-graph__legend-swatch git-graph__legend-swatch--head"
              aria-hidden="true"
            />
            <span>
              <strong>Gold ring</strong> — HEAD, the commit you're currently on
            </span>
          </div>
          <div className="git-graph__legend-row">
            <span
              className="git-graph__legend-swatch git-graph__legend-swatch--line"
              aria-hidden="true"
            />
            <span>
              <strong>Vertical line</strong> — same branch continuing
            </span>
          </div>
          <div className="git-graph__legend-row">
            <span
              className="git-graph__legend-swatch git-graph__legend-swatch--curve"
              aria-hidden="true"
            >
              <svg viewBox="0 0 16 16" width="16" height="16">
                <path
                  d="M2 2 V8 Q2 14 14 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>
            </span>
            <span>
              <strong>Curve</strong> — a branch starts or merges back
            </span>
          </div>
          <div className="git-graph__legend-row">
            <span
              className="git-graph__chip git-graph__chip--branch git-graph__legend-chip"
              aria-hidden="true"
            >
              main
            </span>
            <span>
              <strong>Pill</strong> — a branch name pointing at that commit
            </span>
          </div>
          <div className="git-graph__legend-row git-graph__legend-row--note">
            <span>
              Each colored lane is one feature branch. Older commits are below.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
