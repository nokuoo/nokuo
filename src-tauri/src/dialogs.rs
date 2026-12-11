use std::{
    collections::HashSet,
    env,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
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

/// A credential file discovered during a system directory scan.
/// Only metadata is returned — content is read on explicit request.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundCredentialFile {
    pub path: String,
    pub name: String,
    pub group: String,
    pub hint_type: String,
    pub size_bytes: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanCommonDirsResult {
    pub scanned_groups: Vec<String>,
    pub files: Vec<FoundCredentialFile>,
    pub errors: Vec<String>,
}

/// 最近一次扫描发现的文件路径。`read_credential_file` 只允许读取这些路径，
/// 避免该命令被当成本地任意文件读取接口使用。
#[derive(Default)]
pub struct ScannedPaths {
    inner: Mutex<HashSet<String>>,
}

impl ScannedPaths {
    fn replace(&self, paths: HashSet<String>) {
        if let Ok(mut guard) = self.inner.lock() {
            *guard = paths;
        }
    }

    fn contains(&self, path: &str) -> bool {
        self.inner
            .lock()
            .map(|guard| guard.contains(path))
            .unwrap_or(false)
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadCredentialFileResult {
    pub name: String,
    pub content: String,
}

/// `~/.ssh/config` 里的一个主机块。只包含主机连接信息，不包含任何密钥内容。
#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SshConfigEntry {
    pub alias: String,
    pub host_name: String,
    pub user: Option<String>,
    pub port: Option<u16>,
    /// `IdentityFile` 展开成绝对路径
    pub identity_file: Option<String>,
}

#[derive(Default)]
struct SshBlock {
    alias: String,
    host_name: String,
    user: Option<String>,
    port: Option<u16>,
    identity_file: Option<String>,
    /// 由 `Match originalhost ...` 推导出来的块，只有带 IdentityFile 时才有意义
    from_match: bool,
}

impl SshBlock {
    fn finish(self) -> Option<SshConfigEntry> {
        if self.alias.contains('*') || self.alias.contains('?') {
            return None;
        }
        if self.from_match && self.identity_file.is_none() {
            return None;
        }
        // `Host example.com` 不写 HostName 时，ssh 就用 Host 的值作为主机名
        let host_name = if self.host_name.is_empty() {
            self.alias.clone()
        } else {
            self.host_name
        };
        if self.alias.is_empty() || host_name.is_empty() {
            return None;
        }
        Some(SshConfigEntry {
            alias: self.alias,
            host_name,
            user: self.user,
            port: self.port,
            identity_file: self.identity_file,
        })
    }
}

/// 从 `Match originalhost X user git` 这类条件里取出主机名和用户名。
/// 只接受字面量主机名，带通配符的条件直接忽略。
fn parse_match_host(value: &str) -> Option<(String, Option<String>)> {
    let tokens: Vec<&str> = value.split_whitespace().collect();
    let mut host: Option<String> = None;
    let mut user: Option<String> = None;

    let mut index = 0;
    while index + 1 < tokens.len() {
        let key = tokens[index].to_ascii_lowercase();
        let val = tokens[index + 1];
        match key.as_str() {
            "originalhost" | "host" => {
                if val.contains('*') || val.contains('?') {
                    return None;
                }
                host = Some(val.to_string());
            }
            "user" => user = Some(val.to_string()),
            _ => {}
        }
        index += 2;
    }

    host.map(|host| (host, user))
}

fn expand_ssh_path(value: &str, home: &Path) -> String {
    let trimmed = value.trim().trim_matches('"');
    // OpenSSH 的 %d 表示用户主目录
    for prefix in ["~/", "%d/", "%d\\"] {
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            return home.join(rest.replace('\\', "/")).to_string_lossy().to_string();
        }
    }
    trimmed.to_string()
}

fn parse_ssh_config(content: &str, home: &Path) -> Vec<SshConfigEntry> {
    let mut entries = Vec::new();
    let mut block = SshBlock::default();

    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let (key, value) = match line.split_once(|c: char| c.is_whitespace() || c == '=') {
            Some((key, value)) => (
                key.trim().to_ascii_lowercase(),
                value.trim().trim_start_matches('=').trim(),
            ),
            None => continue,
        };

        match key.as_str() {
            "host" => {
                if let Some(finished) = block.finish() {
                    entries.push(finished);
                }
                block = SshBlock::default();
                block.alias = value.split_whitespace().next().unwrap_or("").to_string();
            }
            "match" => {
                if let Some(finished) = block.finish() {
                    entries.push(finished);
                }
                block = SshBlock::default();
                // `Match originalhost fn.example.com user git` + IdentityFile
                // 实际就是「这个主机的 git 用户用这把私钥」，可以安全地挂到主机上
                if let Some((host, user)) = parse_match_host(value) {
                    block.alias = host.clone();
                    block.host_name = host;
                    block.user = user;
                    block.from_match = true;
                }
            }
            "hostname" => block.host_name = value.to_string(),
            "user" => block.user = Some(value.to_string()),
            "port" => block.port = value.parse().ok(),
            "identityfile" => block.identity_file = Some(expand_ssh_path(value, home)),
            _ => {}
        }
    }

    if let Some(finished) = block.finish() {
        entries.push(finished);
    }

    entries
}

