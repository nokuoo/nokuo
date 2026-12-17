#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod clipboard;
mod deb_updater;
mod dialogs;
mod menu;
mod s3;
mod ssh_terminal;
mod storage;
mod vault;
mod watcher;
mod window_style;

use dialogs::{
    export_binary_file_base64, export_file, export_json_file, import_json_file,
    import_markdown_files, read_credential_file, read_ssh_config, scan_common_dirs,
    select_vault_directory, show_open_dialog, show_open_folder_dialog, show_save_dialog,
};
use menu::{localized_texts, run_app_command, set_menu_bar_visible, setup};
use s3::{
    s3_delete_file, s3_discover_buckets, s3_download_file, s3_list_files, s3_test_connection,
    s3_upload,
};
use ssh_terminal::{
    ssh_close_session, ssh_confirm_host_key, ssh_resize_terminal, ssh_send_input,
    ssh_start_session, SshTerminalState,
};
use std::sync::Mutex;
use storage::{
    copy_file_content, credential_delete, credential_get, credential_set, delete_file_content,
    get_file_content, save_file_content, store_get_blob_value, store_get_value,
    store_set_blob_value, store_set_value,
};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, RunEvent, WindowEvent,
};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_process::init as process_init;
use tauri_plugin_updater::Builder as UpdaterBuilder;
use vault::{
    vault_delete, vault_exists, vault_get_root, vault_mkdir, vault_read_binary_base64,
    vault_read_text, vault_rename, vault_set_root, vault_write_binary_base64, vault_write_text,
};
use watcher::VaultWatcher;

#[derive(Default)]
pub struct CriticalOperationState {
    inner: Mutex<CriticalOperationSnapshot>,
}

#[derive(Default)]
struct CriticalOperationSnapshot {
    active: bool,
    reason: Option<String>,
}

impl CriticalOperationState {
    pub fn set(&self, active: bool, reason: Option<String>) -> Result<(), String> {
        let mut snapshot = self.inner.lock().map_err(|error| error.to_string())?;
        snapshot.active = active;
        snapshot.reason = if active { reason } else { None };
        Ok(())
    }

    pub fn is_active(&self) -> bool {
        self.inner
            .lock()
            .map(|snapshot| snapshot.active)
            .unwrap_or(false)
    }

    pub fn reason(&self) -> Option<String> {
        self.inner
            .lock()
            .ok()
            .and_then(|snapshot| snapshot.reason.clone())
    }
}

#[tauri::command]
fn set_critical_operation_active(
    active: bool,
    reason: Option<String>,
    state: tauri::State<CriticalOperationState>,
) -> Result<(), String> {
    state.set(active, reason)
}

#[tauri::command]
fn start_vault_watcher(path: String, state: tauri::State<VaultWatcher>) -> Result<(), String> {
    state.start(path)
}

#[tauri::command]
fn stop_vault_watcher(state: tauri::State<VaultWatcher>) -> Result<(), String> {
    state.stop()
}

