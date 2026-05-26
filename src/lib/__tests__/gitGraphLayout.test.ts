import { describe, it, expect } from "vitest";
import { layoutGraph, layoutSwimlanes } from "../gitGraphLayout";
import type { GitGraphCommit, GitGraphRef } from "../types";

// Build a commit with sane defaults so test cases stay readable.
function commit(
  sha: string,
  parents: string[],
  date = 1_700_000_000,
  subject = sha,
): GitGraphCommit {
  return {
    sha,
    short_sha: sha.slice(0, 7),
    parents,
    author: "Test",
    date,
    subject,
  };
}

function branch(name: string, sha: string): GitGraphRef {
  return { name, sha, kind: "branch" };
}

describe("layoutGraph", () => {
  it("places a linear history in a single lane", () => {
    // C -> B -> A (newest first)
    const commits = [commit("C", ["B"]), commit("B", ["A"]), commit("A", [])];
    const { rows, laneCount } = layoutGraph(commits, [], "C");

    expect(laneCount).toBe(1);
    expect(rows.map((r) => r.laneIndex)).toEqual([0, 0, 0]);
    expect(rows[0].parentLanes).toEqual([0]);
    expect(rows[0].incomingLanes).toEqual([]);
    expect(rows[2].parentLanes).toEqual([]); // initial commit
    expect(rows[0].isHead).toBe(true);
    expect(rows[1].isHead).toBe(false);
  });

  it("opens a second lane on a branch+merge and rejoins on the merge base", () => {
    // M = merge(T, F)         lane 0   lane 1
    // T -> B                   M  ←──── F
    // F -> B                   T            (F lives in lane 1)
    // B -> (root)              B
    const commits = [
      commit("M", ["T", "F"]),
      commit("T", ["B"]),
      commit("F", ["B"]),
      commit("B", []),
    ];
    const { rows, laneCount } = layoutGraph(commits, [], "M");

    expect(laneCount).toBe(2);

    const m = rows[0];
    expect(m.laneIndex).toBe(0);
    // First parent stays in lane 0 (trunk straight); second parent forks to lane 1.
    expect(m.parentLanes).toEqual([0, 1]);
    expect(m.incomingLanes).toEqual([1]);

    const t = rows[1];
    expect(t.laneIndex).toBe(0);
    expect(t.parentLanes).toEqual([0]); // B claims lane 0
    expect(t.incomingLanes).toEqual([1]); // F still pending in lane 1

    const f = rows[2];
    expect(f.laneIndex).toBe(1);
    // F's only parent B is already expected in lane 0 — reuse that lane,
    // do NOT spawn another lane.
    expect(f.parentLanes).toEqual([0]);
    expect(f.incomingLanes).toEqual([0]);

    const b = rows[3];
    expect(b.laneIndex).toBe(0);
    expect(b.parentLanes).toEqual([]); // initial commit, no parents
    expect(b.incomingLanes).toEqual([]);
  });

  it("opens a fresh lane for each extra parent of an octopus merge", () => {
    const commits = [
      commit("M", ["P1", "P2", "P3"]),
      commit("P1", []),
      commit("P2", []),
      commit("P3", []),
    ];
    const { rows, laneCount } = layoutGraph(commits, [], null);

    expect(laneCount).toBe(3);
    expect(rows[0].laneIndex).toBe(0);
    expect(rows[0].parentLanes).toEqual([0, 1, 2]);
    expect(rows[0].incomingLanes).toEqual([1, 2]);
  });

  it("attaches branch refs to the commits they point at, regardless of age", () => {
    // Newest first: tip-of-feat = C, tip-of-main = A (older).
    const commits = [commit("C", ["B"]), commit("B", ["A"]), commit("A", [])];
    const refs = [branch("feat", "C"), branch("main", "A")];

    const { rows } = layoutGraph(commits, refs, "C");

    expect(rows[0].refsAtCommit.map((r) => r.name)).toEqual(["feat"]);
    expect(rows[1].refsAtCommit).toEqual([]);
    expect(rows[2].refsAtCommit.map((r) => r.name)).toEqual(["main"]);
  });

  it("marks isHead even when no branch ref points at the HEAD commit (detached HEAD)", () => {
    const commits = [commit("C", ["B"]), commit("B", ["A"]), commit("A", [])];
    // Detached HEAD on B — no branch ref for B.
    const refs = [branch("main", "C")];
    const { rows } = layoutGraph(commits, refs, "B");

    expect(rows[1].isHead).toBe(true);
    expect(rows[1].refsAtCommit).toEqual([]); // no synthetic HEAD pseudo-ref
    expect(rows[0].isHead).toBe(false);
    expect(rows[0].refsAtCommit.map((r) => r.name)).toEqual(["main"]);
  });

  it("returns no rows and lane count 0 for an empty input", () => {
    const result = layoutGraph([], [], null);
    expect(result.rows).toEqual([]);
    expect(result.laneCount).toBe(0);
  });

  it("never marks any row as HEAD when headSha is null", () => {
    const commits = [commit("A", [])];
    const { rows } = layoutGraph(commits, [], null);
    expect(rows[0].isHead).toBe(false);
  });
});


