// Pure-function lane layout for the visual git graph.
//
// Walks commits top-down (in input order — git log --date-order) and assigns
// each commit a lane index. The first parent stays in the commit's own lane
// (so the trunk reads as a straight vertical line); additional parents take
// fresh lanes (visible "fork" of a feature branch).
//
// No React, no DOM — this module is unit-testable in pure Node.

import type { GitGraphCommit, GitGraphRef } from "./types";

export interface GraphRow {
  /** The commit this row represents. */
  commit: GitGraphCommit;
  /** Lane index this commit is drawn in. 0 = leftmost. */
  laneIndex: number;
  /** Lane indices of this commit's parents, in parent order
   *  (first parent first — that index typically equals `laneIndex`). */
  parentLanes: number[];
  /** Lane indices that have an active line passing through this row from
   *  above to below, *excluding* `laneIndex` (we draw that one separately). */
  incomingLanes: number[];
  /** Refs (branch tips, plus HEAD when it points at this commit's sha). */
  refsAtCommit: GitGraphRef[];
  /** True when `commit.sha === headSha`. */
  isHead: boolean;
}

export interface LayoutResult {
  rows: GraphRow[];
  /** Maximum number of lanes used by any row. */
  laneCount: number;
  /** Branch name occupying each lane index, or null when a lane has no
   *  named owner (e.g. the orphan lane used for unreachable commits, or
   *  any lane the topological `layoutGraph` produces). Indexed by lane. */
  laneBranchNames?: (string | null)[];
}

/** Find the first index in `lanes` whose value is `null`, or `lanes.length`
 *  if none. Pure helper. */
function firstFreeLane(lanes: (string | null)[]): number {
  for (let i = 0; i < lanes.length; i++) {
    if (lanes[i] === null) return i;
  }
  return lanes.length;
}

/** Place a sha into a lane. Reuses an existing lane if one already expects
 *  this sha (so a branch tip pointing at an older commit "lands" in its
 *  own lane), otherwise allocates a fresh lane. Returns the chosen index. */
function placeSha(lanes: (string | null)[], sha: string | null): number {
  if (sha === null) {
    const idx = firstFreeLane(lanes);
    if (idx === lanes.length) lanes.push(null);
    return idx;
  }
  const existing = lanes.indexOf(sha);
  if (existing !== -1) return existing;
  const idx = firstFreeLane(lanes);
  if (idx === lanes.length) lanes.push(null);
  lanes[idx] = sha;
  return idx;
}

/**
 * Compute lane positions for every commit.
 *
 * @param commits  Commits in display order (newest first, as returned by
 *                 `git log --date-order`).
 * @param refs     Branch refs to associate with their target commits.
 * @param headSha  Current HEAD sha, or null when there are no commits yet.
 */
export function layoutGraph(
  commits: GitGraphCommit[],
  refs: GitGraphRef[],
  headSha: string | null,
): LayoutResult {
  // Group refs by target sha for O(1) lookup.
  const refsBySha = new Map<string, GitGraphRef[]>();
  for (const r of refs) {
    const arr = refsBySha.get(r.sha);
    if (arr) arr.push(r);
    else refsBySha.set(r.sha, [r]);
  }

  // `lanes[i]` holds the sha that lane `i` is currently expecting next as we
  // walk down the commit list (or null if the lane is free).
  const lanes: (string | null)[] = [];
  const rows: GraphRow[] = [];
  let laneCount = 0;

  for (const commit of commits) {
    // 1. Find or allocate the lane this commit is in. If a downstream
    //    commit already reserved a lane for it (most cases), reuse that
    //    lane; otherwise this is a new branch tip — give it a fresh lane.
    let laneIndex = lanes.indexOf(commit.sha);
    if (laneIndex === -1) {
      laneIndex = firstFreeLane(lanes);
      if (laneIndex === lanes.length) lanes.push(null);
    }

    // 2. Free this commit's lane temporarily; we'll reassign it to its first
    //    parent (so the trunk reads straight). Other parents get fresh lanes.
    lanes[laneIndex] = null;

    const parentLanes: number[] = [];
    if (commit.parents.length > 0) {
      // First parent: prefer this commit's own lane to keep the trunk
      // visually straight, unless another lane is already expecting this
      // parent (avoids splitting a branch unnecessarily).
      const firstParent = commit.parents[0];
      const existingFirst = lanes.indexOf(firstParent);
      if (existingFirst !== -1) {
        parentLanes.push(existingFirst);
      } else {
        lanes[laneIndex] = firstParent;
        parentLanes.push(laneIndex);
      }
      // Additional parents: place each in the next free lane (or reuse if
      // another lane already expects it — handles octopus merges sanely).
      for (let i = 1; i < commit.parents.length; i++) {
        parentLanes.push(placeSha(lanes, commit.parents[i]));
      }
    }
    // (If the commit has no parents — initial commit — its lane simply
    //  stays null, freeing it for any later branch tip.)

    laneCount = Math.max(laneCount, lanes.length, laneIndex + 1);

    // 3. Compute lanes flowing through this row from above (excluding our
    //    own lane). These are the lanes currently non-null *after* we
    //    placed parents — they represent vertical lines drawn through the
    //    full height of this row.
    const incomingLanes: number[] = [];
    for (let i = 0; i < lanes.length; i++) {
      if (i === laneIndex) continue;
      if (lanes[i] !== null) incomingLanes.push(i);
    }

    rows.push({
      commit,
      laneIndex,
      parentLanes,
      incomingLanes,
      refsAtCommit: refsBySha.get(commit.sha) ?? [],
      isHead: headSha !== null && commit.sha === headSha,
    });
  }

  return { rows, laneCount };
}


