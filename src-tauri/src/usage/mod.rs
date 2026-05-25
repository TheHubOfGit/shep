pub mod codexbar;
pub mod db;
mod helpers;
pub mod ingest;
mod providers;
mod queries;
pub mod types;

pub use codexbar::{CodexBarCliStatus, CodexBarProviderInfo};
pub use db::UsageDb;
pub use types::{
    AccountUsageSnapshot, LocalUsageDetails, ProviderUsageSnapshot, UsageOverview,
    UsageProjectAliasReviewItem,
};

use std::collections::HashMap;
use std::sync::LazyLock;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use types::UsageWindowSnapshot;
use helpers::now_epoch_seconds;

const COOLDOWN_SUCCESS_SECS: u64 = 300;
const COOLDOWN_ERROR_BASE_SECS: u64 = 30;
const COOLDOWN_ERROR_MAX_SECS: u64 = 300;

struct ProviderState {
    accounts: Option<Vec<AccountUsageSnapshot>>,
    fetched_at: u64,
    consecutive_errors: u32,
    last_error: String,
    last_error_logged: bool,
}

impl ProviderState {
    const fn new() -> Self {
        Self {
            accounts: None,
            fetched_at: 0,
            consecutive_errors: 0,
            last_error: String::new(),
            last_error_logged: false,
        }
    }

    fn cooldown_secs(&self) -> u64 {
        if self.consecutive_errors == 0 {
            return COOLDOWN_SUCCESS_SECS;
        }
        let backoff = COOLDOWN_ERROR_BASE_SECS * (1u64 << (self.consecutive_errors - 1).min(4));
        backoff.min(COOLDOWN_ERROR_MAX_SECS)
    }

    fn is_stale(&self, now: u64) -> bool {
        now - self.fetched_at >= self.cooldown_secs()
    }

    fn record_success(&mut self, now: u64) {
        self.fetched_at = now;
        self.consecutive_errors = 0;
        self.last_error.clear();
        self.last_error_logged = false;
    }

    fn record_error(&mut self, now: u64, error: &str) {
        self.fetched_at = now;
        if self.last_error != error {
            self.last_error = error.to_string();
            self.last_error_logged = false;
        }
        self.consecutive_errors = self.consecutive_errors.saturating_add(1);
    }

    fn should_log_error(&self) -> bool {
        !self.last_error_logged
    }
}

static PROVIDER_CACHE: LazyLock<Mutex<HashMap<String, ProviderState>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static PROVIDER_REFRESH_RUNNING: AtomicBool = AtomicBool::new(false);

pub fn get_all_usage_snapshots(
    db: &UsageDb,
    enabled_provider_ids: &[String],
) -> Vec<ProviderUsageSnapshot> {
    spawn_provider_refresh(enabled_provider_ids);

    let conn = db.conn.lock().unwrap();
    enabled_provider_ids
        .iter()
        .map(|provider| build_provider_snapshot(&conn, provider))
        .collect()
}

pub fn get_usage_snapshot(
    db: &UsageDb,
    provider: &str,
    enabled_provider_ids: &[String],
) -> Result<ProviderUsageSnapshot, String> {
    if !enabled_provider_ids.iter().any(|id| id == provider) {
        return Err(format!("Provider '{provider}' is not enabled"));
    }

    spawn_provider_refresh(&[provider.to_string()]);
    let conn = db.conn.lock().unwrap();
    Ok(build_provider_snapshot(&conn, provider))
}

pub fn get_windowed_details(db: &UsageDb, provider: &str, window: &str) -> Result<LocalUsageDetails, String> {
    let local_id = codexbar::local_ingest_provider_id(provider).unwrap_or(provider);
    let conn = db.conn.lock().unwrap();
    queries::windowed_details(&conn, local_id, window)
        .ok_or_else(|| format!("No data for {provider}/{window}"))
}

pub fn get_usage_overview(db: &UsageDb, window: &str) -> Result<UsageOverview, String> {
    let conn = db.conn.lock().unwrap();
    queries::usage_overview(&conn, window)
        .ok_or_else(|| format!("Unsupported usage overview window: {window}"))
}

pub fn get_project_alias_review_queue(db: &UsageDb) -> Vec<UsageProjectAliasReviewItem> {
    let conn = db.conn.lock().unwrap();
    queries::project_alias_review_queue(&conn)
}

pub fn get_models_for_provider(db: &UsageDb, provider: &str) -> Vec<String> {
    let local_id = codexbar::local_ingest_provider_id(provider).unwrap_or(provider);
    let conn = db.conn.lock().unwrap();
    queries::models_for_provider(&conn, local_id)
}

pub fn run_background_ingest(db: &UsageDb) {
    loop {
        let done = {
            let conn = db.conn.lock().unwrap();
            ingest::ingest_all(&conn)
        };
        if done {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
    }
}

fn spawn_provider_refresh(enabled_provider_ids: &[String]) {
    let now = now_epoch_seconds();
    let stale: Vec<String> = {
        let mut cache = PROVIDER_CACHE.lock().unwrap();
        enabled_provider_ids
            .iter()
            .filter(|provider| {
                let state = cache.entry((*provider).clone()).or_insert_with(ProviderState::new);
                state.is_stale(now)
            })
            .cloned()
            .collect()
    };

    if stale.is_empty() {
        return;
    }

    if PROVIDER_REFRESH_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }

    std::thread::spawn(move || {
        refresh_provider_cache_sync(&stale);
        PROVIDER_REFRESH_RUNNING.store(false, Ordering::SeqCst);
    });
}

