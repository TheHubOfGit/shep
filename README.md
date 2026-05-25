# Shep

**A native terminal workspace for developers running projects, agents, and background tasks side by side.**

## Personal fork

This repository is **[TheHubOfGit/shep](https://github.com/TheHubOfGit/shep)**, a personal fork of [stumptowndoug/shep](https://github.com/stumptowndoug/shep).

**Fork additions:**

- CodexBar integration for usage providers, multi-account Codex quotas, and synced provider settings
- Configurable built-in agents (show/hide, reorder) plus custom CLI agents
- Usage display controls: sort by agents order / most available / custom, quota used vs available
- Antigravity, Kiro, and Crof provider branding

Build from source below. For the upstream project and official releases, see [stumptowndoug/shep](https://github.com/stumptowndoug/shep).

**Updating this fork:** see [docs/UPDATING.md](docs/UPDATING.md) for how to pull upstream changes without losing fork features.

---

Shep gives each repo a dedicated workspace for terminals, AI coding agents, commands, and git-aware workflows. Instead of managing a pile of Terminal tabs, iTerm windows, and half-remembered shell commands, you open one app and work from a single place.

<p align="center">
  <img src="assets/shep.png" alt="Shep" width="200" />
</p>

## Why Shep

- Keep project terminals grouped by repo instead of spread across shell windows.
- Launch AI coding agents from the app with standard and auto-accept modes.
- Start common tasks quickly with saved commands and autostart behavior.
- See which sessions are running, stopped, or need attention without hunting for them.
- Automatically import existing git worktrees when you add a repo, and work in them from the same UI.

## What It Does

- **Project workspaces** for repos, tasks, agents, and terminal tabs
- **Assistant launcher** for Codex CLI, Claude Code, Gemini CLI, Cursor Agent, Antigravity (`agy`), Kiro CLI, and more
- **Git-aware project views** including discovered worktrees
- **Autostart tasks** for dev servers, watchers, and recurring commands
- **Status indicators** so crashed or noisy sessions are easy to spot
- **Usage tracking** for AI coding assistant costs across providers
- **In-app notices** for common failures instead of silent errors or browser alerts
- **Native macOS packaging** via Tauri

## Download

Official upstream builds: [stumptowndoug/shep releases](https://github.com/stumptowndoug/shep/releases).

This fork does not publish prebuilt releases yet. Build locally (see [Build From Source](#build-from-source)) or watch [TheHubOfGit/shep releases](https://github.com/TheHubOfGit/shep/releases) if they are added later.

## Requirements

For using Shep:

- macOS
- A local git repo to work from
- Any CLI agents you want to launch already installed on your machine

For building from source:

- Node.js 20+
- `pnpm`
- Rust via `rustup`
- Xcode Command Line Tools

## Getting Started

### 1. Add a repo

Open Shep and add a local repository from the sidebar.

### 2. Configure tasks

Shep stores project configuration under `<repo>/.shep/workspace.yml`.

Example:

```yaml
name: my-app
commands:
  - name: dev server
    command: npm run dev
    autostart: true
    env: {}
    cwd: null
  - name: tests
    command: npm test -- --watch
    autostart: false
    env: {}
    cwd: null
assistants: []
```

### 3. Open workspaces and sessions

Use the sidebar and tab bar to:

- open project terminals
- launch assistants
- create blank shells
- jump into git or commands views
- switch projects without manually rebuilding your terminal layout

## Assistant Modes

Shep supports two session modes for supported coding agents:

| Mode | Purpose |
| --- | --- |
| `Standard` | Runs the agent in the current repo directory |
| `YOLO` | Runs the agent in the current repo directory with auto-accept when supported |

Worktrees are managed outside Shep. If you create one with git, adding the main repo or a worktree in Shep will automatically import the related entries Git already knows about, and you can use the same terminals, assistants, commands, and git UI there.

Supported today:

- Codex CLI
- Claude Code
- Gemini CLI
- Antigravity (`agy` CLI)
- Cursor Agent (`agent` CLI)
- Open Code (`opencode`)
- pi
- Kiro (`kiro-cli chat`)

To add another shipped preset, extend `CODING_ASSISTANTS` and `assistantLogoSrc` in the frontend (`src/components/sidebar/constants.ts`, `src/lib/assistantLogos.ts`). Use optional `prependArgs` when the binary needs a subcommand before flags (for example `kiro-cli` → `["chat"]`). If the CLI exposes a stable “list models” command, hook it up in `get_models_for_provider` in `src-tauri/src/commands.rs` (see the Cursor, Kiro, and Open Code branches).

## Build From Source

### Install dependencies

```bash
pnpm install
```

### Run in development

```bash
pnpm tauri dev
```

This starts the Vite frontend and the Tauri shell together.

### Create a production build

```bash
pnpm tauri build
```

### Create a debug-packaged build

```bash
pnpm tauri build --debug
```

Useful validation commands:

```bash
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml
```

Build artifacts land here:

- App bundle: `src-tauri/target/release/bundle/macos/shep.app`
- DMG: `src-tauri/target/release/bundle/dmg/`

Debug artifacts land here:

- App bundle: `src-tauri/target/debug/bundle/macos/shep.app`
- DMG: `src-tauri/target/debug/bundle/dmg/`

## Project Structure

```text
src/                    React frontend
src/components/         App UI
src/hooks/              UI and PTY lifecycle hooks
src/lib/                Shared helpers and Tauri bindings
src/stores/             Zustand stores

src-tauri/              Rust backend and Tauri config
src-tauri/src/commands.rs
src-tauri/src/pty/      PTY process management
src-tauri/src/workspace/
```

## Tech Stack

- React 19
- TypeScript
- Zustand
- Vite
- xterm.js
- Rust
- Tauri 2

## Reporting Issues

For this fork, open issues at [TheHubOfGit/shep/issues](https://github.com/TheHubOfGit/shep/issues).

For upstream Shep, use [stumptowndoug/shep/issues](https://github.com/stumptowndoug/shep/issues).

Include:

- Shep version
- macOS version
- whether the issue happened in dev mode or the packaged app
- the repo/workflow you were using
- anything visible in the terminal or notice UI

## Releases

Release steps are documented in [docs/RELEASING.md](docs/RELEASING.md). This fork does not use the upstream auto-updater endpoint.

## Syncing with upstream

See **[docs/UPDATING.md](docs/UPDATING.md)** for the full guide (merge workflow, conflict tips, smoke tests).

## License

MIT — see upstream [stumptowndoug/shep](https://github.com/stumptowndoug/shep).
