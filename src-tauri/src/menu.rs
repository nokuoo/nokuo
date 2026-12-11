use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Emitter, Manager,
};

use crate::CriticalOperationState;

const APP_LOCALE_KEY: &str = "nokuo-language";

#[derive(Clone, Copy)]
pub struct NativeMenuTexts {
    pub app_name: &'static str,
    pub lock_vault: &'static str,
    pub switch_vault: &'static str,
    pub hide: &'static str,
    pub hide_others: &'static str,
    pub show_all: &'static str,
    pub quit: &'static str,
    pub close_window: &'static str,
    pub file: &'static str,
    pub edit: &'static str,
    pub view: &'static str,
    pub reload: &'static str,
    pub force_reload: &'static str,
    pub toggle_devtools: &'static str,
    pub reset_zoom: &'static str,
    pub zoom_in: &'static str,
    pub zoom_out: &'static str,
    pub fullscreen: &'static str,
    pub tray_show: &'static str,
    pub tray_hide: &'static str,
    pub tray_quit: &'static str,
}

pub fn localized_texts(app: &AppHandle) -> NativeMenuTexts {
    let locale = crate::storage::store_get_value(app.clone(), APP_LOCALE_KEY.to_string())
        .ok()
        .flatten()
        .and_then(|value| value.as_str().map(|text| text.to_string()))
        .or_else(|| std::env::var("LANG").ok())
        .unwrap_or_default();

    let is_english = locale.starts_with("en");

    if is_english {
        NativeMenuTexts {
            app_name: "Nokuo",
            lock_vault: "Lock Vault",
            switch_vault: "Switch Vault",
            hide: "Hide",
            hide_others: "Hide Others",
            show_all: "Show All",
            quit: "Quit",
            close_window: "Close Window",
            file: "File",
            edit: "Edit",
            view: "View",
            reload: "Reload",
            force_reload: "Force Reload",
            toggle_devtools: "Developer Tools",
            reset_zoom: "Reset Zoom",
            zoom_in: "Zoom In",
            zoom_out: "Zoom Out",
            fullscreen: "Fullscreen",
            tray_show: "Show Window",
            tray_hide: "Hide to Tray",
            tray_quit: "Quit",
        }
    } else {
        NativeMenuTexts {
            app_name: "Nokuo",
            lock_vault: "锁定 Vault",
            switch_vault: "切换 Vault",
            hide: "隐藏",
            hide_others: "隐藏其他",
            show_all: "显示全部",
            quit: "退出",
            close_window: "关闭窗口",
            file: "文件",
            edit: "编辑",
            view: "视图",
            reload: "刷新",
            force_reload: "强制刷新",
            toggle_devtools: "开发者工具",
            reset_zoom: "重置缩放",
            zoom_in: "放大",
            zoom_out: "缩小",
            fullscreen: "全屏",
            tray_show: "显示窗口",
            tray_hide: "隐藏到托盘",
            tray_quit: "退出",
        }
    }
}

fn block_if_critical_operation(app: &AppHandle, action: &str) -> bool {
    let state = app.state::<CriticalOperationState>();
    if !state.is_active() {
        return false;
    }

    let _ = app.emit(
        "critical-operation-blocked",
        serde_json::json!({
            "action": action,
            "reason": state.reason(),
        }),
    );
    true
}

fn emit_lock_vault(app: &AppHandle) {
    if block_if_critical_operation(app, "lock-vault") {
        return;
    }
    let _ = app.emit("lock-vault", ());
}

fn emit_switch_vault(app: &AppHandle) {
    if block_if_critical_operation(app, "switch-vault") {
        return;
    }
    let _ = app.emit("switch-vault", ());
}

pub fn run_menu_command(app: &AppHandle, command: &str) {
    match command {
        "lock-vault" => emit_lock_vault(app),
        "switch-vault" => emit_switch_vault(app),
        "hide" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.hide();
            }
        }
        "hide-others" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.hide();
            }
        }
        "show-all" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
        "quit" => {
            if !block_if_critical_operation(app, "quit") {
                app.exit(0);
            }
        }
        "close-window" => {
            if block_if_critical_operation(app, "close-window") {
                return;
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.close();
            }
        }
        "minimize-window" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.minimize();
            }
        }
        "toggle-maximize-window" => {
            if let Some(window) = app.get_webview_window("main") {
                if window.is_maximized().unwrap_or(false) {
                    let _ = window.unmaximize();
                } else {
                    let _ = window.maximize();
                }
            }
        }
        "reload" => {
            if block_if_critical_operation(app, "reload") {
                return;
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("window.location.reload()");
            }
        }
        "force-reload" => {
            if block_if_critical_operation(app, "force-reload") {
                return;
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("window.location.reload()");
            }
        }
        "toggle-devtools" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.open_devtools();
            }
        }
        "reset-zoom" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("document.documentElement.style.zoom = '1'");
            }
        }
        "zoom-in" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("let z = parseFloat(document.documentElement.style.zoom || '1'); document.documentElement.style.zoom = (z + 0.1).toFixed(2)");
            }
        }
        "zoom-out" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("let z = parseFloat(document.documentElement.style.zoom || '1'); document.documentElement.style.zoom = (z - 0.1).toFixed(2)");
            }
        }
        "fullscreen" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_fullscreen(!window.is_fullscreen().unwrap_or(false));
            }
        }
        "undo" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("document.execCommand('undo')");
            }
        }
        "redo" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("document.execCommand('redo')");
            }
        }
        "select-all" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("document.execCommand('selectAll')");
            }
        }
        "open-project-docs" => {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval("window.dispatchEvent(new CustomEvent('nokuo-open-project-docs'))");
            }
        }
        _ => {}
    }
}

