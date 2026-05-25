use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

// ── Global config (~/.shep/config.yml) ──────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AssistantProvidersSettings {
    #[serde(default, rename = "hiddenBuiltinIds")]
    pub hidden_builtin_ids: Vec<String>,
    #[serde(default)]
    pub customs: Vec<CustomAssistantProvider>,
    #[serde(default)]
    pub order: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomAssistantProvider {
    pub id: String,
    pub name: String,
    pub command: String,
    #[serde(default, rename = "prependArgs")]
    pub prepend_args: Vec<String>,
    #[serde(default, rename = "yoloFlag")]
    pub yolo_flag: Option<String>,
    #[serde(default, rename = "modelFlag")]
    pub model_flag: Option<String>,
    #[serde(default, rename = "docsUrl", skip_serializing_if = "Option::is_none")]
    pub docs_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GlobalConfig {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub repos: Vec<RepoEntry>,
    #[serde(default)]
    pub groups: Vec<GroupEntry>,
    #[serde(default)]
    pub projects: ProjectSettings,
    #[serde(default)]
    pub editor: EditorSettings,
    #[serde(default)]
    pub keybindings: KeybindingSettings,
    #[serde(default)]
    pub terminal: TerminalSettings,
    #[serde(default)]
    pub usage: UsageSettings,
    #[serde(default, rename = "assistantProviders")]
    pub assistant_providers: AssistantProvidersSettings,
}

fn default_version() -> u32 {
    1
}

impl Default for GlobalConfig {
    fn default() -> Self {
        GlobalConfig {
            version: 1,
            repos: Vec::new(),
            groups: Vec::new(),
            projects: ProjectSettings::default(),
            editor: EditorSettings::default(),
            keybindings: KeybindingSettings::default(),
            terminal: TerminalSettings::default(),
            usage: UsageSettings::default(),
            assistant_providers: AssistantProvidersSettings::default(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EditorSettings {
    #[serde(default, rename = "preferredEditor")]
    pub preferred_editor: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectSettings {
    #[serde(default = "default_true", rename = "autoImportWorktrees")]
    pub auto_import_worktrees: bool,
}

impl Default for ProjectSettings {
    fn default() -> Self {
        ProjectSettings {
            auto_import_worktrees: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeybindingSettings {
    #[serde(default = "default_true", rename = "shiftEnterNewline")]
    pub shift_enter_newline: bool,
    #[serde(default = "default_true", rename = "optionDeleteWord")]
    pub option_delete_word: bool,
    #[serde(default = "default_true", rename = "cmdKClear")]
    pub cmd_k_clear: bool,
}

fn default_true() -> bool {
    true
}

impl Default for KeybindingSettings {
    fn default() -> Self {
        KeybindingSettings {
            shift_enter_newline: true,
            option_delete_word: true,
            cmd_k_clear: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminalSettings {
    #[serde(default = "default_cursor_style", rename = "cursorStyle")]
    pub cursor_style: String,
    #[serde(default = "default_true", rename = "cursorBlink")]
    pub cursor_blink: bool,
    #[serde(default = "default_scrollback")]
    pub scrollback: u32,
    #[serde(default = "default_font_family", rename = "fontFamily")]
    pub font_family: String,
    #[serde(default = "default_font_size", rename = "fontSize")]
    pub font_size: u32,
    #[serde(
        default = "default_url_allowlist",
        rename = "urlAllowlist",
        alias = "allowedUrlSchemes"
    )]
    pub url_allowlist: Vec<String>,
}

fn default_cursor_style() -> String {
    "block".to_string()
}

fn default_scrollback() -> u32 {
    10000
}

fn default_font_family() -> String {
    "MesloLGS NF".to_string()
}

fn default_font_size() -> u32 {
    14
}

fn default_url_allowlist() -> Vec<String> {
    vec!["http".to_string(), "https".to_string()]
}

impl Default for TerminalSettings {
    fn default() -> Self {
        TerminalSettings {
            cursor_style: default_cursor_style(),
            cursor_blink: true,
            scrollback: default_scrollback(),
            font_family: default_font_family(),
            font_size: default_font_size(),
            url_allowlist: default_url_allowlist(),
        }
    }
}

pub fn normalize_terminal_settings(settings: &mut TerminalSettings) {
    settings.url_allowlist = normalize_url_allowlist(&settings.url_allowlist);
}

fn normalize_url_allowlist(schemes: &[String]) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut normalized = Vec::new();

    for scheme in ["http", "https"] {
        seen.insert(scheme.to_string());
        normalized.push(scheme.to_string());
    }

    for scheme in schemes {
        let candidate = scheme.trim().trim_end_matches(':').to_ascii_lowercase();
        if !is_valid_url_scheme_token(&candidate) {
            continue;
        }
        if seen.insert(candidate.clone()) {
            normalized.push(candidate);
        }
    }

    normalized
}

fn is_valid_url_scheme_token(scheme: &str) -> bool {
    let mut chars = scheme.chars();
    match chars.next() {
        Some(ch) if ch.is_ascii_alphabetic() => {}
        _ => return false,
    }

    chars.all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '+' | '-' | '.'))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderBudgetConfig {
    #[serde(default = "default_true")]
    pub show: bool,
    #[serde(default = "default_budget_mode_subscription", rename = "budgetMode")]
    pub budget_mode: String,
    #[serde(default, rename = "monthlyBudget")]
    pub monthly_budget: Option<f64>,
}

fn default_budget_mode_subscription() -> String {
    "subscription".to_string()
}

impl ProviderBudgetConfig {
    fn default_subscription() -> Self {
        ProviderBudgetConfig {
            show: true,
            budget_mode: "subscription".to_string(),
            monthly_budget: None,
        }
    }

    fn default_custom() -> Self {
        ProviderBudgetConfig {
            show: true,
            budget_mode: "custom".to_string(),
            monthly_budget: None,
        }
    }
}

fn default_provider_subscription() -> ProviderBudgetConfig {
    ProviderBudgetConfig::default_subscription()
}

fn default_provider_custom() -> ProviderBudgetConfig {
    ProviderBudgetConfig::default_custom()
}

fn default_provider_custom_hidden() -> ProviderBudgetConfig {
    ProviderBudgetConfig {
        show: false,
        ..ProviderBudgetConfig::default_custom()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsageProviderBudgetEntry {
    pub id: String,
    #[serde(default = "default_budget_mode_subscription", rename = "budgetMode")]
    pub budget_mode: String,
    #[serde(default, rename = "monthlyBudget")]
    pub monthly_budget: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UsageSettings {
    pub providers: Vec<UsageProviderBudgetEntry>,
    #[serde(default = "default_show_disabled_providers", rename = "showDisabledProviders")]
    pub show_disabled_providers: bool,
    #[serde(default = "default_usage_sort_mode", rename = "sortMode")]
    pub sort_mode: String,
    #[serde(default, rename = "customOrder")]
    pub custom_order: Vec<String>,
    #[serde(default = "default_quota_display", rename = "quotaDisplay")]
    pub quota_display: String,
}

fn default_show_disabled_providers() -> bool {
    false
}

fn default_usage_sort_mode() -> String {
    "agents".to_string()
}

fn default_quota_display() -> String {
    "used".to_string()
}

impl<'de> Deserialize<'de> for UsageSettings {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        let value = serde_yaml::Value::deserialize(deserializer)?;
        Ok(UsageSettings::from_value(value))
    }
}

impl UsageSettings {
    pub fn from_value(value: serde_yaml::Value) -> Self {
        let mut settings = if let Some(providers) = value.get("providers").and_then(|v| {
            serde_yaml::from_value::<Vec<UsageProviderBudgetEntry>>(v.clone()).ok()
        }) {
            UsageSettings {
                providers,
                ..UsageSettings::default()
            }
        } else if let Ok(legacy) = serde_yaml::from_value::<LegacyUsageSettings>(value.clone()) {
            UsageSettings::from_legacy(legacy)
        } else {
            UsageSettings::default()
        };

        if let Some(show) = value.get("showDisabledProviders").and_then(|v| v.as_bool()) {
            settings.show_disabled_providers = show;
        }
        if let Some(sort_mode) = value.get("sortMode").and_then(|v| v.as_str()) {
            settings.sort_mode = sort_mode.to_string();
        }
        if let Some(order) = value.get("customOrder").and_then(|v| {
            serde_yaml::from_value::<Vec<String>>(v.clone()).ok()
        }) {
            settings.custom_order = order;
        }
        if let Some(display) = value.get("quotaDisplay").and_then(|v| v.as_str()) {
            settings.quota_display = display.to_string();
        }

        settings.normalize()
    }
}

impl Default for UsageSettings {
    fn default() -> Self {
        UsageSettings {
            providers: vec![
                UsageProviderBudgetEntry {
                    id: "claude".to_string(),
                    budget_mode: "subscription".to_string(),
                    monthly_budget: None,
                },
                UsageProviderBudgetEntry {
                    id: "codex".to_string(),
                    budget_mode: "subscription".to_string(),
                    monthly_budget: None,
                },
                UsageProviderBudgetEntry {
                    id: "gemini".to_string(),
                    budget_mode: "subscription".to_string(),
                    monthly_budget: None,
                },
                UsageProviderBudgetEntry {
                    id: "opencode".to_string(),
                    budget_mode: "custom".to_string(),
                    monthly_budget: Some(100.0),
                },
                UsageProviderBudgetEntry {
                    id: "pi".to_string(),
                    budget_mode: "custom".to_string(),
                    monthly_budget: None,
                },
            ],
            show_disabled_providers: false,
            sort_mode: "agents".to_string(),
            custom_order: Vec::new(),
            quota_display: "used".to_string(),
        }
    }
}

impl UsageSettings {
    pub fn normalize(self) -> Self {
        if !self.providers.is_empty() {
            return self;
        }
        self
    }

    pub fn budget_for(&self, provider_id: &str) -> UsageProviderBudgetEntry {
        self.providers
            .iter()
            .find(|entry| entry.id == provider_id)
            .cloned()
            .unwrap_or_else(|| UsageProviderBudgetEntry {
                id: provider_id.to_string(),
                budget_mode: "subscription".to_string(),
                monthly_budget: None,
            })
    }

    pub fn upsert_budget(&mut self, provider_id: &str, budget_mode: &str, monthly_budget: Option<f64>) {
        if let Some(entry) = self.providers.iter_mut().find(|entry| entry.id == provider_id) {
            entry.budget_mode = budget_mode.to_string();
            entry.monthly_budget = monthly_budget;
            return;
        }
        self.providers.push(UsageProviderBudgetEntry {
            id: provider_id.to_string(),
            budget_mode: budget_mode.to_string(),
            monthly_budget,
        });
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct LegacyUsageSettings {
    #[serde(default = "default_provider_subscription")]
    claude: ProviderBudgetConfig,
    #[serde(default = "default_provider_subscription")]
    codex: ProviderBudgetConfig,
    #[serde(default = "default_provider_subscription")]
    gemini: ProviderBudgetConfig,
    #[serde(default = "default_provider_custom")]
    opencode: ProviderBudgetConfig,
    #[serde(default = "default_provider_custom_hidden")]
    pi: ProviderBudgetConfig,
}

impl UsageSettings {
    pub fn from_legacy(legacy: LegacyUsageSettings) -> Self {
        fn entry(id: &str, config: ProviderBudgetConfig) -> UsageProviderBudgetEntry {
            UsageProviderBudgetEntry {
                id: id.to_string(),
                budget_mode: config.budget_mode,
                monthly_budget: config.monthly_budget,
            }
        }

        UsageSettings {
            providers: vec![
                entry("claude", legacy.claude),
                entry("codex", legacy.codex),
                entry("gemini", legacy.gemini),
                entry("opencode", legacy.opencode),
                entry("pi", legacy.pi),
            ],
            ..UsageSettings::default()
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RepoEntry {
    pub path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupEntry {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub order: u32,
}

// ── Repo info returned to frontend ──────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RepoInfo {
    pub path: String,
    pub name: String,
    pub group: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegisteredRepo {
    pub path: String,
    pub workspace: WorkspaceConfig,
}

// ── Per-repo workspace config (<repo>/.shep/workspace.yml) ──────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandConfig {
    pub name: String,
    pub command: String,
    #[serde(default)]
    pub autostart: bool,
    #[serde(default)]
    pub env: HashMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cwd: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssistantConfig {
    pub id: String,
    pub name: String,
    pub command: String,
    pub yolo_flag: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceConfig {
    pub name: String,
    #[serde(default)]
    pub commands: Vec<CommandConfig>,
    #[serde(default)]
    pub assistants: Vec<AssistantConfig>,
}
