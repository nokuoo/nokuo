use std::{
    fs,
    path::{Path, PathBuf},
};

use base64::{engine::general_purpose, Engine as _};
use rfd::FileDialog;
use serde::Serialize;
use walkdir::WalkDir;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveDialogResult {
    canceled: bool,
    file_path: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenDialogResult {
    canceled: bool,
    file_paths: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct ImportedMarkdownFile {
    name: String,
    content: String,
    relative_path: String,
}

fn normalize_newlines(content: String) -> String {
    content.replace("\r\n", "\n").replace('\r', "\n")
}

fn export_dialog(default_name: &str) -> FileDialog {
    let dialog = FileDialog::new().set_file_name(default_name);
    match Path::new(default_name)
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.to_ascii_lowercase())
        .as_deref()
    {
        Some("csv") => dialog.add_filter("CSV Files", &["csv"]),
        Some("json") => dialog.add_filter("JSON Files", &["json"]),
        Some("xlsx") => dialog.add_filter("Excel Files", &["xlsx"]),
        Some("md") | Some("markdown") => dialog.add_filter("Markdown Files", &["md", "markdown"]),
        Some("txt") => dialog.add_filter("Text Files", &["txt"]),
        _ => dialog,
    }
}

#[tauri::command]
pub fn show_save_dialog() -> SaveDialogResult {
    let file_path = FileDialog::new()
        .add_filter("Markdown Files", &["md"])
        .save_file()
        .map(|path| path.to_string_lossy().to_string());

    SaveDialogResult {
        canceled: file_path.is_none(),
        file_path,
    }
}

#[tauri::command]
pub fn show_open_dialog() -> OpenDialogResult {
    let file_path = FileDialog::new()
        .add_filter("Images", &["jpg", "png", "gif", "jpeg", "webp"])
        .pick_file()
        .map(|path| path.to_string_lossy().to_string());

    OpenDialogResult {
        canceled: file_path.is_none(),
        file_paths: file_path.into_iter().collect(),
    }
}

#[tauri::command]
pub fn show_open_folder_dialog() -> OpenDialogResult {
    let folder_path = FileDialog::new()
        .pick_folder()
        .map(|path| path.to_string_lossy().to_string());

    OpenDialogResult {
        canceled: folder_path.is_none(),
        file_paths: folder_path.into_iter().collect(),
    }
}

#[tauri::command]
pub fn import_markdown_files(folder_path: String) -> Result<Vec<ImportedMarkdownFile>, String> {
    let root = PathBuf::from(&folder_path);
    let mut files = Vec::new();

    for entry in WalkDir::new(&root) {
        let entry = entry.map_err(|err| err.to_string())?;
        if !entry.file_type().is_file() {
            continue;
        }

        let path = entry.path();
        if path
            .extension()
            .and_then(|ext| ext.to_str())
            .map(|ext| ext.eq_ignore_ascii_case("md"))
            != Some(true)
        {
            continue;
        }

        let content = fs::read_to_string(path).map_err(|err| err.to_string())?;
        let relative_path = path
            .strip_prefix(&root)
            .map_err(|err| err.to_string())?
            .to_string_lossy()
            .replace('\\', "/");

        files.push(ImportedMarkdownFile {
            name: path
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("untitled.md")
                .to_string(),
            content: normalize_newlines(content),
            relative_path,
        });
    }

    Ok(files)
}

#[tauri::command]
pub fn select_vault_directory() -> Option<String> {
    FileDialog::new()
        .pick_folder()
        .map(|path| path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn export_file(content: String, default_name: String) -> Result<(), String> {
    let file_path = export_dialog(&default_name)
        .save_file()
        .ok_or("Save dialog canceled")?;

    fs::write(&file_path, &content).map_err(|err| err.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn export_binary_file_base64(content_base64: String, default_name: String) -> Result<(), String> {
    let file_path = export_dialog(&default_name)
        .save_file()
        .ok_or("Save dialog canceled")?;
    let bytes = general_purpose::STANDARD
        .decode(content_base64)
        .map_err(|err| err.to_string())?;

    fs::write(&file_path, bytes).map_err(|err| err.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn import_json_file() -> Result<Option<String>, String> {
    let file_path = FileDialog::new()
        .add_filter("JSON Files", &["json"])
        .pick_file();

    match file_path {
        Some(path) => fs::read_to_string(path)
            .map(Some)
            .map_err(|err| err.to_string()),
        None => Ok(None),
    }
}

#[tauri::command]
pub fn export_json_file(content: String, default_name: String) -> Result<(), String> {
    let file_path = FileDialog::new()
        .add_filter("JSON Files", &["json"])
        .set_file_name(&default_name)
        .save_file()
        .ok_or("Save dialog canceled")?;

    fs::write(&file_path, &content).map_err(|err| err.to_string())?;
    Ok(())
}