// ── Branch-swimlane layout ───────────────────────────────────────────
//
// An alternate layout that pins each named branch to its own permanent lane,
// regardless of whether the visible history happens to be linear.
//
// Why? When two branches have linear ancestry (e.g. a feature branch is
// "ahead of main" with no divergence), `layoutGraph` correctly collapses them
// onto a single lane — but that hides which commits "belong" to the feature
// branch vs. the trunk. The swimlane layout instead claims commits per branch
// (priority: trunk-named → HEAD's branch → others) so the trunk and each
// unmerged feature branch read as separate vertical lanes connected by curves
// at the fork point on the trunk.

const TRUNK_BRANCH_NAMES = new Set(["main", "master", "develop", "trunk"]);

/** Order branch refs by claim priority:
 *  1. Trunk-named branches (main, master, develop, trunk)
 *  2. Branch ref pointing at HEAD (so the current branch wins ties)
 *  3. Everything else, alphabetically (stable across renders)
 */
function rankBranches(refs: GitGraphRef[], headSha: string | null): GitGraphRef[] {
  const seen = new Set<string>();
  const branches: GitGraphRef[] = [];
  for (const r of refs) {
    if (r.kind !== "branch") continue;
    if (seen.has(r.name)) continue;
    seen.add(r.name);
    branches.push(r);
  }
  return branches.slice().sort((a, b) => {
    const aTrunk = TRUNK_BRANCH_NAMES.has(a.name);
    const bTrunk = TRUNK_BRANCH_NAMES.has(b.name);
    if (aTrunk !== bTrunk) return aTrunk ? -1 : 1;

    const aHead = headSha !== null && a.sha === headSha;
    const bHead = headSha !== null && b.sha === headSha;
    if (aHead !== bHead) return aHead ? -1 : 1;

    return a.name.localeCompare(b.name);
  });
}

/**
 * Compute a branch-swimlane layout.
 *
 * Each named branch that ends up "owning" at least one visible commit
 * receives a permanent lane in priority order. Unmerged feature branches
 * therefore stay in their own column and connect back to the trunk lane via
 * a curve at the fork point — even when their history is linearly ahead of
 * the trunk in git's eyes.
 */