#[tauri::command]
fn open_url(url: String, app: tauri::AppHandle) -> Result<(), String> {
    app.opener()
        .open_url(&url, None::<&str>)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn debug_log(message: String) {
    eprintln!("{message}");
}

fn should_prevent_exit_request(critical_operation_active: bool, code: Option<i32>) -> bool {
    critical_operation_active && code != Some(tauri::RESTART_EXIT_CODE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_tauri_restart_even_when_a_critical_operation_is_active() {
        assert!(!should_prevent_exit_request(
            true,
            Some(tauri::RESTART_EXIT_CODE)
        ));
    }

    #[test]
    fn blocks_user_requested_exit_when_a_critical_operation_is_active() {
        assert!(should_prevent_exit_request(true, None));
    }
}

fn main() {
    #[cfg(all(target_os = "linux", not(debug_assertions)))]
    if std::env::var_os("GDK_BACKEND").is_none() {
        // 在 GTK 初始化前优先选择 X11/XWayland，避开原生 Wayland 下的 NVIDIA 渲染卡死。
        // X11 不可用时，GDK 会继续尝试其他后端。
        std::env::set_var("GDK_BACKEND", "x11,*");
    }

    let context = tauri::generate_context!();
    let mut builder = tauri::Builder::default()
        .plugin(process_init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(UpdaterBuilder::new().build())
        .manage(CriticalOperationState::default())
        .manage(SshTerminalState::default())
        .manage(dialogs::ScannedPaths::default())
        .manage(ai::AiHttpState::new())
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let state = window.app_handle().state::<CriticalOperationState>();
                if state.is_active() {
                    api.prevent_close();
                    let _ = window.app_handle().emit(
                        "critical-operation-blocked",
                        serde_json::json!({
                            "action": "close-window",
                            "reason": state.reason(),
                        }),
                    );
                } else {
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .setup(|app| {
            let watcher = VaultWatcher::new(app.handle().clone());
            app.manage(watcher);

            if let Some(vault_path) = storage::get_vault_root_value(app.handle()).ok().flatten() {
                let watcher_state = app.state::<VaultWatcher>();
                let _ = watcher_state.start(vault_path);
            }

            if let Some(window) = app.get_webview_window("main") {
                if let Err(error) = window_style::apply_main_window_style(&window) {
                    eprintln!("failed to apply main window style: {error}");
                }
            }

            let texts = localized_texts(app.handle());

            // Tray icon
            let show_item = MenuItemBuilder::with_id("tray-show", texts.tray_show).build(app)?;
            let hide_item = MenuItemBuilder::with_id("tray-hide", texts.tray_hide).build(app)?;
            let quit_item = MenuItemBuilder::with_id("tray-quit", texts.tray_quit).build(app)?;
            let tray_menu = MenuBuilder::new(app)
                .items(&[&show_item, &hide_item, &quit_item])
                .build()?;

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().cloned().expect("default icon"))
                .tooltip(texts.app_name)
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }
                })
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "tray-show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "tray-hide" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.hide();
                        }
                    }
                    "tray-quit" => {
                        let state = app.state::<CriticalOperationState>();
                        if !state.is_active() {
                            app.exit(0);
                        }
                    }
                    _ => {}
                })
                .build(app)?;

            setup(app)?;
            Ok(())
        });

    // 仅在 updater 配置存在时加载插件，避免开发态因为缺少发布配置而启动失败。
    if context.config().plugins.0.contains_key("updater") {
        builder = builder.plugin(UpdaterBuilder::new().build());
    }

    let app = builder
        .invoke_handler(tauri::generate_handler![
            store_get_value,
            store_set_value,
            credential_set,
            credential_get,
            credential_delete,
            store_get_blob_value,
            store_set_blob_value,
            save_file_content,
            get_file_content,
            delete_file_content,
            copy_file_content,
            show_save_dialog,
            show_open_dialog,
            show_open_folder_dialog,
            import_markdown_files,
            select_vault_directory,
            export_file,
            export_binary_file_base64,
            import_json_file,
            export_json_file,
            vault_get_root,
            vault_set_root,
            vault_exists,
            vault_mkdir,
            vault_read_text,
            vault_write_text,
            vault_read_binary_base64,
            vault_write_binary_base64,
            vault_rename,
            vault_delete,
            s3_test_connection,
            s3_discover_buckets,
            s3_upload,
            s3_delete_file,
            s3_list_files,
            s3_download_file,
            run_app_command,
            set_menu_bar_visible,
            set_critical_operation_active,
            open_url,
            debug_log,
            start_vault_watcher,
            stop_vault_watcher,
            scan_common_dirs,
            read_credential_file,
            read_ssh_config,
            ssh_start_session,
            ssh_send_input,
            ssh_resize_terminal,
            ssh_confirm_host_key,
            ssh_close_session,
            ai::ai_list_models,
            ai::ai_test_provider,
            ai::ai_complete,
            ai::ai_complete_stream,
            ai::ai_cancel_stream,
            clipboard::read_clipboard_text,
            deb_updater::get_linux_package_kind,
            deb_updater::install_linux_deb_update,
        ])
        .build(context)
        .expect("error while building Nokuo Tauri shell");

    app.run(|app_handle, event| {
        if let RunEvent::ExitRequested { api, code, .. } = event {
            let state = app_handle.state::<CriticalOperationState>();
            if should_prevent_exit_request(state.is_active(), code) {
                api.prevent_exit();
                let _ = app_handle.emit(
                    "critical-operation-blocked",
                    serde_json::json!({
                        "action": "quit",
                        "reason": state.reason(),
                    }),
                );
            }
        }
    });
}
