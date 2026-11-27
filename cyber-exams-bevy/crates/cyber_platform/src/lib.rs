//! Cross-platform ports and adapters (Native desktop + WebAssembly).
//!
//! Encapsulates storage persistence and launch parameter parsing (CLI flags on
//! native, URL query strings on WASM) behind platform-neutral traits so upper
//! crates never need `#[cfg(target_arch = "wasm32")]` branching.

pub mod error;
pub mod launch;
pub mod persistence;

pub use error::PlatformError;
#[cfg(not(target_arch = "wasm32"))]
pub use launch::parse_launch_args;
pub use launch::{load_launch_config, parse_query_string, LaunchConfig};
#[cfg(not(target_arch = "wasm32"))]
pub use persistence::DesktopFilePersistence;
#[cfg(target_arch = "wasm32")]
pub use persistence::WebStoragePersistence;
pub use persistence::{default_persistence, MemoryPersistence, PersistencePort};

/// Returns the human-readable name of the active compilation target family.
#[must_use]
pub const fn platform_target_name() -> &'static str {
    #[cfg(target_arch = "wasm32")]
    {
        "wasm32"
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        "native"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn memory_persistence_round_trips_and_overwrites() {
        let store = MemoryPersistence::new();
        assert_eq!(store.read_string("ledger").ok(), Some(None));

        assert!(store.write_string("ledger", r#"{"score":10}"#).is_ok());
        assert_eq!(
            store.read_string("ledger").ok(),
            Some(Some(r#"{"score":10}"#.to_owned()))
        );

        assert!(store.write_string("ledger", r#"{"score":42}"#).is_ok());
        assert_eq!(
            store.read_string("ledger").ok(),
            Some(Some(r#"{"score":42}"#.to_owned()))
        );
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn desktop_file_persistence_writes_atomically_and_reads_back() {
        let unique_dir = std::env::temp_dir().join(format!(
            "cyber_platform_test_{}_{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_nanos())
        ));

        let store = DesktopFilePersistence::with_base_dir(unique_dir.clone());
        let key = "student/mastery:ledger..v1";

        assert_eq!(store.read_string(key).ok(), Some(None));
        assert!(store.write_string(key, r#"{"xp":100}"#).is_ok());
        assert_eq!(
            store.read_string(key).ok(),
            Some(Some(r#"{"xp":100}"#.to_owned()))
        );

        // Overwrite existing key via atomic rename.
        assert!(store.write_string(key, r#"{"xp":250}"#).is_ok());
        assert_eq!(
            store.read_string(key).ok(),
            Some(Some(r#"{"xp":250}"#.to_owned()))
        );

        // Clean up temporary test directory.
        let _ = std::fs::remove_dir_all(&unique_dir);
    }

    #[test]
    fn parse_query_string_matches_web_contract() {
        let cfg = parse_query_string("?pack=p1&sector=2&untimed=1&autostart=1");
        assert_eq!(
            cfg,
            LaunchConfig {
                campaign_hint: Some("p1".to_owned()),
                start_sector: Some(2),
                untimed: true,
                autostart: true,
            }
        );

        let fallback =
            parse_query_string("campaign=classic&sector=invalid&untimed=0&autostart=false");
        assert_eq!(
            fallback,
            LaunchConfig {
                campaign_hint: Some("classic".to_owned()),
                start_sector: None,
                untimed: false,
                autostart: false,
            }
        );

        assert_eq!(parse_query_string(""), LaunchConfig::default());
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn parse_launch_args_supports_pack_and_campaign_alias() {
        let cfg = parse_launch_args([
            "cyber-exams",
            "--pack",
            "p1",
            "--sector",
            "3",
            "--untimed",
            "--autostart",
        ]);
        assert_eq!(
            cfg.ok(),
            Some(LaunchConfig {
                campaign_hint: Some("p1".to_owned()),
                start_sector: Some(3),
                untimed: true,
                autostart: true,
            })
        );

        let alias_cfg = parse_launch_args(["cyber-exams", "--campaign", "classic"]);
        assert_eq!(
            alias_cfg.ok(),
            Some(LaunchConfig {
                campaign_hint: Some("classic".to_owned()),
                start_sector: None,
                untimed: false,
                autostart: false,
            })
        );
    }
}