/// 读取并解析 `~/.ssh/config`。返回主机别名、HostName、User、Port 和私钥路径，
/// 用于给扫描到的私钥补全连接信息。文件不存在时返回空数组。
#[tauri::command]
pub fn read_ssh_config() -> Vec<SshConfigEntry> {
    let home = match env::var("HOME") {
        Ok(home) => PathBuf::from(home),
        Err(_) => return Vec::new(),
    };
    let path = home.join(".ssh").join("config");
    match fs::read_to_string(&path) {
        Ok(content) => parse_ssh_config(&content, &home),
        Err(_) => Vec::new(),
    }
}

/// `~/.ssh` 下除已知的非私钥文件外，其余文件都按私钥处理。
/// 私钥文件名并不总是 `id_*`（例如 `home220`、`korea_server`、`*.pem`），
/// 因此这里用排除法而不是白名单，避免漏掉真实密钥。
fn is_ssh_non_secret(name: &str) -> bool {
    name.ends_with(".pub")
        || name.starts_with("known_hosts")
        || name.starts_with("authorized_keys")
        || name.starts_with("config")
        || name == "rc"
        || name.ends_with(".bak")
        || name.ends_with(".old")
        || name.contains(".bak.")
}

/// Heuristic: classify a file by its name/path into a credential hint type.
/// An empty string means "not a credential file we should surface".
fn classify_credential_file(path: &Path, group: &str) -> String {
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    if group.contains(".ssh") {
        return if is_ssh_non_secret(&name) {
            String::new()
        } else {
            "ssh-key".to_string()
        };
    }

    // AWS
    if group.contains(".aws") {
        if name == "credentials" {
            return "aws-credentials".to_string();
        }
        if name == "config" {
            return "aws-config".to_string();
        }
        return String::new();
    }

    // Kubernetes
    if group.contains(".kube") {
        if name == "config" {
            return "kube-config".to_string();
        }
        return String::new();
    }

    // Docker
    if group.contains(".docker") {
        if name == "config.json" {
            return "docker-config".to_string();
        }
        return String::new();
    }

    // ~/.config: only well-known tool credential files, otherwise this
    // directory would surface hundreds of unrelated desktop-app files.
    if group.contains(".config") {
        let path_text = path.to_string_lossy().to_ascii_lowercase();
        if path_text.contains("/gh/hosts.yml") {
            return "github-hosts".to_string();
        }
        if path_text.contains("/gcloud/application_default_credentials.json") {
            return "service-account-json".to_string();
        }
        if path_text.contains("/gcloud/credentials.db") {
            return "service-account-json".to_string();
        }
    }

    // Generic by filename/extension
    if name == ".env" || name.starts_with(".env.") || name.ends_with(".env") {
        return "env-file".to_string();
    }
    if ext == "pem" || ext == "key" {
        return "ssh-key".to_string();
    }
    if name == "credentials.json" || name == "service-account.json" || name.contains("service_account") {
        return "service-account-json".to_string();
    }
    if ext == "env" {
        return "env-file".to_string();
    }

    String::new()
}

/// Whether a file at `path` is worth surfacing as a candidate credential.
fn is_candidate(path: &Path, group: &str) -> bool {
    // Limit by size — skip files larger than 1 MiB (credentials are small)
    if let Ok(meta) = fs::metadata(path) {
        if meta.len() > 1024 * 1024 {
            return false;
        }
    }

    !classify_credential_file(path, group).is_empty()
}

