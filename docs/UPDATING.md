# Updating this fork from upstream

This fork ([TheHubOfGit/shep](https://github.com/TheHubOfGit/shep)) tracks [stumptowndoug/shep](https://github.com/stumptowndoug/shep). Use this guide to pull in upstream bug fixes and features **without losing fork-only work** (CodexBar usage, agents settings, usage UI, custom logos).

## Remotes

This repo should be configured with:

| Remote     | URL                                      | Purpose              |
| ---------- | ---------------------------------------- | -------------------- |
| `origin`   | `https://github.com/TheHubOfGit/shep`    | Your fork (push here) |
| `upstream` | `https://github.com/stumptowndoug/shep`  | Main dev repo        |

Check:

```bash
git remote -v
```

If `upstream` is missing:

```bash
git remote add upstream https://github.com/stumptowndoug/shep.git
```

## Standard update (recommended)

Run this every week or two, or when upstream ships something you want.

```bash
cd /path/to/shep

# 1. save local work
git status
git add -A && git commit -m "WIP: local changes"   # skip if working tree is clean

# 2. fetch upstream
git fetch upstream

# 3. merge upstream main into your main
git checkout main
git merge upstream/main
```

If Git reports conflicts, open the listed files, resolve them, then:

```bash
git add -A
git commit    # completes the merge (use the default merge message)
```

Push to your fork:

```bash
git push origin main
```

Verify the app still runs:

```bash
pnpm install
pnpm tauri dev
```

Or quick checks:

```bash
cargo check --manifest-path src-tauri/Cargo.toml
npm exec tsc --noEmit
```

## Safety branch (optional)

Before merging upstream, create a backup branch:

```bash
git branch backup-before-upstream-$(date +%Y%m%d)
git fetch upstream
git merge upstream/main
```

If the merge goes badly **before you push**:

```bash
git merge --abort                    # while merge is in progress
# or, after a completed bad merge:
git reset --hard backup-before-upstream-YYYYMMDD
```

## Merge vs rebase

| Command                    | When to use                                      |
| -------------------------- | ------------------------------------------------ |
| `git merge upstream/main`  | **Default.** Safer, preserves fork history.      |
| `git rebase upstream/main` | Linear history; only if you know rebase well.    |

For this fork, prefer **merge**.

## Where conflicts usually happen

Upstream and this fork both touch similar areas. Expect conflicts in:

- `src-tauri/src/usage/` (especially `mod.rs`; fork adds `codexbar.rs`)
- `src/components/settings/SettingsPanel.tsx`
- `src/components/usage/UsagePanel.tsx`
- `src/components/sidebar/SidebarUsage.tsx`
- `src-tauri/tauri.conf.json`
- `README.md`

### How to resolve

- **Keep fork-only features:** CodexBar adapter, agent order list, usage provider settings, usage sort/display, custom logos/assets.
- **Take upstream changes** for shared fixes: PTY, git, terminal, general bug fixes — unless they break fork features.
- **README:** Keep the personal fork notice and links to `TheHubOfGit/shep`.
- **Auto-updater:** This fork disables the upstream Tauri updater. Do not re-point it to `stumptowndoug/shep` unless you intentionally want Doug's signed builds.

When unsure, keep your fork's version for files that only exist on the fork (e.g. `codexbar.rs`, `UsageProviderOrderList.tsx`, `useCodexbarProvidersStore.ts`).

## After merging: smoke test

1. Launch app: `pnpm tauri dev`
2. Open a repo and a terminal tab
3. **Settings → Agents** — toggle/reorder still works
4. **Settings → Usage Providers** — CodexBar list, sort, quota display
5. **Sidebar usage** — Codex multi-account rows appear
6. Launch an agent from the session launcher

## Update via GitHub (alternative)

1. Open https://github.com/TheHubOfGit/shep
2. Use **Sync fork** if GitHub offers it, or compare `stumptowndoug/shep` `main` → your `main`
3. Resolve conflicts in the GitHub UI or locally after pulling the merge commit

## What you keep

Merging upstream **does not delete** your commits. Your fork history stays; upstream commits are combined with yours. You only lose work if you pick the wrong side during conflict resolution.

## Upstream only (no fork customizations)

If you ever need a clean upstream tree for comparison:

```bash
git fetch upstream
git worktree add ../shep-upstream upstream/main
```

Inspect or diff from `../shep-upstream` without touching your working fork.

## Related

- Upstream repo: https://github.com/stumptowndoug/shep
- This fork: https://github.com/TheHubOfGit/shep
- Main README: [../README.md](../README.md)
