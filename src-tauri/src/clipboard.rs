use std::process::Command;

const MAX_CLIPBOARD_BYTES: usize = 65_536;

fn normalize_clipboard_output(bytes: &[u8]) -> Option<String> {
    if bytes.is_empty() || bytes.len() > MAX_CLIPBOARD_BYTES {
        return None;
    }
    let text = String::from_utf8_lossy(bytes);
    if text.trim().is_empty() {
        return None;
    }
    Some(text.into_owned())
}

#[cfg(target_os = "macos")]
fn read_os_clipboard() -> Result<Option<String>, String> {
    let output = Command::new("/usr/bin/pbpaste")
        .env("LANG", "en_US.UTF-8")
        .output()
        .map_err(|err| format!("Failed to invoke pbpaste: {err}"))?;
    if !output.status.success() {
        return Ok(None);
    }
    Ok(normalize_clipboard_output(&output.stdout))
}

#[cfg(target_os = "windows")]
fn read_os_clipboard() -> Result<Option<String>, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", "Get-Clipboard -Raw"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|err| format!("Failed to read Windows clipboard: {err}"))?;
    if !output.status.success() {
        return Ok(None);
    }
    Ok(normalize_clipboard_output(&output.stdout))
}

#[cfg(all(unix, not(target_os = "macos")))]
fn read_os_clipboard() -> Result<Option<String>, String> {
    let candidates: &[(&str, &[&str])] = &[
        ("wl-paste", &["--no-newline"]),
        ("xclip", &["-o", "-selection", "clipboard"]),
        ("xsel", &["-ob"]),
    ];
    for (bin, args) in candidates {
        if let Ok(output) = Command::new(bin).args(*args).output() {
            if output.status.success() {
                return Ok(normalize_clipboard_output(&output.stdout));
            }
        }
    }
    Ok(None)
}

#[tauri::command]
pub async fn read_clipboard_text() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(read_os_clipboard)
        .await
        .map_err(|err| format!("Clipboard task failed: {err}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_blank_and_oversized_clipboard_payloads() {
        assert_eq!(normalize_clipboard_output(b""), None);
        assert_eq!(normalize_clipboard_output(b"   \n\t "), None);
        let too_large = vec![b'a'; MAX_CLIPBOARD_BYTES + 1];
        assert_eq!(normalize_clipboard_output(&too_large), None);
        assert_eq!(
            normalize_clipboard_output("mysql://root:pass@127.0.0.1:3306/app".as_bytes()),
            Some("mysql://root:pass@127.0.0.1:3306/app".to_string())
        );
    }
}
