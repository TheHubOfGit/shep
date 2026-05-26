import { useEffect, useMemo, useRef, type ReactElement } from "react";
import { listen } from "@tauri-apps/api/event";
import GitGraphLegend from "./GitGraphLegend";
import { layoutSwimlanes, type GraphRow } from "../../lib/gitGraphLayout";
import type { GitGraphRef } from "../../lib/types";
import { useTerminalStore } from "../../stores/useTerminalStore";
import { useGitStore } from "../../stores/useGitStore";
import { useGitGraphStore, type RepoGraphState } from "../../stores/useGitGraphStore";

const ROW_HEIGHT = 38;
const LANE_PITCH = 20;
const GUTTER_PAD_X = 12;
const DOT_RADIUS = 6;
const HEAD_RING_WIDTH = 2.5;

const LANE_PALETTE = [
  "var(--graph-lane-1)",
  "var(--graph-lane-2)",
  "var(--graph-lane-3)",
  "var(--graph-lane-4)",
  "var(--graph-lane-5)",
  "var(--graph-lane-6)",
];

const DEFAULT_REPO_STATE: RepoGraphState = {
  graph: null,
  loading: false,
  error: null,
  legendCollapsed: false,
};

/** X coordinate for the centerline of a given lane in the gutter SVG. */
function laneX(laneIndex: number): number {
  return GUTTER_PAD_X + laneIndex * LANE_PITCH + LANE_PITCH / 2;
}

/** Whether a lane was occupied in the row immediately above. Used to decide
 *  whether to draw the "incoming from above" portion of a line. */
function wasFromAbove(prev: GraphRow | undefined, lane: number): boolean {
  if (!prev) return false;
  if (prev.laneIndex === lane && prev.parentLanes[0] === lane) return true;
  if (prev.parentLanes.includes(lane)) return true;
  if (prev.incomingLanes.includes(lane)) return true;
  return false;
}

/** Map each laneIndex to a deterministic palette color. With swimlane layout
 *  every lane corresponds to a single, named branch, so we can simply walk
 *  the palette in lane order. This guarantees that lane N always renders in
 *  palette slot N % palette.length — no two adjacent lanes ever collide on a
 *  color (within the palette size). */
function buildLaneColors(_rows: GraphRow[], laneCount: number): string[] {
  const colors = new Array<string>(laneCount);
  for (let i = 0; i < laneCount; i++) {
    colors[i] = LANE_PALETTE[i % LANE_PALETTE.length];
  }
  return colors;
}

function relativeTime(unixSeconds: number, now: number): string {
  const diff = Math.max(0, now - unixSeconds);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86_400 * 7) return `${Math.floor(diff / 86_400)}d ago`;
  if (diff < 86_400 * 30) return `${Math.floor(diff / (86_400 * 7))}w ago`;
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

