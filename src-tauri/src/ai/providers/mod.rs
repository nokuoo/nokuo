pub mod anthropic;
pub mod openai;

use std::sync::atomic::AtomicBool;
use reqwest::StatusCode;
use serde_json::Value;

use super::types::{AiCompleteOutput, ProviderKind};

pub fn anthropic_url(base_url: &str, path: &str) -> String {
    let trimmed = base_url.trim().trim_end_matches('/');
    let origin = trimmed.strip_suffix("/v1").unwrap_or(trimmed);
    format!("{origin}/v1/{path}")
}

pub fn openai_url(base_url: &str, path: &str) -> String {
    format!("{}/{}", base_url.trim().trim_end_matches('/'), path)
}

pub fn http_error(status: StatusCode, body: &str, api_key: Option<&str>) -> String {
    let mut body = body.trim().to_string();
    if let Some(key) = api_key {
        let trimmed = key.trim();
        if !trimmed.is_empty() {
            body = body.replace(trimmed, "[REDACTED]");
        }
    }
    if body.chars().count() > 600 {
        body = body.chars().take(600).collect::<String>();
        body.push('…');
    }

    let prefix = match status.as_u16() {
        401 | 403 => "API Key invalid or unauthorized",
        404 => "Base URL or model not found",
        429 => "Rate limited by AI provider",
        400 => "Request rejected by AI provider",
        500..=599 => "AI provider temporarily unavailable",
        _ => "AI provider request failed",
    };

    if body.is_empty() {
        format!("{prefix} (HTTP {})", status.as_u16())
    } else {
        format!("{prefix} (HTTP {}): {body}", status.as_u16())
    }
}

pub fn parse_models(value: &Value) -> Vec<String> {
    let items = value
        .get("data")
        .and_then(Value::as_array)
        .or_else(|| value.get("models").and_then(Value::as_array))
        .or_else(|| value.as_array());

    let mut models = Vec::new();
    if let Some(items) = items {
        for item in items {
            let id = if let Some(value) = item.as_str() {
                Some(value.to_string())
            } else {
                item.get("id")
                    .and_then(Value::as_str)
                    .or_else(|| item.get("name").and_then(Value::as_str))
                    .or_else(|| item.get("model").and_then(Value::as_str))
                    .map(str::to_string)
            };
            if let Some(id) = id {
                if !id.trim().is_empty() {
                    models.push(id);
                }
            }
        }
    }

    models.sort();
    models.dedup();
    models.truncate(500);
    models
}

pub async fn list_models(
    client: &reqwest::Client,
    kind: ProviderKind,
    base_url: &str,
    api_key: Option<&str>,
) -> Result<Vec<String>, String> {
    match kind {
        ProviderKind::Anthropic => anthropic::list_models(client, base_url, api_key).await,
        ProviderKind::OpenAi => openai::list_models(client, base_url, api_key).await,
    }
}

pub async fn probe(
    client: &reqwest::Client,
    kind: ProviderKind,
    base_url: &str,
    api_key: Option<&str>,
    model: Option<&str>,
) -> Result<String, String> {
    let models_result = list_models(client, kind, base_url, api_key).await;

    match models_result {
        Ok(models) if !models.is_empty() => Ok(format!("Connected ({} models found)", models.len())),
        Ok(_) => match model.filter(|value| !value.trim().is_empty()) {
            Some(model) => {
                probe_chat(client, kind, base_url, api_key, model).await?;
                Ok(format!("Connected (model {model} ready)"))
            }
            None => Ok("Connected (provider returned empty model list)".into()),
        },
        Err(models_error) => match model.filter(|value| !value.trim().is_empty()) {
            Some(model) => {
                if let Err(chat_error) = probe_chat(client, kind, base_url, api_key, model).await {
                    return Err(format!("{models_error}; model probe failed: {chat_error}"));
                }
                Ok(format!("Connected (model {model} ready)"))
            }
            None => Err(models_error),
        },
    }
}

async fn probe_chat(
    client: &reqwest::Client,
    kind: ProviderKind,
    base_url: &str,
    api_key: Option<&str>,
    model: &str,
) -> Result<(), String> {
    match kind {
        ProviderKind::Anthropic => anthropic::probe_chat(client, base_url, api_key, model).await,
        ProviderKind::OpenAi => openai::probe_chat(client, base_url, api_key, model).await,
    }
}

#[allow(clippy::too_many_arguments)]
pub async fn complete(
    client: &reqwest::Client,
    kind: ProviderKind,
    base_url: &str,
    api_key: Option<&str>,
    model: &str,
    system: &str,
    prompt: &str,
    temperature: f32,
    max_tokens: u32,
) -> Result<AiCompleteOutput, String> {
    match kind {
        ProviderKind::Anthropic => {
            anthropic::complete(client, base_url, api_key, model, system, prompt, temperature, max_tokens).await
        }
        ProviderKind::OpenAi => {
            openai::complete(client, base_url, api_key, model, system, prompt, temperature, max_tokens).await
        }
    }
}

#[allow(clippy::too_many_arguments)]
pub async fn complete_stream<F>(
    client: &reqwest::Client,
    kind: ProviderKind,
    base_url: &str,
    api_key: Option<&str>,
    model: &str,
    system: &str,
    prompt: &str,
    temperature: f32,
    max_tokens: u32,
    cancelled: &AtomicBool,
    on_delta: F,
) -> Result<AiCompleteOutput, String>
where
    F: FnMut(String),
{
    match kind {
        ProviderKind::Anthropic => {
            anthropic::complete_stream(
                client,
                base_url,
                api_key,
                model,
                system,
                prompt,
                temperature,
                max_tokens,
                cancelled,
                on_delta,
            )
            .await
        }
        ProviderKind::OpenAi => {
            openai::complete_stream(
                client,
                base_url,
                api_key,
                model,
                system,
                prompt,
                temperature,
                max_tokens,
                cancelled,
                on_delta,
            )
            .await
        }
    }
}