describe("layoutSwimlanes", () => {
  it("collapses to a single lane when only one branch claims commits", () => {
    // C(HEAD,feat) -> B -> A; only one branch ref → one lane.
    const commits = [commit("C", ["B"]), commit("B", ["A"]), commit("A", [])];
    const refs = [branch("feat", "C")];
    const { rows, laneCount } = layoutSwimlanes(commits, refs, "C");

    expect(laneCount).toBe(1);
    expect(rows.map((r) => r.laneIndex)).toEqual([0, 0, 0]);
    expect(rows[0].parentLanes).toEqual([0]);
    expect(rows[2].parentLanes).toEqual([]);
  });

  it("puts trunk on lane 0 and the HEAD branch on lane 1 when ahead of trunk", () => {
    // Linear history but two branch refs at different commits:
    //   C — feat tip and HEAD
    //   B
    //   A — main tip
    // feat is "ahead of main" but topologically linear. Swimlane should give
    // each branch its own lane with a curve at the fork point.
    const commits = [commit("C", ["B"]), commit("B", ["A"]), commit("A", [])];
    const refs = [branch("main", "A"), branch("feat", "C")];
    const { rows, laneCount } = layoutSwimlanes(commits, refs, "C");

    expect(laneCount).toBe(2);

    // Trunk wins lane 0, HEAD branch (feat) gets lane 1.
    expect(rows[0].laneIndex).toBe(1); // C — feat
    expect(rows[1].laneIndex).toBe(1); // B — claimed by feat (reachable from feat tip; main only reaches A)
    expect(rows[2].laneIndex).toBe(0); // A — main

    // C's parent B is in feat's lane → straight line; no fork yet.
    expect(rows[0].parentLanes).toEqual([1]);
    // B's parent A is in main's lane → fork point, curve to lane 0.
    expect(rows[1].parentLanes).toEqual([0]);
    // A's parents are off-screen → treat as continuing in own lane.
    expect(rows[2].parentLanes).toEqual([]);

    // No row needs a pass-through line: feat's range is [0,1], main's is [2,2].
    for (const r of rows) expect(r.incomingLanes).toEqual([]);

    // HEAD lights up on the C row only.
    expect(rows.map((r) => r.isHead)).toEqual([true, false, false]);
  });

  it("gives each unmerged feature branch its own lane off the trunk", () => {
    //   F1     F2
    //    \   /
    //     C   ← merge base on main
    //     |
    //     B
    //
    // newest first: F1, F2, C, B.
    const commits = [
      commit("F1", ["C"]),
      commit("F2", ["C"]),
      commit("C", ["B"]),
      commit("B", []),
    ];
    const refs = [branch("main", "C"), branch("feat-1", "F1"), branch("feat-2", "F2")];
    const { rows, laneCount } = layoutSwimlanes(commits, refs, "F1");

    // Three branches, each owns at least one commit:
    //   main: C, B
    //   feat-1: F1
    //   feat-2: F2
    expect(laneCount).toBe(3);

    // Trunk on lane 0; HEAD branch (feat-1) on lane 1; feat-2 on lane 2.
    expect(rows[0].laneIndex).toBe(1); // F1
    expect(rows[1].laneIndex).toBe(2); // F2
    expect(rows[2].laneIndex).toBe(0); // C
    expect(rows[3].laneIndex).toBe(0); // B

    // Both feature commits' parents land in the trunk lane → fork curves.
    expect(rows[0].parentLanes).toEqual([0]);
    expect(rows[1].parentLanes).toEqual([0]);
    expect(rows[2].parentLanes).toEqual([0]);

    // F1 is at row 0, so the trunk's first reachable row is 1; the lane
    // is visually active from there down. F2 (row 1) is still in feat-2's
    // lane, but main passes through it on its way to C at row 2.
    expect(rows[0].incomingLanes).toEqual([]);
    expect(rows[1].incomingLanes).toEqual([0]);
    expect(rows[2].incomingLanes).toEqual([]);
    expect(rows[3].incomingLanes).toEqual([]);
  });

  it("does not allocate a lane for a branch that only duplicates a higher-priority tip", () => {
    // feat-a and feat-b both point at C. main is the trunk.
    // Higher-priority claimer (HEAD or alphabetical) wins ownership;
    // the other ref is just a chip on the same commit, no extra lane.
    const commits = [commit("C", ["B"]), commit("B", ["A"]), commit("A", [])];
    const refs = [
      branch("main", "A"),
      branch("feat-a", "C"),
      branch("feat-b", "C"), // points at the same commit as feat-a
    ];
    const { rows, laneCount } = layoutSwimlanes(commits, refs, "C");

    // 2 lanes: main (0), feat-a or feat-b (1) — only one of them wins.
    expect(laneCount).toBe(2);
    expect(rows[0].refsAtCommit.map((r) => r.name).sort()).toEqual([
      "feat-a",
      "feat-b",
    ]);
  });

  it("marks pass-through lanes when trunk has commits both above and below a feature", () => {
    //   M0  ← main tip
    //   M1
    //   F0  ← feat tip (parent is M2)
    //   M2
    //   M3
    //
    // feat's lane is active at row 2 only; main's lane is active at rows
    // 0,1,3,4 → main passes through row 2.
    const commits = [
      commit("M0", ["M1"]),
      commit("M1", ["M2"]),
      commit("F0", ["M2"]),
      commit("M2", ["M3"]),
      commit("M3", []),
    ];
    const refs = [branch("main", "M0"), branch("feat", "F0")];
    const { rows, laneCount } = layoutSwimlanes(commits, refs, "M0");

    expect(laneCount).toBe(2);
    expect(rows[2].laneIndex).toBe(1); // F0 in feat's lane
    // main passes through row 2 (commits at rows 0,1 above and rows 3,4 below).
    expect(rows[2].incomingLanes).toEqual([0]);
    // F0's parent M2 is in main's lane → curve from feat to main.
    expect(rows[2].parentLanes).toEqual([0]);
  });

  it("uses an orphan lane for commits not reachable from any branch tip", () => {
    // Detached HEAD on commit B with no branch refs — every commit becomes
    // an orphan and they all share one lane.
    const commits = [commit("C", ["B"]), commit("B", ["A"]), commit("A", [])];
    const { rows, laneCount } = layoutSwimlanes(commits, [], "B");

    expect(laneCount).toBe(1);
    expect(rows.map((r) => r.laneIndex)).toEqual([0, 0, 0]);
    expect(rows[1].isHead).toBe(true);
  });

  it("returns no rows and lane count 0 for an empty input", () => {
    const result = layoutSwimlanes([], [], null);
    expect(result.rows).toEqual([]);
    expect(result.laneCount).toBe(0);
  });

  it("extends the trunk lane upward to the row below a fork so the curve doesn't dangle", () => {
    //   F0   ← feat tip (parent is M0, several rows below)
    //   X1   ← orphan filler that exists only to test pass-through
    //   X2   ← orphan filler
    //   M0   ← main tip
    //
    // Here X1 and X2 aren't reachable from any branch tip in this synthetic
    // example, so they end up in an orphan lane. What we care about is that
    // main's lane is visually active starting at row 1 (immediately below
    // the fork) all the way to its commit at row 3, otherwise the curve
    // from F0 would fly into empty space.
    const commits = [
      commit("F0", ["M0"]),
      commit("X1", ["X2"]),
      commit("X2", ["M0"]),
      commit("M0", []),
    ];
    const refs = [branch("main", "M0"), branch("feat", "F0")];
    const { rows } = layoutSwimlanes(commits, refs, "F0");

    // main is the trunk → lane 0; feat → lane 1; orphans → lane 2.
    expect(rows[0].laneIndex).toBe(1); // F0 in feat's lane
    expect(rows[3].laneIndex).toBe(0); // M0 in main's lane
    // F0's parent M0 lives in lane 0.
    expect(rows[0].parentLanes).toEqual([0]);
    // Rows 1 and 2 (orphans) must show main passing through, because the
    // fork curve from row 0 lands in lane 0 and lane 0 needs to remain
    // visible until its first commit at row 3.
    expect(rows[1].incomingLanes).toContain(0);
    expect(rows[2].incomingLanes).toContain(0);
  });
});