export function layoutSwimlanes(
  commits: GitGraphCommit[],
  refs: GitGraphRef[],
  headSha: string | null,
): LayoutResult {
  if (commits.length === 0) return { rows: [], laneCount: 0 };

  // Group refs by sha for refsAtCommit assignment.
  const refsBySha = new Map<string, GitGraphRef[]>();
  for (const r of refs) {
    const arr = refsBySha.get(r.sha);
    if (arr) arr.push(r);
    else refsBySha.set(r.sha, [r]);
  }

  // Index commits for parent lookup.
  const commitBySha = new Map<string, GitGraphCommit>();
  for (const c of commits) commitBySha.set(c.sha, c);

  // Step 1: Walk each branch tip in priority order, claiming any reachable
  // visible commit that isn't already owned. First branch in the order wins
  // ownership of any shared commit, so the trunk keeps its tip and feature
  // branches keep their unique commits.
  const orderedBranches = rankBranches(refs, headSha);
  const ownedBy = new Map<string, string>(); // commit sha → owning branch name
  for (const branch of orderedBranches) {
    if (!commitBySha.has(branch.sha)) continue; // branch tip not in window
    const stack: string[] = [branch.sha];
    while (stack.length > 0) {
      const sha = stack.pop()!;
      if (ownedBy.has(sha)) continue;
      const c = commitBySha.get(sha);
      if (!c) continue;
      ownedBy.set(sha, branch.name);
      for (const p of c.parents) {
        if (!ownedBy.has(p) && commitBySha.has(p)) stack.push(p);
      }
    }
  }

  // Step 2: Assign permanent lane indices, but only to branches that ended
  // up owning at least one commit. A branch that points at the same commit
  // as a higher-priority branch contributes nothing to the layout (it just
  // shows up as an extra ref chip on that commit).
  const branchLane = new Map<string, number>();
  const claimingBranches = new Set(ownedBy.values());
  let nextLane = 0;
  for (const branch of orderedBranches) {
    if (claimingBranches.has(branch.name)) {
      branchLane.set(branch.name, nextLane++);
    }
  }

  // Orphan lane for commits not reachable from any branch tip (e.g. when
  // the visible window includes a stash root or the active commit is on a
  // detached HEAD with no nearby branch). All orphans share one lane on the
  // far right rather than each spawning their own.
  let orphanLane: number | null = null;
  for (const c of commits) {
    if (!ownedBy.has(c.sha)) {
      if (orphanLane === null) orphanLane = nextLane++;
      break;
    }
  }
  const laneCount = nextLane;

  const laneFor = (sha: string): number => {
    const branchName = ownedBy.get(sha);
    if (branchName !== undefined) {
      const lane = branchLane.get(branchName);
      if (lane !== undefined) return lane;
    }
    return orphanLane ?? 0;
  };

  // Step 3: Compute each lane's natural [min, max] row range from the rows
  // of the commits it owns. Between min and max (inclusive), the lane is
  // visually "active" and any non-commit row in that range is a pass-through.
  const laneRanges = new Map<number, { min: number; max: number }>();
  for (let i = 0; i < commits.length; i++) {
    const lane = laneFor(commits[i].sha);
    const range = laneRanges.get(lane);
    if (!range) laneRanges.set(lane, { min: i, max: i });
    else range.max = i;
  }

  // Step 3b: Extend each lane's min upward to cover any row whose commit
  // has a parent in that lane. Without this, a curve drawn from a feature
  // commit into the trunk lane would "land" in empty space if the trunk's
  // first commit is several rows further down — the trunk needs to be
  // active from the row immediately below the fork point onward so the
  // curve connects to a continuous vertical line.
  for (let i = 0; i < commits.length; i++) {
    const ownLane = laneFor(commits[i].sha);
    for (const p of commits[i].parents) {
      if (!commitBySha.has(p)) continue;
      const parentLane = laneFor(p);
      if (parentLane === ownLane) continue;
      const r = laneRanges.get(parentLane);
      if (!r) continue;
      if (i + 1 < r.min) laneRanges.set(parentLane, { min: i + 1, max: r.max });
    }
  }

  // Step 4: Build rows. parentLanes resolves each parent to the lane its
  // commit lives in (or own lane when the parent is off-screen, so the
  // existing renderer simply continues the line down). incomingLanes lists
  // every other lane whose [min, max] range covers this row from above,
  // which matches the renderer's "passing through" expectation.
  const rows: GraphRow[] = [];
  for (let i = 0; i < commits.length; i++) {
    const commit = commits[i];
    const laneIndex = laneFor(commit.sha);

    const parentLanes: number[] = [];
    for (const p of commit.parents) {
      parentLanes.push(commitBySha.has(p) ? laneFor(p) : laneIndex);
    }

    const incomingLanes: number[] = [];
    for (let lane = 0; lane < laneCount; lane++) {
      if (lane === laneIndex) continue;
      const range = laneRanges.get(lane);
      if (!range) continue;
      // Non-strict on min so a lane that was just extended upward (because
      // it's a parent target at row i-1) still passes through row i.
      if (range.min <= i && range.max > i) incomingLanes.push(lane);
    }

    rows.push({
      commit,
      laneIndex,
      parentLanes,
      incomingLanes,
      refsAtCommit: refsBySha.get(commit.sha) ?? [],
      isHead: headSha !== null && commit.sha === headSha,
    });
  }

  // Reverse the branchLane map so the renderer can label each lane with
  // the branch name that owns it (or null for the orphan lane).
  const laneBranchNames: (string | null)[] = new Array(laneCount).fill(null);
  for (const [name, lane] of branchLane) {
    laneBranchNames[lane] = name;
  }

  return { rows, laneCount, laneBranchNames };
}