fn scan_directory(root: &Path, max_depth: usize, group: &str, files: &mut Vec<FoundCredentialFile>, _errors: &mut Vec<String>) {
    if !root.exists() {
        return;
    }
    for entry in WalkDir::new(root)
        .max_depth(max_depth)
        .follow_links(false)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        if !entry.file_type().is_file() {
            continue;
        }
        let path = entry.path();
        if !is_candidate(path, group) {
            continue;
        }
        let hint_type = classify_credential_file(path, group);
        if hint_type.is_empty() {
            continue;
        }
        let size_bytes = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
        files.push(FoundCredentialFile {
            path: path.to_string_lossy().to_string(),
            name: path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_string(),
            group: group.to_string(),
            hint_type,
            size_bytes,
        });
    }
}

/// Scan common system credential directories for candidate files.
/// Returns metadata only; call `read_credential_file` to read content.
#[tauri::command]
pub fn scan_common_dirs(state: tauri::State<'_, ScannedPaths>) -> ScanCommonDirsResult {
    let home = match env::var("HOME") {
        Ok(h) => PathBuf::from(h),
        Err(_) => {
            return ScanCommonDirsResult {
                scanned_groups: vec![],
                files: vec![],
                errors: vec!["HOME is not set".to_string()],
            }
        }
    };

    let targets: Vec<(&str, PathBuf, usize)> = vec![
        ("~/.ssh", home.join(".ssh"), 1),
        ("~/.aws", home.join(".aws"), 1),
        ("~/.kube", home.join(".kube"), 1),
        ("~/.config", home.join(".config"), 2),
        ("~/.docker", home.join(".docker"), 1),
        ("~/", home.clone(), 1), // shallow: only direct .env files
    ];

    let mut files = Vec::new();
    let mut errors = Vec::new();
    let mut scanned_groups = Vec::new();

    for (group, dir, depth) in targets {
        if dir.exists() {
            scanned_groups.push(group.to_string());
            scan_directory(&dir, depth, group, &mut files, &mut errors);
        }
    }

    state.replace(files.iter().map(|file| file.path.clone()).collect());

    ScanCommonDirsResult {
        scanned_groups,
        files,
        errors,
    }
}

