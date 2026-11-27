//! Platform error definitions.

use thiserror::Error;

/// Errors returned by platform persistence and launch-configuration adapters.
#[derive(Debug, Error)]
pub enum PlatformError {
    /// Filesystem or host I/O operation failed.
    #[error("platform I/O error: {0}")]
    Io(#[from] std::io::Error),

    /// Backing storage is unavailable on the current host (e.g. disabled `localStorage`
    /// or missing OS data directory).
    #[error("platform storage unavailable: {0}")]
    StorageUnavailable(String),

    /// Generic storage operation failure (e.g. quota exceeded or lock poisoned).
    #[error("platform storage error: {0}")]
    Storage(String),

    /// Serialization or deserialization of persisted payloads failed.
    #[error("platform serialization error: {0}")]
    Serialization(#[from] serde_json::Error),

    /// Launch configuration could not be parsed.
    #[error("launch configuration parse error: {0}")]
    ConfigParse(String),
}
