use std::{
    fs,
    path::{Component, Path, PathBuf},
};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use tauri::{AppHandle, Manager};

use crate::storage::{
    atomic_write_bytes, ensure_parent_dir, get_vault_root_value, set_vault_root_value,
};

fn validate_relative_path(relative_path: &str) -> Result<(), String> {
    let path = Path::new(relative_path);
    for component in path.components() {
        match component {
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err("Invalid path".into())
            }
            _ => {}
        }
    }

    Ok(())
}

fn resolve_vault_path(app: &AppHandle, relative_path: &str) -> Result<PathBuf, String> {
    validate_relative_path(relative_path)?;
    let vault_root = get_vault_root_value(app)?.ok_or_else(|| "Vault root not set".to_string())?;
    Ok(Path::new(&vault_root).join(relative_path))
}

#[tauri::command]
pub fn vault_get_root(app: AppHandle) -> Result<Option<String>, String> {
    get_vault_root_value(&app)
}

#[tauri::command]
pub fn vault_set_root(app: AppHandle, vault_path: Option<String>) -> Result<(), String> {
    set_vault_root_value(&app, vault_path.clone())?;

    let watcher = app.state::<crate::watcher::VaultWatcher>();
    match vault_path {
        Some(path) => watcher.start(path)?,
        None => watcher.stop()?,
    }

    Ok(())
}

#[tauri::command]
pub fn vault_exists(app: AppHandle, relative_path: String) -> Result<bool, String> {
    Ok(resolve_vault_path(&app, &relative_path)?.exists())
}

#[tauri::command]
pub fn vault_mkdir(app: AppHandle, relative_path: String) -> Result<(), String> {
    let path = resolve_vault_path(&app, &relative_path)?;
    fs::create_dir_all(path).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn vault_read_text(app: AppHandle, relative_path: String) -> Result<String, String> {
    let path = resolve_vault_path(&app, &relative_path)?;
    fs::read_to_string(path).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn vault_write_text(
    app: AppHandle,
    relative_path: String,
    content: String,
) -> Result<(), String> {
    let path = resolve_vault_path(&app, &relative_path)?;
    atomic_write_bytes(&path, content.as_bytes())
}

#[tauri::command]
pub fn vault_read_binary_base64(app: AppHandle, relative_path: String) -> Result<String, String> {
    let path = resolve_vault_path(&app, &relative_path)?;
    let bytes = fs::read(path).map_err(|err| err.to_string())?;
    Ok(BASE64.encode(bytes))
}

#[tauri::command]
pub fn vault_write_binary_base64(
    app: AppHandle,
    relative_path: String,
    base64: String,
) -> Result<(), String> {
    let path = resolve_vault_path(&app, &relative_path)?;
    let bytes = BASE64.decode(base64).map_err(|err| err.to_string())?;
    atomic_write_bytes(&path, &bytes)
}

#[tauri::command]
pub fn vault_rename(
    app: AppHandle,
    from_relative_path: String,
    to_relative_path: String,
) -> Result<(), String> {
    let from = resolve_vault_path(&app, &from_relative_path)?;
    let to = resolve_vault_path(&app, &to_relative_path)?;
    ensure_parent_dir(&to)?;
    fs::rename(from, to).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn vault_delete(app: AppHandle, relative_path: String) -> Result<(), String> {
    let path = resolve_vault_path(&app, &relative_path)?;
    if !path.exists() {
        return Ok(());
    }
    if path.is_dir() {
        fs::remove_dir_all(&path).map_err(|err| err.to_string())?;
    } else {
        fs::remove_file(&path).map_err(|err| err.to_string())?;
    }

    let mut current = path.parent();
    let vault_root = get_vault_root_value(&app)?.unwrap_or_default();
    let vault_root_path = Path::new(&vault_root);
    while let Some(dir) = current {
        if dir == vault_root_path || dir == Path::new("") {
            break;
        }
        if fs::read_dir(dir)
            .map_err(|err| err.to_string())?
            .next()
            .is_none()
        {
            let _ = fs::remove_dir(dir);
        } else {
            break;
        }
        current = dir.parent();
    }

    Ok(())
}