/// Read a single credential file's content. Called on explicit user request.
/// Only paths returned by the most recent `scan_common_dirs` are readable.
#[tauri::command]
pub fn read_credential_file(
    path: String,
    state: tauri::State<'_, ScannedPaths>,
) -> Result<ReadCredentialFileResult, String> {
    if !state.contains(&path) {
        return Err("File was not part of the last scan".to_string());
    }
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err("File not found".to_string());
    }
    // Enforce size cap to avoid reading huge files
    if let Ok(meta) = fs::metadata(&p) {
        if meta.len() > 1024 * 1024 {
            return Err("File is too large to import".to_string());
        }
    }
    let content = fs::read_to_string(&p).map_err(|err| err.to_string())?;
    Ok(ReadCredentialFileResult {
        name: p
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string(),
        content: normalize_newlines(content),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_ssh_private_keys_and_ignores_public_keys() {
        for name in ["id_ed25519", "id_rsa", "home220", "korea_server", "amazon.pem"] {
            let path = format!("/Users/j/.ssh/{name}");
            assert_eq!(
                classify_credential_file(Path::new(&path), "~/.ssh"),
                "ssh-key",
                "{name} should be treated as a private key"
            );
        }
        for name in [
            "id_rsa.pub",
            "korea_server.pub",
            "known_hosts",
            "known_hosts.old",
            "authorized_keys",
            "config",
            "config.bak",
            "config.bak.codex-proxy-20260908",
        ] {
            let path = format!("/Users/j/.ssh/{name}");
            assert!(
                classify_credential_file(Path::new(&path), "~/.ssh").is_empty(),
                "{name} should not be surfaced"
            );
        }
    }

    #[test]
    fn classifies_aws_and_kube_well_known_files() {
        assert_eq!(
            classify_credential_file(Path::new("/Users/j/.aws/credentials"), "~/.aws"),
            "aws-credentials"
        );
        assert_eq!(
            classify_credential_file(Path::new("/Users/j/.aws/config"), "~/.aws"),
            "aws-config"
        );
        assert!(classify_credential_file(Path::new("/Users/j/.aws/cli/cache/x.json"), "~/.aws").is_empty());
        assert_eq!(
            classify_credential_file(Path::new("/Users/j/.kube/config"), "~/.kube"),
            "kube-config"
        );
    }

    #[test]
    fn config_folder_only_surfaces_known_tools() {
        assert_eq!(
            classify_credential_file(Path::new("/Users/j/.config/gh/hosts.yml"), "~/.config"),
            "github-hosts"
        );
        assert_eq!(
            classify_credential_file(
                Path::new("/Users/j/.config/gcloud/application_default_credentials.json"),
                "~/.config"
            ),
            "service-account-json"
        );
        // 无关的桌面应用配置不应该出现在扫描结果里
        assert!(classify_credential_file(
            Path::new("/Users/j/.config/Code/User/settings.json"),
            "~/.config"
        )
        .is_empty());
        assert!(classify_credential_file(
            Path::new("/Users/j/.config/nokuo/preferences.json"),
            "~/.config"
        )
        .is_empty());
    }

    #[test]
    fn classifies_env_files_and_service_accounts() {
        assert_eq!(classify_credential_file(Path::new("/Users/j/proj/.env"), "~/"), "env-file");
        assert_eq!(classify_credential_file(Path::new("/Users/j/proj/.env.local"), "~/"), "env-file");
        assert_eq!(
            classify_credential_file(Path::new("/Users/j/proj/credentials.json"), "~/"),
            "service-account-json"
        );
        assert_eq!(
            classify_credential_file(Path::new("/Users/j/proj/gcp_service_account.json"), "~/"),
            "service-account-json"
        );
        assert!(classify_credential_file(Path::new("/Users/j/proj/package.json"), "~/").is_empty());
        assert!(classify_credential_file(Path::new("/Users/j/proj/README.md"), "~/").is_empty());
    }

    #[test]
    fn parses_ssh_config_host_blocks() {
        let content = r#"
# 注释行应被忽略
Host prod
  HostName 192.168.31.23
  User root
  Port 2222
  IdentityFile ~/.ssh/id_ed25519_1921683123

Host db-internal
  HostName db.internal
  User deploy
  IdentityFile="%d/.ssh/nokuo.pem"

Host *
  ServerAliveInterval 60
"#;
        let home = Path::new("/Users/j");
        let entries = parse_ssh_config(content, home);

        assert_eq!(entries.len(), 2);

        assert_eq!(
            entries[0],
            SshConfigEntry {
                alias: "prod".to_string(),
                host_name: "192.168.31.23".to_string(),
                user: Some("root".to_string()),
                port: Some(2222),
                identity_file: Some("/Users/j/.ssh/id_ed25519_1921683123".to_string()),
            }
        );

        // `IdentityFile="%d/..."` 这种带引号和 %d 的写法也要能吃下
        assert_eq!(
            entries[1],
            SshConfigEntry {
                alias: "db-internal".to_string(),
                host_name: "db.internal".to_string(),
                user: Some("deploy".to_string()),
                port: None,
                identity_file: Some("/Users/j/.ssh/nokuo.pem".to_string()),
            }
        );
    }

    #[test]
    fn falls_back_to_host_value_when_hostname_is_missing() {
        let content = "Host example.com\n  User deploy\n";
        let entries = parse_ssh_config(content, Path::new("/Users/j"));

        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].host_name, "example.com");
    }

    #[test]
    fn keeps_identity_files_declared_inside_match_blocks() {
        let content = r#"
Match originalhost fn.example.com user git
  Port 222
  IdentityFile ~/.ssh/id_ed25519_git

Match exec "test -f /tmp/flag"
  IdentityFile ~/.ssh/ignored
"#;
        let entries = parse_ssh_config(content, Path::new("/Users/j"));

        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].host_name, "fn.example.com");
        assert_eq!(entries[0].user, Some("git".to_string()));
        assert_eq!(entries[0].port, Some(222));
        assert_eq!(
            entries[0].identity_file,
            Some("/Users/j/.ssh/id_ed25519_git".to_string())
        );
    }
}
