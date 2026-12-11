use std::{
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use tauri::{AppHandle, Manager};

use crate::menu::refresh_menu;

const STORE_FILE_NAME: &str = "nokuo-state.json";
const LEGACY_STORE_FILE_NAME: &str = "melon-state.json";
const LEGACY_CONTENT_DIR: &str = "documents";
const BLOB_STORE_DIR: &str = "state-blobs";
const VAULT_ROOT_KEY: &str = "vaultPath";
const APP_LOCALE_KEY: &str = "nokuo-language";
const LEGACY_APP_LOCALE_KEY: &str = "melon-language";

#[derive(Debug, Default, Serialize, Deserialize)]
struct StoreState {
    entries: Map<String, Value>,
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|err| err.to_string())?;
    fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    Ok(dir)
}

fn store_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join(STORE_FILE_NAME))
}

fn legacy_store_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join(LEGACY_STORE_FILE_NAME))
}

fn content_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app_data_dir(app)?.join(LEGACY_CONTENT_DIR);
    fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    Ok(dir)
}

fn load_store_state(app: &AppHandle) -> Result<StoreState, String> {
    let path = store_file_path(app)?;
    let path = if path.exists() {
        path
    } else {
        let legacy_path = legacy_store_file_path(app)?;
        if legacy_path.exists() {
            legacy_path
        } else {
            return Ok(StoreState::default());
        }
    };
    if !path.exists() {
        return Ok(StoreState::default());
    }

    let text = fs::read_to_string(path).map_err(|err| err.to_string())?;
    serde_json::from_str(&text).map_err(|err| err.to_string())
}

fn save_store_state(app: &AppHandle, state: &StoreState) -> Result<(), String> {
    let path = store_file_path(app)?;
    let json = serde_json::to_string_pretty(state).map_err(|err| err.to_string())?;
    atomic_write_bytes(&path, json.as_bytes())
}

pub fn get_vault_root_value(app: &AppHandle) -> Result<Option<String>, String> {
    let state = load_store_state(app)?;
    Ok(state
        .entries
        .get(VAULT_ROOT_KEY)
        .and_then(|value| value.as_str())
        .map(ToOwned::to_owned))
}

pub fn set_vault_root_value(app: &AppHandle, vault_path: Option<String>) -> Result<(), String> {
    let mut state = load_store_state(app)?;

    match vault_path {
        Some(path) => {
            state
                .entries
                .insert(VAULT_ROOT_KEY.into(), Value::String(path));
        }
        None => {
            state.entries.remove(VAULT_ROOT_KEY);
        }
    }

    save_store_state(app, &state)
}

pub fn ensure_parent_dir(path: &Path) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "Missing parent path".to_string())?;
    fs::create_dir_all(parent).map_err(|err| err.to_string())
}

fn temp_path_for(path: &Path) -> Result<PathBuf, String> {
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| "Invalid filename".to_string())?;
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|err| err.to_string())?
        .as_millis();
    Ok(path.with_file_name(format!("{file_name}.tmp.{millis}")))
}

pub fn atomic_write_bytes(path: &Path, bytes: &[u8]) -> Result<(), String> {
    ensure_parent_dir(path)?;
    let temp_path = temp_path_for(path)?;
    fs::write(&temp_path, bytes).map_err(|err| err.to_string())?;
    fs::rename(&temp_path, path).map_err(|err| {
        let _ = fs::remove_file(&temp_path);
        err.to_string()
    })
}

#[tauri::command]
pub fn store_get_value(app: AppHandle, key: String) -> Result<Option<Value>, String> {
    Ok(load_store_state(&app)?.entries.get(&key).cloned())
}

#[tauri::command]
pub fn store_set_value(app: AppHandle, key: String, value: Value) -> Result<(), String> {
    let mut state = load_store_state(&app)?;
    if value.is_null() {
        state.entries.remove(&key);
    } else {
        state.entries.insert(key.clone(), value);
    }
    save_store_state(&app, &state)?;

    if key == APP_LOCALE_KEY || key == LEGACY_APP_LOCALE_KEY {
        let _ = refresh_menu(&app);
    }

    Ok(())
}

fn blob_file_path(app: &AppHandle, key: &str) -> Result<PathBuf, String> {
    let dir = app_data_dir(app)?.join(BLOB_STORE_DIR);
    fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    let safe_key: String = key
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
                ch
            } else {
                '_'
            }
        })
        .collect();
    Ok(dir.join(format!("{safe_key}.json")))
}

/// 体积可能持续增长的状态单独成文件，避免把 nokuo-state.json 撑大。
#[tauri::command]
pub fn store_get_blob_value(app: AppHandle, key: String) -> Result<Option<Value>, String> {
    let path = blob_file_path(&app, &key)?;
    if !path.exists() {
        return Ok(None);
    }
    let text = fs::read_to_string(path).map_err(|err| err.to_string())?;
    if text.trim().is_empty() {
        return Ok(None);
    }
    serde_json::from_str(&text)
        .map(Some)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn store_set_blob_value(app: AppHandle, key: String, value: Value) -> Result<(), String> {
    let path = blob_file_path(&app, &key)?;
    if value.is_null() {
        if path.exists() {
            fs::remove_file(path).map_err(|err| err.to_string())?;
        }
        return Ok(());
    }
    let json = serde_json::to_string(&value).map_err(|err| err.to_string())?;
    atomic_write_bytes(&path, json.as_bytes())
}

#[tauri::command]
pub fn save_file_content(app: AppHandle, id: String, content: String) -> Result<(), String> {
    let path = content_dir(&app)?.join(format!("{id}.md"));
    atomic_write_bytes(&path, content.as_bytes())
}

#[tauri::command]
pub fn get_file_content(app: AppHandle, id: String) -> Result<Option<String>, String> {
    let path = content_dir(&app)?.join(format!("{id}.md"));
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path)
        .map(Some)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn delete_file_content(app: AppHandle, id: String) -> Result<(), String> {
    let path = content_dir(&app)?.join(format!("{id}.md"));
    if !path.exists() {
        return Ok(());
    }
    fs::remove_file(path).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn copy_file_content(
    app: AppHandle,
    source_id: String,
    target_id: String,
) -> Result<(), String> {
    let dir = content_dir(&app)?;
    let source = dir.join(format!("{source_id}.md"));
    let target = dir.join(format!("{target_id}.md"));
    if source.exists() {
        ensure_parent_dir(&target)?;
        fs::copy(source, target).map_err(|err| err.to_string())?;
    } else {
        atomic_write_bytes(&target, b"")?;
    }
    Ok(())
}

// 操作系统钥匙串：账号 refresh token 只存这里，不落 WebView localStorage。
const CREDENTIAL_SERVICE: &str = "com.nokuo.app";

fn credential_entry(key: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(CREDENTIAL_SERVICE, key).map_err(|error| error.to_string())
}

async fn with_credential<T: Send + 'static>(
    key: String,
    operation: impl FnOnce(keyring::Entry) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || operation(credential_entry(&key)?))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn credential_set(key: String, value: String) -> Result<(), String> {
    with_credential(key, move |entry| {
        entry.set_password(&value).map_err(|error| error.to_string())
    })
    .await
}

#[tauri::command]
pub async fn credential_get(key: String) -> Result<Option<String>, String> {
    with_credential(key, |entry| match entry.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(error.to_string()),
    })
    .await
}

#[tauri::command]
pub async fn credential_delete(key: String) -> Result<(), String> {
    with_credential(key, |entry| match entry.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(error.to_string()),
    })
    .await
}
