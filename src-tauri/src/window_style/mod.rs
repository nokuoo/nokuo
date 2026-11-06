use tauri::{Runtime, WebviewWindow};

#[cfg(target_os = "macos")]
mod macos;

#[cfg(target_os = "windows")]
mod windows;

pub fn apply_main_window_style<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    #[cfg(target_os = "windows")]
    {
        windows::apply_main_window_style(window)?;
    }

    #[cfg(target_os = "macos")]
    {
        macos::apply_main_window_style(window)?;
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = window;
    }

    Ok(())
}
