use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use super::helpers::home_join;
use super::types::{AccountUsageSnapshot, UsageWindowSnapshot};

const CODEXBAR_CLI_TIMEOUT_SECS: u64 = 90;

/// Providers that support `--all-accounts` in CodexBarCLI.
const MULTI_ACCOUNT_PROVIDERS: &[&str] = &["codex", "claude"];

pub fn is_multi_account_provider(provider: &str) -> bool {
    MULTI_ACCOUNT_PROVIDERS.contains(&provider)
}

#[derive(Debug, Clone, Deserialize)]
struct ManagedCodexAccountsFile {
    #[serde(default)]
    accounts: Vec<ManagedCodexAccountEntry>,
}

#[derive(Debug, Clone, Deserialize)]
struct ManagedCodexAccountEntry {
    #[serde(default)]
    id: String,
}

/// Expected codex workspace count from CodexBar's managed account registry.
pub fn registered_codex_account_count() -> Option<usize> {
    let path = codexbar_app_support_dir().ok()?.join("managed-codex-accounts.json");
    if !path.exists() {
        return None;
    }
    let text = fs::read_to_string(&path).ok()?;
    let file: ManagedCodexAccountsFile = serde_json::from_str(&text).ok()?;
    if file.accounts.is_empty() {
        return None;
    }
    Some(file.accounts.len())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodexBarCliStatus {
    pub available: bool,
    pub path: Option<String>,
    pub version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CodexBarProviderInfo {
    pub id: String,
    pub label: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct CodexBarConfig {
    #[serde(default = "default_version")]
    version: u32,
    #[serde(default)]
    providers: Vec<CodexBarProviderEntry>,
}

fn default_version() -> u32 {
    1
}

#[derive(Debug, Clone, Deserialize, Serialize)]
struct CodexBarProviderEntry {
    id: String,
    #[serde(default)]
    enabled: bool,
    #[serde(flatten)]
    extra: HashMap<String, Value>,
}

#[derive(Debug, Clone, Deserialize)]
struct CodexBarUsagePayload {
    provider: String,
    #[serde(default)]
    account: Option<String>,
    #[serde(default)]
    source: Option<String>,
    #[serde(default)]
    usage: Option<CodexBarUsageBlock>,
    #[serde(default)]
    credits: Option<CodexBarCredits>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CodexBarUsageBlock {
    #[serde(default)]
    account_email: Option<String>,
    #[serde(default)]
    primary: Option<CodexBarWindow>,
    #[serde(default)]
    secondary: Option<CodexBarWindow>,
    #[serde(default)]
    tertiary: Option<CodexBarWindow>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CodexBarWindow {
    #[serde(default)]
    used_percent: Option<f64>,
    #[serde(default)]
    window_minutes: Option<u64>,
    #[serde(default)]
    resets_at: Option<String>,
    #[serde(default)]
    reset_description: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CodexBarCredits {
    #[serde(default)]
    remaining: Option<f64>,
}

#[derive(Debug, Clone, Deserialize)]
struct CodexAccountSnapshotsFile {
    #[serde(default)]
    records: Vec<CodexAccountSnapshotRecord>,
}

#[derive(Debug, Clone, Deserialize)]
struct CodexAccountSnapshotRecord {
    id: String,
    snapshot: CodexBarUsageBlock,
}

pub fn config_path() -> Result<PathBuf, String> {
    if let Ok(override_path) = std::env::var("CODEXBAR_CONFIG") {
        return Ok(PathBuf::from(override_path));
    }
    home_join(".codexbar/config.json")
}

pub fn codexbar_app_support_dir() -> Result<PathBuf, String> {
    dirs::home_dir()
        .map(|home| {
            home.join("Library")
                .join("Application Support")
                .join("CodexBar")
        })
        .ok_or_else(|| "Unable to locate home directory".to_string())
}

pub fn resolve_cli_path() -> Option<PathBuf> {
    if let Ok(path) = std::env::var("CODEXBAR_CLI") {
        let candidate = PathBuf::from(path);
        if candidate.is_file() {
            return Some(candidate);
        }
    }

    for name in ["codexbar", "CodexBarCLI"] {
        if let Ok(output) = Command::new("which").arg(name).output() {
            if output.status.success() {
                let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !text.is_empty() {
                    return Some(PathBuf::from(text));
                }
            }
        }
    }

    for candidate in [
        "/Applications/CodexBar.app/Contents/Helpers/CodexBarCLI",
        "/usr/local/bin/codexbar",
        "/opt/homebrew/bin/codexbar",
    ] {
        let path = PathBuf::from(candidate);
        if path.is_file() {
            return Some(path);
        }
    }

    None
}

pub fn cli_status() -> CodexBarCliStatus {
    let Some(path) = resolve_cli_path() else {
        return CodexBarCliStatus {
            available: false,
            path: None,
            version: None,
        };
    };

    let version = Command::new(&path)
        .arg("--version")
        .output()
        .ok()
        .and_then(|output| {
            if output.status.success() {
                Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
            } else {
                None
            }
        });

    CodexBarCliStatus {
        available: true,
        path: Some(path.to_string_lossy().to_string()),
        version,
    }
}

pub fn is_available() -> bool {
    cli_status().available
}

pub fn provider_label(id: &str) -> String {
    PROVIDER_LABELS
        .iter()
        .find(|(key, _)| *key == id)
        .map(|(_, label)| (*label).to_string())
        .unwrap_or_else(|| id.to_string())
}

pub fn load_providers() -> Result<Vec<CodexBarProviderInfo>, String> {
    let path = config_path()?;
    if !path.exists() {
        return Ok(default_provider_list());
    }

    let text = fs::read_to_string(&path).map_err(|e| format!("Failed to read CodexBar config: {e}"))?;
    let config: CodexBarConfig =
        serde_json::from_str(&text).map_err(|e| format!("Failed to parse CodexBar config: {e}"))?;

    if config.providers.is_empty() {
        return Ok(default_provider_list());
    }

    Ok(config
        .providers
        .into_iter()
        .map(|entry| CodexBarProviderInfo {
            id: entry.id.clone(),
            label: provider_label(&entry.id),
            enabled: entry.enabled,
        })
        .collect())
}

pub fn enabled_provider_ids() -> Vec<String> {
    load_providers()
        .ok()
        .map(|providers| {
            providers
                .into_iter()
                .filter(|p| p.enabled)
                .map(|p| p.id)
                .collect()
        })
        .unwrap_or_else(|| {
            vec![
                "claude".to_string(),
                "codex".to_string(),
                "gemini".to_string(),
            ]
        })
}

pub fn set_provider_enabled(id: &str, enabled: bool) -> Result<(), String> {
    let path = config_path()?;
    let mut config = read_config_file(&path)?;
    let mut found = false;

    for entry in &mut config.providers {
        if entry.id == id {
            entry.enabled = enabled;
            found = true;
            break;
        }
    }

    if !found {
        config.providers.push(CodexBarProviderEntry {
            id: id.to_string(),
            enabled,
            extra: HashMap::new(),
        });
    }

    write_config_file(&path, &config)
}

pub fn reorder_providers(ordered_ids: &[String]) -> Result<(), String> {
    let path = config_path()?;
    let config = read_config_file(&path)?;
    let by_id: HashMap<String, CodexBarProviderEntry> = config
        .providers
        .into_iter()
        .map(|entry| (entry.id.clone(), entry))
        .collect();

    let mut seen = HashSet::new();
    let mut next = Vec::new();

    for id in ordered_ids {
        if seen.contains(id) {
            continue;
        }
        if let Some(entry) = by_id.get(id) {
            next.push(entry.clone());
            seen.insert(id.clone());
        }
    }

    for (id, entry) in by_id {
        if !seen.contains(&id) {
            next.push(entry);
        }
    }

    write_config_file(
        &path,
        &CodexBarConfig {
            version: config.version,
            providers: next,
        },
    )
}

pub fn fetch_provider_accounts(provider: &str) -> Result<Vec<AccountUsageSnapshot>, String> {
    if let Ok(accounts) = fetch_via_cli(provider) {
        if !accounts.is_empty() {
            return Ok(accounts);
        }
    }

    if provider == "codex" {
        if let Ok(accounts) = fetch_codex_snapshot_fallback() {
            if !accounts.is_empty() {
                return Ok(accounts);
            }
        }
    }

    Err(format!("No CodexBar usage data for provider '{provider}'"))
}

fn fetch_via_cli(provider: &str) -> Result<Vec<AccountUsageSnapshot>, String> {
    let Some(cli) = resolve_cli_path() else {
        return Err("CodexBar CLI not found".to_string());
    };

    let mut args = vec!["usage", "--format", "json", "--provider", provider];
    if MULTI_ACCOUNT_PROVIDERS.contains(&provider) {
        args.push("--all-accounts");
    }

    let output = run_command_with_timeout(&cli, &args, CODEXBAR_CLI_TIMEOUT_SECS)?;
    parse_usage_payloads(&output, provider)
}

fn run_command_with_timeout(
    program: &Path,
    args: &[&str],
    timeout_secs: u64,
) -> Result<String, String> {
    let program_str = program.to_string_lossy();
    let mut child = Command::new(program)
        .args(args)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to run {program_str}: {e}"))?;

    let start = std::time::Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                let output = child
                    .wait_with_output()
                    .map_err(|e| format!("Failed to read output from {program_str}: {e}"))?;
                if !status.success() {
                    return Err(format!(
                        "{program_str} exited with status {:?}: {}",
                        status.code(),
                        String::from_utf8_lossy(&output.stderr).trim()
                    ));
                }
                return String::from_utf8(output.stdout)
                    .map(|s| s.trim().to_string())
                    .map_err(|e| format!("Invalid UTF-8 from {program_str}: {e}"));
            }
            Ok(None) => {
                if start.elapsed().as_secs() > timeout_secs {
                    let _ = child.kill();
                    return Err(format!(
                        "{program_str} timed out after {timeout_secs}s"
                    ));
                }
                std::thread::sleep(std::time::Duration::from_millis(100));
            }
            Err(e) => return Err(format!("Error waiting for {program_str}: {e}")),
        }
    }
}

fn parse_usage_payloads(body: &str, provider: &str) -> Result<Vec<AccountUsageSnapshot>, String> {
    let value: Value =
        serde_json::from_str(body).map_err(|e| format!("Failed to parse CodexBar usage JSON: {e}"))?;

    let items: Vec<Value> = match value {
        Value::Array(items) => items,
        Value::Object(_) => vec![value],
        _ => return Err("Unexpected CodexBar usage JSON shape".to_string()),
    };

    let mut accounts = Vec::new();
    for item in items {
        let payload: CodexBarUsagePayload = serde_json::from_value(item)
            .map_err(|e| format!("Failed to parse CodexBar usage entry: {e}"))?;
        if payload.provider != provider {
            continue;
        }
        if let Some(account) = account_from_payload(&payload) {
            accounts.push(account);
        }
    }

    Ok(accounts)
}

fn account_from_payload(payload: &CodexBarUsagePayload) -> Option<AccountUsageSnapshot> {
    let usage = payload.usage.as_ref()?;
    let account_id = payload
        .account
        .clone()
        .or_else(|| usage.account_email.clone())
        .unwrap_or_else(|| "default".to_string());

    let (summary_windows, extra_windows) = windows_from_usage(&payload.provider, usage);

    if summary_windows.is_empty() && extra_windows.is_empty() && payload.credits.is_none() {
        return None;
    }

    let mut summary = summary_windows;
    if let Some(credits) = &payload.credits {
        if let Some(remaining) = credits.remaining {
            summary.push(UsageWindowSnapshot {
                provider: payload.provider.clone(),
                window_id: format!("{}-credits", payload.provider),
                window: "credits".to_string(),
                label: "Credits".to_string(),
                scope: "billing".to_string(),
                limit: None,
                used: None,
                source_type: "provider".to_string(),
                confidence: "official".to_string(),
                cost_kind: "included".to_string(),
                used_percent: None,
                remaining_percent: Some(remaining),
                reset_at: None,
                token_total: None,
                pace_status: None,
            });
        }
    }

    Some(AccountUsageSnapshot {
        account_id,
        account_email: usage.account_email.clone(),
        summary_windows: summary,
        extra_windows,
        source: payload.source.clone(),
    })
}

fn windows_from_usage(
    provider: &str,
    usage: &CodexBarUsageBlock,
) -> (Vec<UsageWindowSnapshot>, Vec<UsageWindowSnapshot>) {
    let mut summary = Vec::new();
    let mut extra = Vec::new();

    if let Some(primary) = &usage.primary {
        if let Some(window) = window_from_block(provider, "primary", primary, "session") {
            summary.push(window);
        }
    }
    if let Some(secondary) = &usage.secondary {
        if let Some(window) = window_from_block(provider, "secondary", secondary, "plan") {
            summary.push(window);
        }
    }
    if let Some(tertiary) = &usage.tertiary {
        if let Some(window) = window_from_block(provider, "tertiary", tertiary, "plan") {
            extra.push(window);
        }
    }

    (summary, extra)
}

fn window_from_block(
    provider: &str,
    slot: &str,
    block: &CodexBarWindow,
    scope: &str,
) -> Option<UsageWindowSnapshot> {
    let used_percent = block.used_percent?;
    let window = window_label(block.window_minutes, slot);
    Some(UsageWindowSnapshot {
        provider: provider.to_string(),
        window_id: format!("{provider}-{slot}"),
        window: window.clone(),
        label: window,
        scope: scope.to_string(),
        limit: Some(100.0),
        used: Some(used_percent),
        source_type: "provider".to_string(),
        confidence: "official".to_string(),
        cost_kind: "included".to_string(),
        used_percent: Some(used_percent),
        remaining_percent: Some((100.0 - used_percent).max(0.0)),
        reset_at: block.resets_at.clone(),
        token_total: None,
        pace_status: None,
    })
}

fn window_label(window_minutes: Option<u64>, slot: &str) -> String {
    match window_minutes {
        Some(300) => "5h".to_string(),
        Some(10080) => "7d".to_string(),
        Some(43200) => "30d".to_string(),
        Some(minutes) if minutes > 0 => format!("{minutes}m"),
        _ => match slot {
            "primary" => "5h".to_string(),
            "secondary" => "7d".to_string(),
            _ => slot.to_string(),
        },
    }
}

fn fetch_codex_snapshot_fallback() -> Result<Vec<AccountUsageSnapshot>, String> {
    let dir = codexbar_app_support_dir()?;
    let path = dir.join("codex-account-snapshots.json");
    if !path.exists() {
        return Err("CodexBar snapshot cache not found".to_string());
    }

    let text = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read CodexBar snapshot cache: {e}"))?;
    let file: CodexAccountSnapshotsFile = serde_json::from_str(&text)
        .map_err(|e| format!("Failed to parse CodexBar snapshot cache: {e}"))?;

    Ok(file
        .records
        .into_iter()
        .filter_map(|record| {
            let (summary_windows, extra_windows) = windows_from_usage("codex", &record.snapshot);
            if summary_windows.is_empty() && extra_windows.is_empty() {
                return None;
            }
            Some(AccountUsageSnapshot {
                account_id: record.id.clone(),
                account_email: record.snapshot.account_email.clone(),
                summary_windows,
                extra_windows,
                source: Some("snapshot-cache".to_string()),
            })
        })
        .collect())
}

fn read_config_file(path: &Path) -> Result<CodexBarConfig, String> {
    if !path.exists() {
        return Ok(CodexBarConfig {
            version: 1,
            providers: default_provider_entries(),
        });
    }

    let text = fs::read_to_string(path).map_err(|e| format!("Failed to read CodexBar config: {e}"))?;
    serde_json::from_str(&text).map_err(|e| format!("Failed to parse CodexBar config: {e}"))
}

fn write_config_file(path: &Path, config: &CodexBarConfig) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create CodexBar config dir: {e}"))?;
    }

    let text = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize CodexBar config: {e}"))?;
    fs::write(path, text).map_err(|e| format!("Failed to write CodexBar config: {e}"))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }

    Ok(())
}

