use std::{
    collections::HashMap,
    fs, io,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};

use russh::{
    client::{self, Handler},
    keys::{decode_secret_key, ssh_key::HashAlg, PrivateKeyWithHashAlg, PublicKeyOrCertificate},
    ChannelMsg, Disconnect,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::{
    net::TcpStream,
    sync::{mpsc, oneshot, watch},
    time::timeout,
};
use zeroize::Zeroizing;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(20);
const HOST_KEY_CONFIRM_TIMEOUT: Duration = Duration::from_secs(120);

#[derive(Default)]
pub struct SshTerminalState {
    sessions: Mutex<HashMap<String, SessionControl>>,
    host_keys_lock: Arc<Mutex<()>>,
}

struct SessionControl {
    command_tx: mpsc::UnboundedSender<SessionCommand>,
    cancel_tx: watch::Sender<bool>,
    pending_host_trust: Arc<Mutex<Option<oneshot::Sender<bool>>>>,
}

enum SessionCommand {
    Input(Vec<u8>),
    Resize(u32, u32),
    Close,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartSshSessionRequest {
    session_id: String,
    host: String,
    port: u16,
    username: String,
    auth_type: String,
    password: Option<String>,
    private_key: Option<String>,
    private_key_passphrase: Option<String>,
    initial_cols: u32,
    initial_rows: u32,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TerminalOutputEvent {
    session_id: String,
    data: Vec<u8>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TerminalStatusEvent {
    session_id: String,
    status: &'static str,
    message: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HostKeyEvent {
    session_id: String,
    fingerprint: String,
    previous_fingerprint: Option<String>,
}

#[derive(Default, Serialize, Deserialize)]
struct KnownHostKeys {
    entries: HashMap<String, String>,
}

#[derive(Clone)]
struct SshClientHandler {
    app: AppHandle,
    session_id: String,
    host_key_id: String,
    known_hosts_path: PathBuf,
    host_keys_lock: Arc<Mutex<()>>,
    pending_host_trust: Arc<Mutex<Option<oneshot::Sender<bool>>>>,
    cancel_rx: watch::Receiver<bool>,
}

impl Handler for SshClientHandler {
    type Error = russh::Error;

    async fn check_server_key(
        &mut self,
        server_public_key: &PublicKeyOrCertificate,
    ) -> Result<bool, Self::Error> {
        let public_key = server_public_key.public_key();
        let fingerprint = public_key.fingerprint(HashAlg::Sha256).to_string();
        let previous_fingerprint = {
            let _guard = self
                .host_keys_lock
                .lock()
                .map_err(|_| io::Error::other("SSH host key store is unavailable"))?;
            read_known_host_keys(&self.known_hosts_path)
                .map_err(io::Error::other)?
                .entries
                .get(&self.host_key_id)
                .cloned()
        };

        if pinned_host_key_matches(previous_fingerprint.as_deref(), &fingerprint) {
            return Ok(true);
        }

        let (trust_tx, trust_rx) = oneshot::channel();
        {
            let mut pending = self
                .pending_host_trust
                .lock()
                .map_err(|_| io::Error::other("SSH host key confirmation is unavailable"))?;
            *pending = Some(trust_tx);
        }

        self.app
            .emit(
                "ssh-host-key-prompt",
                HostKeyEvent {
                    session_id: self.session_id.clone(),
                    fingerprint: fingerprint.clone(),
                    previous_fingerprint: previous_fingerprint.clone(),
                },
            )
            .map_err(|error| io::Error::other(error.to_string()))?;

        let mut cancel_rx = self.cancel_rx.clone();
        let accepted = tokio::select! {
            result = timeout(HOST_KEY_CONFIRM_TIMEOUT, trust_rx) => {
                matches!(result, Ok(Ok(true)))
            }
            _ = cancel_rx.changed() => false,
        };

        if !accepted {
            return Ok(false);
        }

        let _guard = self
            .host_keys_lock
            .lock()
            .map_err(|_| io::Error::other("SSH host key store is unavailable"))?;
        let mut known_keys =
            read_known_host_keys(&self.known_hosts_path).map_err(io::Error::other)?;
        let current_fingerprint = known_keys.entries.get(&self.host_key_id);
        if current_fingerprint != previous_fingerprint.as_ref()
            && current_fingerprint != Some(&fingerprint)
        {
            return Err(
                io::Error::other("SSH host key changed while awaiting confirmation").into(),
            );
        }
        known_keys
            .entries
            .insert(self.host_key_id.clone(), fingerprint);
        write_known_host_keys(&self.known_hosts_path, &known_keys).map_err(io::Error::other)?;

        Ok(true)
    }
}

#[tauri::command]
pub fn ssh_start_session(
    request: StartSshSessionRequest,
    app: AppHandle,
    state: State<'_, SshTerminalState>,
) -> Result<(), String> {
    validate_request(&request)?;

    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    let known_hosts_path = app_data_dir.join("ssh-known-hosts.json");
    let (command_tx, command_rx) = mpsc::unbounded_channel();
    let (cancel_tx, cancel_rx) = watch::channel(false);
    let pending_host_trust = Arc::new(Mutex::new(None));
    let host_keys_lock = state.host_keys_lock.clone();

    {
        let mut sessions = state
            .sessions
            .lock()
            .map_err(|_| "SSH session manager is unavailable".to_string())?;
        if sessions.contains_key(&request.session_id) {
            return Err("SSH session ID is already in use".to_string());
        }
        sessions.insert(
            request.session_id.clone(),
            SessionControl {
                command_tx,
                cancel_tx: cancel_tx.clone(),
                pending_host_trust: pending_host_trust.clone(),
            },
        );
    }

    let session_id = request.session_id.clone();
    tauri::async_runtime::spawn(async move {
        emit_status(&app, &session_id, "connecting", None);
        let status_cancel_rx = cancel_rx.clone();
        let result = run_ssh_session(
            app.clone(),
            request,
            known_hosts_path,
            host_keys_lock,
            pending_host_trust,
            cancel_rx,
            command_rx,
        )
        .await;

        if *status_cancel_rx.borrow() {
            emit_status(&app, &session_id, "disconnected", None);
        } else if let Err(message) = result {
            emit_status(&app, &session_id, "error", Some(message));
        } else {
            emit_status(&app, &session_id, "disconnected", None);
        }

        if let Ok(mut sessions) = app.state::<SshTerminalState>().sessions.lock() {
            sessions.remove(&session_id);
        }
    });

    Ok(())
}

#[tauri::command]
pub fn ssh_send_input(
    session_id: String,
    data: String,
    state: State<'_, SshTerminalState>,
) -> Result<(), String> {
    let sessions = state
        .sessions
        .lock()
        .map_err(|_| "SSH session manager is unavailable".to_string())?;
    let session = sessions
        .get(&session_id)
        .ok_or_else(|| "SSH session is not connected".to_string())?;
    session
        .command_tx
        .send(SessionCommand::Input(data.into_bytes()))
        .map_err(|_| "SSH session is closed".to_string())
}

#[tauri::command]
pub fn ssh_resize_terminal(
    session_id: String,
    cols: u32,
    rows: u32,
    state: State<'_, SshTerminalState>,
) -> Result<(), String> {
    let sessions = state
        .sessions
        .lock()
        .map_err(|_| "SSH session manager is unavailable".to_string())?;
    let session = sessions
        .get(&session_id)
        .ok_or_else(|| "SSH session is not connected".to_string())?;
    session
        .command_tx
        .send(SessionCommand::Resize(
            cols.clamp(1, 500),
            rows.clamp(1, 300),
        ))
        .map_err(|_| "SSH session is closed".to_string())
}

#[tauri::command]
pub fn ssh_confirm_host_key(
    session_id: String,
    accepted: bool,
    state: State<'_, SshTerminalState>,
) -> Result<(), String> {
    let sessions = state
        .sessions
        .lock()
        .map_err(|_| "SSH session manager is unavailable".to_string())?;
    let session = sessions
        .get(&session_id)
        .ok_or_else(|| "SSH session is no longer active".to_string())?;
    let sender = session
        .pending_host_trust
        .lock()
        .map_err(|_| "SSH host key confirmation is unavailable".to_string())?
        .take()
        .ok_or_else(|| "No SSH host key confirmation is pending".to_string())?;
    sender
        .send(accepted)
        .map_err(|_| "SSH host key confirmation has expired".to_string())
}

#[tauri::command]
pub fn ssh_close_session(
    session_id: String,
    state: State<'_, SshTerminalState>,
) -> Result<(), String> {
    let sessions = state
        .sessions
        .lock()
        .map_err(|_| "SSH session manager is unavailable".to_string())?;
    let Some(session) = sessions.get(&session_id) else {
        return Ok(());
    };
    let _ = session.cancel_tx.send(true);
    if let Ok(mut pending) = session.pending_host_trust.lock() {
        if let Some(sender) = pending.take() {
            let _ = sender.send(false);
        }
    }
    let _ = session.command_tx.send(SessionCommand::Close);
    Ok(())
}

async fn run_ssh_session(
    app: AppHandle,
    mut request: StartSshSessionRequest,
    known_hosts_path: PathBuf,
    host_keys_lock: Arc<Mutex<()>>,
    pending_host_trust: Arc<Mutex<Option<oneshot::Sender<bool>>>>,
    mut cancel_rx: watch::Receiver<bool>,
    mut command_rx: mpsc::UnboundedReceiver<SessionCommand>,
) -> Result<(), String> {
    let stream = tokio::select! {
        result = timeout(CONNECT_TIMEOUT, TcpStream::connect((request.host.as_str(), request.port))) => {
            result.map_err(|_| "SSH connection timed out".to_string())?
                .map_err(|error| format!("Could not connect to SSH server: {error}"))?
        }
        _ = cancel_rx.changed() => return Ok(()),
    };

    let handler = SshClientHandler {
        app: app.clone(),
        session_id: request.session_id.clone(),
        host_key_id: host_key_id(&request.host, request.port),
        known_hosts_path,
        host_keys_lock,
        pending_host_trust,
        cancel_rx: cancel_rx.clone(),
    };
    let config = Arc::new(client::Config {
        keepalive_interval: Some(Duration::from_secs(30)),
        keepalive_max: 3,
        nodelay: true,
        ..client::Config::default()
    });

    let mut session = tokio::select! {
        result = client::connect_stream(config, stream, handler) => {
            result.map_err(|error| {
                if *cancel_rx.borrow() {
                    "SSH connection was cancelled".to_string()
                } else {
                    format!("SSH handshake failed: {error}")
                }
            })?
        }
        _ = cancel_rx.changed() => return Ok(()),
    };

    let auth_result = match request.auth_type.as_str() {
        "password" => {
            let password = request.password.take().ok_or("SSH password is missing")?;
            tokio::select! {
                result = session.authenticate_password(&request.username, password) => {
                    result.map_err(|error| format!("SSH authentication failed: {error}"))?
                }
                _ = cancel_rx.changed() => return Ok(()),
            }
        }
        "key" => {
            let private_key = Zeroizing::new(
                request
                    .private_key
                    .take()
                    .ok_or("SSH private key is missing")?,
            );
            let home_dir = app.path().home_dir().map_err(|error| error.to_string())?;
            let key_text = Zeroizing::new(read_private_key(&private_key, &home_dir)?);
            let passphrase = request.private_key_passphrase.take().map(Zeroizing::new);
            let key_pair =
                decode_secret_key(&key_text, passphrase.as_ref().map(|value| value.as_str()))
                    .map_err(|error| format!("Could not read SSH private key: {error}"))?;
            let hash_alg = tokio::select! {
                result = session.best_supported_rsa_hash() => {
                    result.map_err(|error| format!("Could not negotiate SSH key authentication: {error}"))?
                        .flatten()
                }
                _ = cancel_rx.changed() => return Ok(()),
            };
            let private_key = PrivateKeyWithHashAlg::new(Arc::new(key_pair), hash_alg);
            tokio::select! {
                result = session.authenticate_publickey(&request.username, private_key) => {
                    result.map_err(|error| format!("SSH key authentication failed: {error}"))?
                }
                _ = cancel_rx.changed() => return Ok(()),
            }
        }
        _ => return Err("Unsupported SSH authentication method".to_string()),
    };

    if !auth_result.success() {
        return Err("SSH authentication was rejected by the server".to_string());
    }

    let mut channel = tokio::select! {
        result = session.channel_open_session() => {
            result.map_err(|error| format!("Could not open SSH terminal: {error}"))?
        }
        _ = cancel_rx.changed() => return Ok(()),
    };
    tokio::select! {
        result = channel.request_pty(
            true,
            "xterm-256color",
            request.initial_cols.clamp(1, 500),
            request.initial_rows.clamp(1, 300),
            0,
            0,
            &[],
        ) => {
            result.map_err(|error| format!("Could not request SSH terminal: {error}"))?;
        }
        _ = cancel_rx.changed() => return Ok(()),
    }
    tokio::select! {
        result = channel.request_shell(true) => {
            result.map_err(|error| format!("Could not start remote shell: {error}"))?;
        }
        _ = cancel_rx.changed() => return Ok(()),
    }
    emit_status(&app, &request.session_id, "connected", None);

    loop {
        tokio::select! {
            message = channel.wait() => {
                match message {
                    Some(ChannelMsg::Data { data }) | Some(ChannelMsg::ExtendedData { data, .. }) => {
                        let _ = app.emit("ssh-terminal-output", TerminalOutputEvent {
                            session_id: request.session_id.clone(),
                            data: data.to_vec(),
                        });
                    }
                    Some(ChannelMsg::ExitStatus { exit_status }) => {
                        emit_status(&app, &request.session_id, "disconnected", Some(format!("Remote shell exited ({exit_status})")));
                        break;
                    }
                    Some(ChannelMsg::ExitSignal { signal_name, .. }) => {
                        emit_status(&app, &request.session_id, "disconnected", Some(format!("Remote shell exited ({signal_name:?})")));
                        break;
                    }
                    Some(ChannelMsg::Close) | Some(ChannelMsg::Eof) | None => break,
                    _ => {}
                }
            }
            command = command_rx.recv() => {
                match command {
                    Some(SessionCommand::Input(data)) => {
                        channel.data_bytes(data).await
                            .map_err(|error| format!("Could not send terminal input: {error}"))?;
                    }
                    Some(SessionCommand::Resize(cols, rows)) => {
                        channel.window_change(cols, rows, 0, 0).await
                            .map_err(|error| format!("Could not resize remote terminal: {error}"))?;
                    }
                    Some(SessionCommand::Close) | None => {
                        let _ = channel.close().await;
                        break;
                    }
                }
            }
            _ = cancel_rx.changed() => {
                let _ = channel.close().await;
                break;
            }
        }
    }

    let _ = session
        .disconnect(Disconnect::ByApplication, "Terminal closed", "en-US")
        .await;
    Ok(())
}

fn validate_request(request: &StartSshSessionRequest) -> Result<(), String> {
    let valid_session_id = !request.session_id.is_empty()
        && request.session_id.len() <= 80
        && request.session_id.chars().all(|character| {
            character.is_ascii_alphanumeric() || character == '-' || character == '_'
        });
    if !valid_session_id {
        return Err("Invalid SSH session ID".to_string());
    }
    if request.host.trim().is_empty() || request.host.chars().any(char::is_control) {
        return Err("Enter a valid SSH host".to_string());
    }
    if request.port == 0 {
        return Err("SSH port must be between 1 and 65535".to_string());
    }
    if request.username.trim().is_empty() || request.username.chars().any(char::is_control) {
        return Err("Enter an SSH username".to_string());
    }
    match request.auth_type.as_str() {
        "password" if request.password.as_deref().is_none_or(str::is_empty) => {
            Err("SSH password is missing".to_string())
        }
        "key" if request.private_key.as_deref().is_none_or(str::is_empty) => {
            Err("SSH private key is missing".to_string())
        }
        "password" | "key" => Ok(()),
        _ => Err("Unsupported SSH authentication method".to_string()),
    }
}

fn read_private_key(private_key: &str, home_dir: &Path) -> Result<String, String> {
    if private_key.contains("-----BEGIN") {
        return Ok(private_key.to_string());
    }

    let path = resolve_private_key_path(private_key, home_dir);
    fs::read_to_string(&path).map_err(|error| {
        format!(
            "Could not read SSH private key file {}: {error}",
            path.display()
        )
    })
}

fn resolve_private_key_path(private_key: &str, home_dir: &Path) -> PathBuf {
    if private_key == "~" {
        home_dir.to_path_buf()
    } else if let Some(relative_path) = private_key.strip_prefix("~/") {
        home_dir.join(relative_path)
    } else {
        let path = PathBuf::from(private_key);
        if path.is_relative() {
            home_dir.join(path)
        } else {
            path
        }
    }
}

fn host_key_id(host: &str, port: u16) -> String {
    format!("{}:{port}", host.trim().to_ascii_lowercase())
}

fn pinned_host_key_matches(previous_fingerprint: Option<&str>, fingerprint: &str) -> bool {
    previous_fingerprint == Some(fingerprint)
}

fn read_known_host_keys(path: &Path) -> Result<KnownHostKeys, String> {
    match fs::read_to_string(path) {
        Ok(content) => serde_json::from_str(&content)
            .map_err(|error| format!("Could not read SSH host key store: {error}")),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(KnownHostKeys::default()),
        Err(error) => Err(format!("Could not read SSH host key store: {error}")),
    }
}

fn write_known_host_keys(path: &Path, known_keys: &KnownHostKeys) -> io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let content = serde_json::to_vec_pretty(known_keys)
        .map_err(|error| io::Error::other(error.to_string()))?;
    fs::write(path, content)
}

fn emit_status(app: &AppHandle, session_id: &str, status: &'static str, message: Option<String>) {
    let _ = app.emit(
        "ssh-terminal-status",
        TerminalStatusEvent {
            session_id: session_id.to_string(),
            status,
            message,
        },
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request() -> StartSshSessionRequest {
        StartSshSessionRequest {
            session_id: "session-123".into(),
            host: "server.example.com".into(),
            port: 22,
            username: "deploy".into(),
            auth_type: "password".into(),
            password: Some("secret".into()),
            private_key: None,
            private_key_passphrase: None,
            initial_cols: 80,
            initial_rows: 24,
        }
    }

    #[test]
    fn validates_password_and_key_requests() {
        let mut password = request();
        assert!(validate_request(&password).is_ok());

        password.password = None;
        assert!(validate_request(&password).is_err());

        let mut key = request();
        key.auth_type = "key".into();
        key.password = None;
        key.private_key = Some("~/.ssh/id_ed25519".into());
        assert!(validate_request(&key).is_ok());
    }

    #[test]
    fn rejects_invalid_host_user_and_session_id() {
        let mut invalid = request();
        invalid.host = "server\n-oProxyCommand=bad".into();
        assert!(validate_request(&invalid).is_err());

        let mut invalid = request();
        invalid.username = "deploy\nroot".into();
        assert!(validate_request(&invalid).is_err());

        let mut invalid = request();
        invalid.session_id = "../session".into();
        assert!(validate_request(&invalid).is_err());
    }

    #[test]
    fn distinguishes_host_keys_by_host_and_port() {
        assert_eq!(
            host_key_id("Server.Example.com", 22),
            "server.example.com:22"
        );
        assert_ne!(
            host_key_id("server.example.com", 22),
            host_key_id("server.example.com", 2222)
        );
    }

    #[test]
    fn accepts_only_the_previously_pinned_host_key() {
        assert!(pinned_host_key_matches(
            Some("SHA256:known"),
            "SHA256:known"
        ));
        assert!(!pinned_host_key_matches(None, "SHA256:new"));
        assert!(!pinned_host_key_matches(
            Some("SHA256:known"),
            "SHA256:changed"
        ));
    }

    #[test]
    fn reads_inline_keys_and_expands_home_paths() {
        let home = PathBuf::from("/tmp/nokuo-ssh-home");
        let inline = "-----BEGIN OPENSSH PRIVATE KEY-----\nkey\n-----END OPENSSH PRIVATE KEY-----";
        assert_eq!(read_private_key(inline, &home).unwrap(), inline);
        assert_eq!(
            resolve_private_key_path("~/.ssh/id_ed25519", &home),
            home.join(".ssh/id_ed25519")
        );
    }
}
