use tauri::{Runtime, WebviewWindow};
use window_vibrancy::{apply_vibrancy, NSVisualEffectMaterial};

pub fn apply_main_window_style<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    let _ = apply_vibrancy(window, NSVisualEffectMaterial::Sidebar, None, Some(12.0));
    Ok(())
}