fn create_menu(app: &AppHandle) -> Result<Menu<tauri::Wry>, tauri::Error> {
    let texts = localized_texts(app);
    let lock_item = MenuItem::with_id(app, "lock-vault", texts.lock_vault, true, Some("CmdOrCtrl+L"))?;
    let switch_item = MenuItem::with_id(app, "switch-vault", texts.switch_vault, true, None::<&str>)?;
    let hide_item = MenuItem::with_id(app, "hide", texts.hide, true, Some("CmdOrCtrl+H"))?;
    let hide_others_item = MenuItem::with_id(
        app,
        "hide-others",
        texts.hide_others,
        true,
        Some("CmdOrCtrl+Shift+H"),
    )?;
    let show_all_item = MenuItem::with_id(app, "show-all", texts.show_all, true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", texts.quit, true, Some("CmdOrCtrl+Q"))?;

    let app_menu = Submenu::with_items(
        app,
        texts.app_name,
        true,
        &[
            &lock_item,
            &switch_item,
            &hide_item,
            &hide_others_item,
            &show_all_item,
            &quit_item,
        ],
    )?;

    let close_window =
        MenuItem::with_id(app, "close-window", texts.close_window, true, Some("CmdOrCtrl+W"))?;
    let file_menu = Submenu::with_items(app, texts.file, true, &[&close_window])?;

    let edit_menu = Submenu::with_items(
        app,
        texts.edit,
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    let reload_item = MenuItem::with_id(app, "reload", texts.reload, true, Some("CmdOrCtrl+R"))?;
    let force_reload_item = MenuItem::with_id(
        app,
        "force-reload",
        texts.force_reload,
        true,
        Some("CmdOrCtrl+Shift+R"),
    )?;
    let toggle_devtools_item = MenuItem::with_id(
        app,
        "toggle-devtools",
        texts.toggle_devtools,
        true,
        Some("CmdOrCtrl+Shift+I"),
    )?;
    let reset_zoom_item =
        MenuItem::with_id(app, "reset-zoom", texts.reset_zoom, true, Some("CmdOrCtrl+0"))?;
    let zoom_in_item = MenuItem::with_id(app, "zoom-in", texts.zoom_in, true, Some("CmdOrCtrl+="))?;
    let zoom_out_item = MenuItem::with_id(app, "zoom-out", texts.zoom_out, true, Some("CmdOrCtrl+-"))?;
    let fullscreen_item = MenuItem::with_id(app, "fullscreen", texts.fullscreen, true, Some("F11"))?;
    let view_menu = Submenu::with_items(
        app,
        texts.view,
        true,
        &[
            &reload_item,
            &force_reload_item,
            &toggle_devtools_item,
            &reset_zoom_item,
            &zoom_in_item,
            &zoom_out_item,
            &fullscreen_item,
        ],
    )?;

    Menu::with_items(app, &[&app_menu, &file_menu, &edit_menu, &view_menu])
}

pub fn refresh_menu(app: &AppHandle) -> Result<(), tauri::Error> {
    let menu = create_menu(app)?;
    app.set_menu(menu).map(|_| ())
}

pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let app_handle = app.handle().clone();
    refresh_menu(&app_handle)?;

    let handle = app_handle.clone();
    app.on_menu_event(move |_app, event| match event.id().as_ref() {
        command => run_menu_command(&handle, command),
    });

    Ok(())
}

#[tauri::command]
pub fn run_app_command(app: AppHandle, command: String) -> Result<(), String> {
    run_menu_command(&app, &command);
    Ok(())
}

#[tauri::command]
pub fn set_menu_bar_visible(app: AppHandle, visible: bool) -> Result<(), String> {
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    let Some(window) = app.get_webview_window("main") else {
        return Err("main window not found".to_string());
    };

    #[cfg(any(target_os = "windows", target_os = "linux"))]
    {
        if visible {
            window.show_menu().map_err(|err| err.to_string())?;
        } else {
            window.hide_menu().map_err(|err| err.to_string())?;
        }
    }

    #[cfg(target_os = "macos")]
    {
        let _ = app;
        let _ = visible;
    }

    Ok(())
}