fn default_provider_list() -> Vec<CodexBarProviderInfo> {
    default_provider_entries()
        .into_iter()
        .map(|entry| CodexBarProviderInfo {
            id: entry.id.clone(),
            label: provider_label(&entry.id),
            enabled: entry.enabled,
        })
        .collect()
}

fn default_provider_entries() -> Vec<CodexBarProviderEntry> {
    vec![
        "codex", "claude", "gemini", "opencode", "pi", "cursor", "kiro", "antigravity",
    ]
    .into_iter()
    .map(|id| CodexBarProviderEntry {
        id: id.to_string(),
        enabled: matches!(id, "codex" | "claude" | "gemini"),
        extra: HashMap::new(),
    })
    .collect()
}

/// Map CodexBar provider id to local ingest DB provider id when they differ.
pub fn local_ingest_provider_id(codexbar_id: &str) -> Option<&str> {
    match codexbar_id {
        "codex" | "claude" | "gemini" | "opencode" | "pi" => Some(codexbar_id),
        "kiro" => None,
        _ => None,
    }
}

const PROVIDER_LABELS: &[(&str, &str)] = &[
    ("codex", "Codex"),
    ("claude", "Claude"),
    ("gemini", "Gemini"),
    ("opencode", "OpenCode"),
    ("opencodego", "OpenCode Go"),
    ("pi", "pi"),
    ("cursor", "Cursor"),
    ("kiro", "Kiro"),
    ("antigravity", "Antigravity"),
    ("copilot", "Copilot"),
    ("crof", "Crof"),
    ("factory", "Droid"),
    ("zai", "z.ai"),
    ("minimax", "MiniMax"),
    ("kimi", "Kimi"),
    ("vertexai", "Vertex AI"),
    ("openai", "OpenAI"),
    ("openrouter", "OpenRouter"),
    ("grok", "Grok"),
    ("groq", "GroqCloud"),
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_multi_account_codex_json() {
        let body = r#"[
          {
            "account": "user@example.com — Workspace",
            "provider": "codex",
            "source": "oauth",
            "usage": {
              "accountEmail": "user@example.com",
              "primary": { "usedPercent": 6, "windowMinutes": 300, "resetsAt": "2026-05-25T22:34:31Z" },
              "secondary": { "usedPercent": 19, "windowMinutes": 10080, "resetsAt": "2026-05-31T00:58:53Z" }
            }
          }
        ]"#;

        let accounts = parse_usage_payloads(body, "codex").unwrap();
        assert_eq!(accounts.len(), 1);
        assert_eq!(accounts[0].account_id, "user@example.com — Workspace");
        assert_eq!(accounts[0].summary_windows.len(), 2);
        assert_eq!(accounts[0].summary_windows[0].window, "5h");
        assert_eq!(accounts[0].summary_windows[1].window, "7d");
    }

    #[test]
    fn parses_four_account_codex_payload() {
        let body = r#"[
          {"account":"a@example.com — Workspace","provider":"codex","usage":{"accountEmail":"a@example.com","primary":{"usedPercent":1,"windowMinutes":300},"secondary":{"usedPercent":2,"windowMinutes":10080}}},
          {"account":"b@example.com — Workspace Two","provider":"codex","usage":{"accountEmail":"b@example.com","primary":{"usedPercent":1,"windowMinutes":300},"secondary":{"usedPercent":0,"windowMinutes":10080}}},
          {"account":"c@example.com — Workspace Two","provider":"codex","usage":{"accountEmail":"c@example.com","primary":{"usedPercent":1,"windowMinutes":300},"secondary":{"usedPercent":0,"windowMinutes":10080}}},
          {"account":"d@example.com — Workspace","provider":"codex","usage":{"accountEmail":"d@example.com","primary":{"usedPercent":1,"windowMinutes":300},"secondary":{"usedPercent":0,"windowMinutes":10080}}}
        ]"#;
        let accounts = parse_usage_payloads(body, "codex").unwrap();
        assert_eq!(accounts.len(), 4);
    }
}