/** YYYY-MM-DD in local time — used as a day-bucket key. */
function dayKey(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Friendly label for a day bucket: "Today", "Yesterday", or "Mon, Jan 5". */
function dayLabel(unixSeconds: number, nowMs: number): string {
  const target = new Date(unixSeconds * 1000);
  const today = new Date(nowMs);
  target.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86_400_000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// ── Component ────────────────────────────────────────────────────────

export default function GitGraphPanel() {
  const activeProjectPath = useTerminalStore((s) => s.activeProjectPath);
  const gitStatus = useGitStore((s) =>
    activeProjectPath ? s.projectGitStatus[activeProjectPath] ?? null : null,
  );
  const repoState = useGitGraphStore((s) =>
    activeProjectPath ? s.perRepo[activeProjectPath] ?? DEFAULT_REPO_STATE : DEFAULT_REPO_STATE,
  );

  const canLoad = !!activeProjectPath && !!gitStatus?.is_git_repo;

  // One-time fetch on repo switch (legitimate useEffect).
  useEffect(() => {
    if (!canLoad || !activeProjectPath) return;
    void useGitGraphStore.getState().refreshGraph(activeProjectPath);
  }, [canLoad, activeProjectPath]);

  // Live-refresh on git-fs-changed for the active repo, with a 300ms debounce
  // so a flurry of file events doesn't spam the backend.
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!canLoad || !activeProjectPath) return;
    const repo = activeProjectPath;
    const unlistenP = listen<{ paths: string[] }>("git-fs-changed", (event) => {
      if (!event.payload.paths.includes(repo)) return;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void useGitGraphStore.getState().refreshGraph(repo);
      }, 300);
    });
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      unlistenP.then((f) => f());
    };
  }, [canLoad, activeProjectPath]);

  // Memoize the layout — pure derivation from the cached graph.
  const graph = repoState.graph;
  const layout = useMemo(() => {
    if (!graph) return { rows: [], laneCount: 0 };
    return layoutSwimlanes(graph.commits, graph.refs, graph.head_sha);
  }, [graph]);

  const laneColors = useMemo(
    () => buildLaneColors(layout.rows, layout.laneCount),
    [layout.rows, layout.laneCount],
  );

  // "Now" is captured per-render so relative-time text updates as data refreshes.
  const nowMs = Date.now();
  const now = Math.floor(nowMs / 1000);
  const gutterWidth =
    Math.max(LANE_PITCH, layout.laneCount * LANE_PITCH) + GUTTER_PAD_X * 2;

  // ── Empty / error states ────────────────────────────────────────

  if (!activeProjectPath) {
    return (
      <div className="git-graph">
        <div className="git-graph__header"><span>Graph</span></div>
        <div className="git-graph__empty">Select a project to view its history.</div>
      </div>
    );
  }

  if (!gitStatus?.is_git_repo) {
    return (
      <div className="git-graph">
        <div className="git-graph__header"><span>Graph</span></div>
        <div className="git-graph__empty">Not a git repository.</div>
      </div>
    );
  }

  if (repoState.loading && !graph) {
    return (
      <div className="git-graph">
        <div className="git-graph__header"><span>Graph</span></div>
        <div className="git-graph__loading">Loading history…</div>
      </div>
    );
  }

  if (repoState.error && !graph) {
    return (
      <div className="git-graph">
        <div className="git-graph__header"><span>Graph</span></div>
        <div className="git-graph__error">{repoState.error}</div>
      </div>
    );
  }

  if (!graph || graph.commits.length === 0) {
    return (
      <div className="git-graph">
        <div className="git-graph__header"><span>Graph</span></div>
        <div className="git-graph__empty">
          No commits yet — make your first commit to see the graph.
        </div>
      </div>
    );
  }

  return (
    <div className="git-graph">
      <div className="git-graph__header">
        <span>Graph</span>
        {graph.head_branch && (
          <span className="git-graph__head-branch" title="Current branch">
            {graph.head_branch}
          </span>
        )}
      </div>
      <GitGraphLegend
        collapsed={repoState.legendCollapsed}
        onToggle={() =>
          useGitGraphStore
            .getState()
            .setLegendCollapsed(activeProjectPath, !repoState.legendCollapsed)
        }
      />
      <div
        className="git-graph__rows"
        style={{ ["--git-graph-gutter-width" as never]: `${gutterWidth}px` }}
      >
        {layout.rows.map((row, i) => {
          const prev = i > 0 ? layout.rows[i - 1] : undefined;
          const ownColor = laneColors[row.laneIndex];
          const midY = ROW_HEIGHT / 2;
          const showDaySeparator =
            !prev || dayKey(row.commit.date) !== dayKey(prev.commit.date);

          return (
            <div key={row.commit.sha} className="git-graph__row-wrap">
              {showDaySeparator && (
                <div className="git-graph__day-separator">
                  {dayLabel(row.commit.date, nowMs)}
                </div>
              )}
              <div
                className={`git-graph__row${row.isHead ? " git-graph__row--head" : ""}`}
              >
              <svg
                className="git-graph__gutter"
                width={gutterWidth}
                height={ROW_HEIGHT}
                aria-hidden="true"
              >
                {/* Pass-through and merge-target lines for every non-own lane */}
                {Array.from({ length: layout.laneCount }, (_, lane) => {
                  if (lane === row.laneIndex) return null;
                  const isParentLane = row.parentLanes.includes(lane);
                  const isPassThrough = row.incomingLanes.includes(lane);
                  if (!isParentLane && !isPassThrough) return null;
                  const color = laneColors[lane];
                  const fragments: ReactElement[] = [];
                  // Top portion: drawn whenever a line continues from above
                  // OR the lane is logically passing through this row.
                  // y2 reaches the bottom only for true pass-throughs (so
                  // adjacent rows form one continuous vertical stroke); for
                  // pure parent lanes we stop at midY and the curve takes
                  // over from there.
                  if (wasFromAbove(prev, lane) || isPassThrough) {
                    fragments.push(
                      <line
                        key={`v-top-${lane}`}
                        x1={laneX(lane)}
                        x2={laneX(lane)}
                        y1={0}
                        y2={isPassThrough ? ROW_HEIGHT : midY}
                        stroke={color}
                        strokeWidth={1.5}
                      />,
                    );
                  }
                  if (isParentLane) {
                    fragments.push(
                      <path
                        key={`c-${lane}`}
                        d={`M ${laneX(row.laneIndex)} ${midY} Q ${laneX(row.laneIndex)} ${ROW_HEIGHT} ${laneX(lane)} ${ROW_HEIGHT}`}
                        fill="none"
                        stroke={color}
                        strokeWidth={1.5}
                      />,
                    );
                  }
                  return <g key={`lane-${lane}`}>{fragments}</g>;
                })}

                {wasFromAbove(prev, row.laneIndex) && (
                  <line
                    x1={laneX(row.laneIndex)}
                    x2={laneX(row.laneIndex)}
                    y1={0}
                    y2={midY}
                    stroke={ownColor}
                    strokeWidth={1.5}
                  />
                )}

                {row.parentLanes[0] === row.laneIndex && (
                  <line
                    x1={laneX(row.laneIndex)}
                    x2={laneX(row.laneIndex)}
                    y1={midY}
                    y2={ROW_HEIGHT}
                    stroke={ownColor}
                    strokeWidth={1.5}
                  />
                )}

                <circle
                  cx={laneX(row.laneIndex)}
                  cy={midY}
                  r={DOT_RADIUS}
                  fill={ownColor}
                  stroke={row.isHead ? "var(--status-attention)" : "transparent"}
                  strokeWidth={row.isHead ? HEAD_RING_WIDTH : 0}
                />
              </svg>

              <div
                className="git-graph__meta"
                title={
                  row.isHead
                    ? `You're here — this is the commit your working tree is based on.\n\n${row.commit.subject}\n${row.commit.author} • ${new Date(row.commit.date * 1000).toLocaleString()}\n${row.commit.sha}`
                    : `${row.commit.subject}\n${row.commit.author} • ${new Date(row.commit.date * 1000).toLocaleString()}\n${row.commit.sha}`
                }
              >
                {row.refsAtCommit.length > 0 && (
                  <div className="git-graph__refs">
                    {row.refsAtCommit.map((r) => (
                      <RefChip
                        key={r.name}
                        gitRef={r}
                        isCurrent={r.name === graph.head_branch}
                      />
                    ))}
                  </div>
                )}
                {/* Floating label on the fork commit (the row whose curve
                    leaves the lane to land in the trunk). Uses the lane
                    color so the eye associates label → curve at a glance,
                    even when the branch tip is scrolled off-screen. */}
                {(() => {
                  const forks = row.parentLanes.some(
                    (p) => p !== row.laneIndex,
                  );
                  if (!forks) return null;
                  const branchName =
                    layout.laneBranchNames?.[row.laneIndex] ?? null;
                  if (!branchName) return null;
                  return (
                    <div
                      className="git-graph__lane-start"
                      style={{ color: laneColors[row.laneIndex] }}
                      title={`${branchName} starts here — this is the oldest commit unique to that branch.`}
                    >
                      <span aria-hidden="true">↳</span> {branchName}
                    </div>
                  );
                })()}
                <div className="git-graph__subject">{row.commit.subject}</div>
                <div className="git-graph__sub">
                  <span className="git-graph__sha">{row.commit.short_sha}</span>
                  <span className="git-graph__time">
                    {relativeTime(row.commit.date, now)}
                  </span>
                </div>
              </div>
            </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RefChip({ gitRef, isCurrent }: { gitRef: GitGraphRef; isCurrent: boolean }) {
  return (
    <span
      className={`git-graph__chip git-graph__chip--branch${isCurrent ? " git-graph__chip--current" : ""}`}
      title={isCurrent ? "Current branch" : "Local branch"}
    >
      {gitRef.name}
    </span>
  );
}
