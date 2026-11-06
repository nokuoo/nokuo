use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;

use notify::{Config, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultFileChangedEvent {
    pub event_type: String,
    pub path: String,
    pub timestamp: u64,
}

struct WatcherState {
    #[allow(dead_code)]
    watcher: RecommendedWatcher,
    watched_path: Option<PathBuf>,
}

pub struct VaultWatcher {
    state: Mutex<Option<WatcherState>>,
    app_handle: AppHandle,
}

impl VaultWatcher {
    pub fn new(app_handle: AppHandle) -> Self {
        Self {
            state: Mutex::new(None),
            app_handle,
        }
    }

    pub fn start(&self, path: String) -> Result<(), String> {
        let vault_path = PathBuf::from(&path);

        let mut guard = self.state.lock().map_err(|e| format!("Lock error: {e}"))?;

        if let Some(ref ws) = *guard {
            if ws.watched_path.as_deref() == Some(vault_path.as_path()) {
                return Ok(());
            }
        }

        let app_handle = self.app_handle.clone();
        let vault_root = vault_path.clone();

        let config = Config::default().with_poll_interval(Duration::from_millis(500));

        let mut watcher = RecommendedWatcher::new(
            move |res: Result<notify::Event, notify::Error>| {
                let event = match res {
                    Ok(e) => e,
                    Err(_) => return,
                };

                let event_type = match event.kind {
                    notify::EventKind::Create(_) => "add",
                    notify::EventKind::Modify(notify::event::ModifyKind::Data(_)) => "change",
                    notify::EventKind::Modify(notify::event::ModifyKind::Any) => "change",
                    notify::EventKind::Modify(notify::event::ModifyKind::Other) => "change",
                    notify::EventKind::Remove(_) => "unlink",
                    _ => return,
                };

                for path_buf in event.paths {
                    let relative = path_buf.strip_prefix(&vault_root).unwrap_or(&path_buf);
                    let path_str = relative.to_string_lossy();
                    let path_str = path_str.replace('\\', "/");

                    if path_str.contains(".tmp.") || path_str.contains(".DS_Store") {
                        continue;
                    }

                    let msg = VaultFileChangedEvent {
                        event_type: event_type.to_string(),
                        path: path_str,
                        timestamp: std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis() as u64,
                    };

                    let _ = app_handle.emit("vault-file-changed", &msg);
                }
            },
            config,
        )
        .map_err(|e| format!("Failed to create watcher: {e}"))?;

        watcher
            .watch(&vault_path, RecursiveMode::Recursive)
            .map_err(|e| format!("Failed to watch path: {e}"))?;

        *guard = Some(WatcherState {
            watcher,
            watched_path: Some(vault_path),
        });

        Ok(())
    }

    pub fn stop(&self) -> Result<(), String> {
        let mut guard = self.state.lock().map_err(|e| format!("Lock error: {e}"))?;

        *guard = None;
        Ok(())
    }
}
