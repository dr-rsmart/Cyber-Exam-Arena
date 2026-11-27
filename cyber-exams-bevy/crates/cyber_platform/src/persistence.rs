//! Cross-platform key-value persistence ports and adapters.

use std::collections::BTreeMap;
use std::sync::RwLock;

use crate::error::PlatformError;

/// Platform-neutral key-value persistence port operating on UTF-8 string payloads.
pub trait PersistencePort: Send + Sync {
    /// Reads the value stored under `key`, returning `Ok(None)` if absent.
    fn read_string(&self, key: &str) -> Result<Option<String>, PlatformError>;

    /// Persists `value` under `key`, overwriting any existing value.
    fn write_string(&self, key: &str, value: &str) -> Result<(), PlatformError>;
}

/// Thread-safe in-memory persistence adapter for headless tests and fallbacks.
#[derive(Debug, Default)]
pub struct MemoryPersistence {
    entries: RwLock<BTreeMap<String, String>>,
}

impl MemoryPersistence {
    /// Creates an empty in-memory persistence store.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }
}

impl PersistencePort for MemoryPersistence {
    fn read_string(&self, key: &str) -> Result<Option<String>, PlatformError> {
        let guard = self
            .entries
            .read()
            .map_err(|_| PlatformError::Storage("memory persistence read lock poisoned".into()))?;
        Ok(guard.get(key).cloned())
    }

    fn write_string(&self, key: &str, value: &str) -> Result<(), PlatformError> {
        let mut guard = self
            .entries
            .write()
            .map_err(|_| PlatformError::Storage("memory persistence write lock poisoned".into()))?;
        guard.insert(key.to_owned(), value.to_owned());
        Ok(())
    }
}

/// Sanitizes an arbitrary storage key into a safe single-segment filename.
#[cfg(not(target_arch = "wasm32"))]
fn sanitize_key(key: &str) -> String {
    let sanitized: String = key
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
                ch
            } else {
                '_'
            }
        })
        .collect();

    if sanitized.is_empty() {
        "default.dat".to_owned()
    } else {
        format!("{sanitized}.dat")
    }
}

/// Native desktop persistence backed by atomic file writes in the OS data directory.
#[cfg(not(target_arch = "wasm32"))]
#[derive(Debug, Clone)]
pub struct DesktopFilePersistence {
    base_dir: std::path::PathBuf,
}

#[cfg(not(target_arch = "wasm32"))]
impl DesktopFilePersistence {
    /// Creates a desktop persistence adapter rooted in the platform's standard
    /// application data directory for `com.CyberExams.QuadraticCity`.
    pub fn new() -> Result<Self, PlatformError> {
        let dirs = directories::ProjectDirs::from("com", "CyberExams", "QuadraticCity")
            .ok_or_else(|| {
                PlatformError::StorageUnavailable(
                    "unable to resolve OS application data directory".into(),
                )
            })?;
        Ok(Self {
            base_dir: dirs.data_local_dir().to_path_buf(),
        })
    }

    /// Creates a desktop persistence adapter rooted at an explicit directory.
    #[must_use]
    pub fn with_base_dir(base_dir: std::path::PathBuf) -> Self {
        Self { base_dir }
    }

    /// Returns the base directory used for persisted files.
    #[must_use]
    pub fn base_dir(&self) -> &std::path::Path {
        &self.base_dir
    }

    fn target_path(&self, key: &str) -> std::path::PathBuf {
        self.base_dir.join(sanitize_key(key))
    }
}

#[cfg(not(target_arch = "wasm32"))]
impl PersistencePort for DesktopFilePersistence {
    fn read_string(&self, key: &str) -> Result<Option<String>, PlatformError> {
        let path = self.target_path(key);
        match std::fs::read_to_string(&path) {
            Ok(content) => Ok(Some(content)),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(err) => Err(PlatformError::Io(err)),
        }
    }

    fn write_string(&self, key: &str, value: &str) -> Result<(), PlatformError> {
        std::fs::create_dir_all(&self.base_dir)?;

        let target_path = self.target_path(key);
        let tmp_name = format!("{}.tmp", sanitize_key(key));
        let tmp_path = self.base_dir.join(tmp_name);

        // Write to a sibling temporary file and atomically rename so a crash
        // mid-write never corrupts the student's saved mastery ledger.
        std::fs::write(&tmp_path, value)?;
        std::fs::rename(&tmp_path, &target_path)?;
        Ok(())
    }
}

/// WebAssembly persistence backed by `window.localStorage`.
#[cfg(target_arch = "wasm32")]
#[derive(Debug, Default, Clone, Copy)]
pub struct WebStoragePersistence;

#[cfg(target_arch = "wasm32")]
impl WebStoragePersistence {
    /// Creates a new browser `localStorage` persistence adapter.
    #[must_use]
    pub const fn new() -> Self {
        Self
    }

    fn local_storage() -> Result<web_sys::Storage, PlatformError> {
        web_sys::window()
            .and_then(|window| window.local_storage().ok().flatten())
            .ok_or_else(|| {
                PlatformError::StorageUnavailable("browser localStorage is unavailable".into())
            })
    }
}

#[cfg(target_arch = "wasm32")]
impl PersistencePort for WebStoragePersistence {
    fn read_string(&self, key: &str) -> Result<Option<String>, PlatformError> {
        let storage = Self::local_storage()?;
        storage
            .get_item(key)
            .map_err(|err| PlatformError::Storage(format!("localStorage.getItem failed: {err:?}")))
    }

    fn write_string(&self, key: &str, value: &str) -> Result<(), PlatformError> {
        let storage = Self::local_storage()?;
        storage
            .set_item(key, value)
            .map_err(|err| PlatformError::Storage(format!("localStorage.setItem failed: {err:?}")))
    }
}

/// Constructs the default persistence adapter for the active compilation target.
#[must_use]
pub fn default_persistence() -> Box<dyn PersistencePort> {
    #[cfg(target_arch = "wasm32")]
    {
        Box::new(WebStoragePersistence::new())
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        match DesktopFilePersistence::new() {
            Ok(adapter) => Box::new(adapter),
            Err(err) => {
                tracing::warn!(
                    error = %err,
                    "falling back to in-memory persistence because desktop storage is unavailable"
                );
                Box::new(MemoryPersistence::new())
            }
        }
    }
}
