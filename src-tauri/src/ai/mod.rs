pub mod providers;
pub mod types;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tauri::{AppHandle, Emitter, State};
use url::Url;
use zeroize::Zeroizing;

use types::{
    AiCompleteInput, AiCompleteOutput, AiCompleteStreamInput, AiProbeInput, AiStreamEventPayload,
    ProviderKind,
};

pub struct AiHttpState {
    client: reqwest::Client,
    active_streams: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl Default for AiHttpState {
    fn default() -> Self {
        Self::new()
    }
}

impl AiHttpState {
    pub fn new() -> Self {
        if rustls::crypto::CryptoProvider::get_default().is_none() {
            let _ = rustls::crypto::ring::default_provider().install_default();
        }
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .connect_timeout(Duration::from_secs(15))
            .build()
            .expect("failed to build AI HTTP client");
        Self {
            client,
            active_streams: Mutex::new(HashMap::new()),
        }
    }
}

pub fn validate_base_url(value: &str) -> Result<String, String> {
    let raw = value.trim().trim_end_matches('/');
    if raw.is_empty() {
        return Err("Base URL cannot be empty".to_string());
    }

    let url = Url::parse(raw).map_err(|_| "Invalid Base URL format".to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("Base URL must use http or https".to_string());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("Base URL cannot contain embedded credentials".to_string());
    }
    if url.query().is_some() || url.fragment().is_some() {
        return Err("Base URL cannot contain query parameters or fragments".to_string());
    }

    let host = url
        .host_str()
        .ok_or_else(|| "Base URL is missing a hostname".to_string())?;
    let local = host == "localhost"
        || host == "127.0.0.1"
        || host == "::1"
        || host == "[::1]"
        || host.ends_with(".local");
    if url.scheme() == "http" && !local {
        return Err("Remote AI providers must use HTTPS".to_string());
    }

    Ok(raw.to_string())
}

fn prepare_key(raw: Option<String>, requires_key: bool) -> Result<Option<Zeroizing<String>>, String> {
    let key = raw
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .map(Zeroizing::new);
    if requires_key && key.is_none() {
        return Err("API Key is required for this provider".to_string());
    }
    Ok(key)
}

#[tauri::command]
pub async fn ai_list_models(
    state: State<'_, AiHttpState>,
    input: AiProbeInput,
) -> Result<Vec<String>, String> {
    let kind = ProviderKind::parse(&input.kind)?;
    let base_url = validate_base_url(&input.base_url)?;
    let api_key = prepare_key(input.api_key, input.requires_key)?;
    providers::list_models(
        &state.client,
        kind,
        &base_url,
        api_key.as_deref().map(String::as_str),
    )
    .await
}

#[tauri::command]
pub async fn ai_test_provider(
    state: State<'_, AiHttpState>,
    input: AiProbeInput,
) -> Result<String, String> {
    let kind = ProviderKind::parse(&input.kind)?;
    let base_url = validate_base_url(&input.base_url)?;
    let api_key = prepare_key(input.api_key, input.requires_key)?;
    let model = input
        .model
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    providers::probe(
        &state.client,
        kind,
        &base_url,
        api_key.as_deref().map(String::as_str),
        model,
    )
    .await
}

#[tauri::command]
pub async fn ai_complete(
    state: State<'_, AiHttpState>,
    input: AiCompleteInput,
) -> Result<AiCompleteOutput, String> {
    let kind = ProviderKind::parse(&input.kind)?;
    let base_url = validate_base_url(&input.base_url)?;
    let model = input.model.trim();
    if model.is_empty() {
        return Err("Model ID is required".to_string());
    }
    let api_key = prepare_key(input.api_key, input.requires_key)?;
    let temperature = input.temperature.unwrap_or(0.1).clamp(0.0, 1.0);
    let max_tokens = input.max_tokens.unwrap_or(2048).clamp(64, 8192);
    providers::complete(
        &state.client,
        kind,
        &base_url,
        api_key.as_deref().map(String::as_str),
        model,
        &input.system,
        &input.prompt,
        temperature,
        max_tokens,
    )
    .await
}

#[tauri::command]
pub async fn ai_complete_stream(
    app: AppHandle,
    state: State<'_, AiHttpState>,
    input: AiCompleteStreamInput,
) -> Result<AiCompleteOutput, String> {
    let stream_id = input.stream_id.trim().to_string();
    if stream_id.is_empty() {
        return Err("Stream ID is required".to_string());
    }
    let req = input.request;
    let kind = ProviderKind::parse(&req.kind)?;
    let base_url = validate_base_url(&req.base_url)?;
    let model = req.model.trim().to_string();
    if model.is_empty() {
        return Err("Model ID is required".to_string());
    }
    let api_key = prepare_key(req.api_key, req.requires_key)?;
    let temperature = req.temperature.unwrap_or(0.1).clamp(0.0, 1.0);
    let max_tokens = req.max_tokens.unwrap_or(2048).clamp(64, 8192);

    let cancel_flag = Arc::new(AtomicBool::new(false));
    if let Ok(mut guard) = state.active_streams.lock() {
        guard.insert(stream_id.clone(), Arc::clone(&cancel_flag));
    }

    let result = providers::complete_stream(
        &state.client,
        kind,
        &base_url,
        api_key.as_deref().map(String::as_str),
        &model,
        &req.system,
        &req.prompt,
        temperature,
        max_tokens,
        &cancel_flag,
        |delta| {
            let _ = app.emit(
                "ai-stream",
                AiStreamEventPayload {
                    stream_id: stream_id.clone(),
                    kind: "delta".to_string(),
                    delta: Some(delta),
                    content: None,
                    usage: None,
                    error: None,
                },
            );
        },
    )
    .await;

    if let Ok(mut guard) = state.active_streams.lock() {
        guard.remove(&stream_id);
    }

    match &result {
        Ok(output) => {
            let _ = app.emit(
                "ai-stream",
                AiStreamEventPayload {
                    stream_id,
                    kind: "done".to_string(),
                    delta: None,
                    content: Some(output.content.clone()),
                    usage: output.usage.clone(),
                    error: None,
                },
            );
        }
        Err(err) => {
            let _ = app.emit(
                "ai-stream",
                AiStreamEventPayload {
                    stream_id,
                    kind: "error".to_string(),
                    delta: None,
                    content: None,
                    usage: None,
                    error: Some(err.clone()),
                },
            );
        }
    }

    result
}

#[tauri::command]
pub fn ai_cancel_stream(state: State<'_, AiHttpState>, stream_id: String) -> Result<(), String> {
    if let Ok(guard) = state.active_streams.lock() {
        if let Some(flag) = guard.get(stream_id.trim()) {
            flag.store(true, Ordering::Relaxed);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::providers::{anthropic_url, http_error, openai_url, parse_models};
    use super::*;
    use reqwest::StatusCode;
    use serde_json::json;

    #[test]
    fn validates_base_urls() {
        assert_eq!(
            validate_base_url("https://api.openai.com/v1/").unwrap(),
            "https://api.openai.com/v1"
        );
        assert_eq!(
            validate_base_url("http://127.0.0.1:11434/v1").unwrap(),
            "http://127.0.0.1:11434/v1"
        );
        assert!(validate_base_url("http://api.openai.com/v1").is_err());
        assert!(validate_base_url("https://user:pass@api.openai.com/v1").is_err());
        assert!(validate_base_url("https://api.openai.com/v1?x=1").is_err());
    }

    #[test]
    fn formats_provider_urls_and_redacts_keys_in_errors() {
        assert_eq!(
            anthropic_url("https://api.anthropic.com/v1", "messages"),
            "https://api.anthropic.com/v1/messages"
        );
        assert_eq!(
            openai_url("https://api.deepseek.com/v1/", "chat/completions"),
            "https://api.deepseek.com/v1/chat/completions"
        );
        let msg = http_error(
            StatusCode::UNAUTHORIZED,
            "Invalid key sk-secret-1234567890",
            Some("sk-secret-1234567890"),
        );
        assert!(!msg.contains("sk-secret-1234567890"));
        assert!(msg.contains("[REDACTED]"));
    }

    #[test]
    fn parses_openai_and_ollama_models() {
        let openai = json!({ "data": [{ "id": "gpt-4o" }, { "id": "gpt-4o-mini" }] });
        assert_eq!(parse_models(&openai), vec!["gpt-4o", "gpt-4o-mini"]);

        let ollama = json!({ "models": [{ "name": "qwen2.5:7b" }, { "model": "llama3:8b" }] });
        assert_eq!(parse_models(&ollama), vec!["llama3:8b", "qwen2.5:7b"]);
    }

    #[test]
    fn initializes_http_state_with_tls_provider() {
        let state = AiHttpState::new();
        assert!(state
            .client
            .get("https://api.openai.com/v1/models")
            .build()
            .is_ok());
    }
}