fn should_sync_fetch_provider(
    provider: &str,
    accounts: &[AccountUsageSnapshot],
    cache_stale: bool,
) -> bool {
    if accounts.is_empty() || cache_stale {
        return true;
    }

    if provider == "codex" {
        if let Some(expected) = codexbar::registered_codex_account_count() {
            if accounts.len() < expected {
                return true;
            }
        }
    }

    false
}

fn sync_fetch_provider_accounts(provider: &str) -> Result<Vec<AccountUsageSnapshot>, String> {
    codexbar::fetch_provider_accounts(provider)
}

fn apply_fresh_provider_accounts(
    provider: &str,
    accounts: Vec<AccountUsageSnapshot>,
    error: &mut Option<String>,
) {
    if accounts.is_empty() {
        *error = Some(format!("No CodexBar usage data for provider '{provider}'"));
        return;
    }

    *error = None;
    let now = now_epoch_seconds();
    let mut cache = PROVIDER_CACHE.lock().unwrap();
    let state = cache
        .entry(provider.to_string())
        .or_insert_with(ProviderState::new);
    state.accounts = Some(accounts);
    state.record_success(now);
}

pub fn refresh_provider_cache_sync(providers: &[String]) {
    let now = now_epoch_seconds();

    for provider in providers {
        match codexbar::fetch_provider_accounts(provider) {
            Ok(accounts) => {
                let mut cache = PROVIDER_CACHE.lock().unwrap();
                let state = cache.entry(provider.clone()).or_insert_with(ProviderState::new);
                state.accounts = Some(accounts);
                state.record_success(now);
            }
            Err(e) => {
                let mut cache = PROVIDER_CACHE.lock().unwrap();
                let state = cache.entry(provider.clone()).or_insert_with(ProviderState::new);
                let should_log = state.should_log_error() || state.last_error != e;
                state.record_error(now, &e);
                if should_log {
                    state.last_error_logged = true;
                    eprintln!("CodexBar provider error for {provider} (using cache): {e}");
                }
            }
        }
    }
}

fn build_provider_snapshot(conn: &rusqlite::Connection, provider: &str) -> ProviderUsageSnapshot {
    let fetched_at = helpers::now_iso_string();
    let local_id = codexbar::local_ingest_provider_id(provider);
    let local = local_id.and_then(|id| queries::local_details(conn, id));
    let now = now_epoch_seconds();

    let (mut accounts, mut error, cache_stale) = {
        let cache = PROVIDER_CACHE.lock().unwrap();
        let state = cache.get(provider);
        let cached_accounts = state.and_then(|s| s.accounts.clone()).unwrap_or_default();
        let cache_error = state
            .filter(|s| s.consecutive_errors > 0)
            .map(|s| s.last_error.clone());
        let cache_stale = state.map(|s| s.is_stale(now)).unwrap_or(true);
        (cached_accounts, cache_error, cache_stale)
    };

    if codexbar::is_available()
        && should_sync_fetch_provider(provider, &accounts, cache_stale)
    {
        match sync_fetch_provider_accounts(provider) {
            Ok(fresh) => {
                apply_fresh_provider_accounts(provider, fresh.clone(), &mut error);
                accounts = fresh;
            }
            Err(e) => {
                if accounts.is_empty() {
                    error = Some(e);
                }
            }
        }
    } else if accounts.is_empty() && error.is_none() {
        error = Some("CodexBar CLI not found".to_string());
    }

    let mut summary_windows = aggregate_summary_windows(&accounts);
    append_local_windows(provider, &mut summary_windows, local.as_ref());

    let extra_windows: Vec<UsageWindowSnapshot> = accounts
        .iter()
        .flat_map(|account| account.extra_windows.clone())
        .collect();

    let has_provider = accounts.iter().any(|account| !account.summary_windows.is_empty());
    let status = if has_provider {
        "ready".to_string()
    } else if local.is_some() {
        "partial".to_string()
    } else {
        "unavailable".to_string()
    };

    ProviderUsageSnapshot {
        provider: provider.to_string(),
        status,
        fetched_at,
        accounts,
        summary_windows,
        extra_windows,
        local_details: local,
        error,
    }
}

fn aggregate_summary_windows(accounts: &[AccountUsageSnapshot]) -> Vec<UsageWindowSnapshot> {
    if accounts.len() <= 1 {
        return accounts
            .first()
            .map(|account| account.summary_windows.clone())
            .unwrap_or_default();
    }

    accounts
        .iter()
        .flat_map(|account| account.summary_windows.clone())
        .collect()
}

fn append_local_windows(
    provider: &str,
    summary_windows: &mut Vec<UsageWindowSnapshot>,
    local: Option<&LocalUsageDetails>,
) {
    let Some(details) = local else {
        return;
    };

    summary_windows.push(UsageWindowSnapshot {
        provider: provider.to_string(),
        window_id: format!("{provider}-local-30d"),
        window: "30d".to_string(),
        label: "30d".to_string(),
        scope: "reporting".to_string(),
        limit: None,
        used: None,
        source_type: "local".to_string(),
        confidence: "observed".to_string(),
        cost_kind: if provider == "opencode" || provider == "pi" {
            "mixed".to_string()
        } else {
            "estimated".to_string()
        },
        used_percent: None,
        remaining_percent: None,
        reset_at: None,
        token_total: Some(details.tokens_30d),
        pace_status: None,
    });
}
