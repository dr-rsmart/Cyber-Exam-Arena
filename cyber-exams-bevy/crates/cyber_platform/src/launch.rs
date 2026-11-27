//! Cross-platform launch configuration (CLI flags on native, URL params on WASM).

use serde::{Deserialize, Serialize};

#[cfg(not(target_arch = "wasm32"))]
use crate::error::PlatformError;

/// Launch configuration resolved from CLI arguments (native) or URL query
/// parameters (WASM).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct LaunchConfig {
    /// Optional campaign/pack identifier override (e.g. `p1`, `classic`).
    pub campaign_hint: Option<String>,
    /// Optional starting sector override (e.g. `1..=4`).
    pub start_sector: Option<usize>,
    /// Whether the session should run without a countdown timer.
    pub untimed: bool,
    /// Whether the session should skip the title screen and start immediately.
    pub autostart: bool,
}

fn parse_bool_flag(raw: &str) -> bool {
    matches!(
        raw.trim().to_ascii_lowercase().as_str(),
        "" | "1" | "true" | "yes" | "on"
    )
}

/// Pure, cross-platform URL query-string parser supporting the Cyber Exams web
/// launch contract (`?pack=p1&sector=2&untimed=1&autostart=1`).
#[must_use]
pub fn parse_query_string(query: &str) -> LaunchConfig {
    let mut config = LaunchConfig::default();
    let trimmed = query.trim().strip_prefix('?').unwrap_or(query.trim());

    if trimmed.is_empty() {
        return config;
    }

    for pair in trimmed.split('&') {
        if pair.is_empty() {
            continue;
        }

        let (key, value) = match pair.split_once('=') {
            Some((k, v)) => (k.trim(), v.trim()),
            None => (pair.trim(), ""),
        };

        match key.to_ascii_lowercase().as_str() {
            "pack" | "campaign" => {
                if !value.is_empty() {
                    config.campaign_hint = Some(value.to_owned());
                }
            }
            "sector" => {
                if let Ok(sector) = value.parse::<usize>() {
                    config.start_sector = Some(sector);
                }
            }
            "untimed" => {
                config.untimed = parse_bool_flag(value);
            }
            "autostart" => {
                config.autostart = parse_bool_flag(value);
            }
            _ => {}
        }
    }

    config
}

#[cfg(not(target_arch = "wasm32"))]
#[derive(Debug, clap::Parser)]
#[command(name = "cyber-exams", about = "Quadratic City Cyber Exams")]
struct CliArgs {
    /// Campaign or question pack identifier (e.g. p1, classic).
    #[arg(long = "pack", alias = "campaign")]
    campaign_hint: Option<String>,

    /// Starting sector index.
    #[arg(long = "sector")]
    start_sector: Option<usize>,

    /// Disable the exam countdown timer.
    #[arg(long = "untimed", default_value_t = false)]
    untimed: bool,

    /// Skip the title screen and launch directly into gameplay.
    #[arg(long = "autostart", default_value_t = false)]
    autostart: bool,
}

#[cfg(not(target_arch = "wasm32"))]
impl From<CliArgs> for LaunchConfig {
    fn from(args: CliArgs) -> Self {
        Self {
            campaign_hint: args.campaign_hint,
            start_sector: args.start_sector,
            untimed: args.untimed,
            autostart: args.autostart,
        }
    }
}

/// Parses launch configuration from an explicit CLI argument iterator on native targets.
#[cfg(not(target_arch = "wasm32"))]
pub fn parse_launch_args<I, T>(args: I) -> Result<LaunchConfig, PlatformError>
where
    I: IntoIterator<Item = T>,
    T: Into<std::ffi::OsString> + Clone,
{
    use clap::Parser;
    CliArgs::try_parse_from(args)
        .map(LaunchConfig::from)
        .map_err(|err| PlatformError::ConfigParse(err.to_string()))
}

/// Loads [`LaunchConfig`] from process CLI arguments (native) or
/// `window.location.search` (WASM).
#[must_use]
pub fn load_launch_config() -> LaunchConfig {
    #[cfg(not(target_arch = "wasm32"))]
    {
        match parse_launch_args(std::env::args_os()) {
            Ok(config) => config,
            Err(err) => {
                tracing::warn!(
                    error = %err,
                    "failed to parse CLI launch arguments; using default LaunchConfig"
                );
                LaunchConfig::default()
            }
        }
    }

    #[cfg(target_arch = "wasm32")]
    {
        let search = web_sys::window()
            .and_then(|window| window.location().search().ok())
            .unwrap_or_default();

        if let Ok(params) = web_sys::UrlSearchParams::new_with_str(&search) {
            let campaign_hint = params
                .get("pack")
                .or_else(|| params.get("campaign"))
                .filter(|v| !v.trim().is_empty());
            let start_sector = params
                .get("sector")
                .and_then(|v| v.trim().parse::<usize>().ok());
            let untimed = params
                .get("untimed")
                .map(|v| parse_bool_flag(&v))
                .unwrap_or(false);
            let autostart = params
                .get("autostart")
                .map(|v| parse_bool_flag(&v))
                .unwrap_or(false);

            LaunchConfig {
                campaign_hint,
                start_sector,
                untimed,
                autostart,
            }
        } else {
            parse_query_string(&search)
        }
    }
}
