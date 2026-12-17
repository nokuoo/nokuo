#[tauri::command]
pub fn get_linux_package_kind() -> &'static str {
    #[cfg(target_os = "linux")]
    {
        if std::env::var_os("APPIMAGE").is_some() {
            return "appimage";
        }
        let output = std::process::Command::new("dpkg-query")
            .args(["-W", "-f=${Status}", "nokuo"])
            .output();
        if let Ok(out) = output {
            if out.status.success() {
                let status = String::from_utf8_lossy(&out.stdout);
                if status.contains("install ok installed") {
                    return "deb";
                }
            }
        }
        "other"
    }

    #[cfg(not(target_os = "linux"))]
    {
        "other"
    }
}

#[cfg(target_os = "linux")]
fn validate_version_tag(version: &str) -> Result<&str, String> {
    let trimmed = version.trim();
    if trimmed.is_empty()
        || trimmed.len() > 64
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
    {
        return Err("无效的版本号格式".to_string());
    }
    Ok(trimmed)
}

#[cfg(target_os = "linux")]
fn linux_deb_arch() -> Result<&'static str, String> {
    match std::env::consts::ARCH {
        "x86_64" => Ok("amd64"),
        "aarch64" => Ok("arm64"),
        other => Err(format!("暂不支持该 Linux 架构的 .deb 自动更新: {other}")),
    }
}

#[tauri::command]
pub async fn install_linux_deb_update(
    app: tauri::AppHandle,
    version: String,
) -> Result<(), String> {
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (app, version);
        return Err("仅支持在 Linux 环境下安装 .deb 更新".to_string());
    }

    #[cfg(target_os = "linux")]
    {
        use std::io::Write;
        use std::time::Duration;
        use tauri::Emitter;

        let clean_version = validate_version_tag(&version)?;
        let deb_arch = linux_deb_arch()?;
        let download_url = format!(
            "https://github.com/nokuoo/nokuo/releases/download/v{clean_version}/Nokuo_{clean_version}_{deb_arch}.deb"
        );

        if rustls::crypto::CryptoProvider::get_default().is_none() {
            let _ = rustls::crypto::ring::default_provider().install_default();
        }

        let client = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(15))
            .timeout(Duration::from_secs(300))
            .build()
            .map_err(|e| format!("初始化下载客户端失败: {e}"))?;

        let mut response = client
            .get(&download_url)
            .header("User-Agent", "Nokuo-Updater")
            .send()
            .await
            .map_err(|e| format!("下载 .deb 更新包失败: {e}"))?;

        if !response.status().is_success() {
            return Err(format!(
                "下载 .deb 更新包失败（HTTP {}）",
                response.status().as_u16()
            ));
        }

        let total_len = response.content_length().unwrap_or(0);
        let _ = app.emit(
            "deb-update-progress",
            serde_json::json!({
                "event": "Started",
                "data": { "contentLength": total_len }
            }),
        );

        let deb_path = std::env::temp_dir().join(format!(
            "nokuo-update-{clean_version}-{}.deb",
            std::process::id()
        ));
        let mut file = std::fs::File::create(&deb_path)
            .map_err(|e| format!("创建临时安装包失败: {e}"))?;

        let mut verified_magic = false;
        let mut header_buf = Vec::with_capacity(8);

        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|e| {
                let _ = std::fs::remove_file(&deb_path);
                format!("读取更新包数据失败: {e}")
            })?
        {
            if !verified_magic {
                header_buf.extend_from_slice(&chunk[..chunk.len().min(8 - header_buf.len())]);
                if header_buf.len() == 8 {
                    if header_buf.as_slice() != b"!<arch>\n" {
                        drop(file);
                        let _ = std::fs::remove_file(&deb_path);
                        return Err("下载的文件不是有效的 .deb 安装包".to_string());
                    }
                    verified_magic = true;
                }
            }

            file.write_all(&chunk).map_err(|e| {
                let _ = std::fs::remove_file(&deb_path);
                format!("写入临时安装包失败: {e}")
            })?;

            let _ = app.emit(
                "deb-update-progress",
                serde_json::json!({
                    "event": "Progress",
                    "data": { "chunkLength": chunk.len() }
                }),
            );
        }

        if !verified_magic {
            drop(file);
            let _ = std::fs::remove_file(&deb_path);
            return Err("下载的 .deb 安装包不完整".to_string());
        }

        file.flush().map_err(|e| {
            let _ = std::fs::remove_file(&deb_path);
            format!("刷新安装包缓存失败: {e}")
        })?;
        drop(file);

        let _ = app.emit(
            "deb-update-progress",
            serde_json::json!({ "event": "Finished" }),
        );

        let install_output = tokio::process::Command::new("pkexec")
            .arg("/bin/sh")
            .arg("-c")
            .arg("if command -v apt-get >/dev/null 2>&1; then DEBIAN_FRONTEND=noninteractive apt-get install -y \"$1\" || dpkg -i \"$1\"; else dpkg -i \"$1\"; fi")
            .arg("_")
            .arg(&deb_path)
            .output()
            .await;

        let _ = std::fs::remove_file(&deb_path);

        let output = install_output.map_err(|e| {
            format!("无法启动提权安装程序 (pkexec): {e}")
        })?;

        if !output.status.success() {
            let code = output.status.code().unwrap_or(-1);
            if code == 126 || code == 127 {
                return Err("已取消管理员授权，未安装更新。".to_string());
            }
            let stderr = String::from_utf8_lossy(&output.stderr);
            let stdout = String::from_utf8_lossy(&output.stdout);
            let detail = if !stderr.trim().is_empty() {
                stderr.trim()
            } else {
                stdout.trim()
            };
            return Err(if detail.is_empty() {
                format!("安装 .deb 失败（退出码 {code}）")
            } else {
                format!("安装 .deb 失败: {detail}")
            });
        }

        Ok(())
    }
}
