use std::sync::atomic::{AtomicBool, Ordering};
use serde_json::{json, Value};

use super::super::types::{AiCompleteOutput, AiUsage};
use super::{anthropic_url, http_error, parse_models};

const ANTHROPIC_VERSION: &str = "2023-06-01";

pub async fn list_models(
    client: &reqwest::Client,
    base_url: &str,
    api_key: Option<&str>,
) -> Result<Vec<String>, String> {
    let mut request = client
        .get(anthropic_url(base_url, "models"))
        .header("anthropic-version", ANTHROPIC_VERSION);
    if let Some(key) = api_key.filter(|value| !value.trim().is_empty()) {
        let trimmed = key.trim();
        request = request
            .header("x-api-key", trimmed)
            .header("authorization", format!("Bearer {trimmed}"));
    }

    let response = request
        .send()
        .await
        .map_err(|error| format!("Failed to reach Anthropic provider: {error}"))?;
    let status = response.status();
    if !status.is_success() {
        let text = response.text().await.unwrap_or_default();
        return Err(http_error(status, &text, api_key));
    }

    let value: Value = response
        .json()
        .await
        .map_err(|error| format!("Failed to parse models response: {error}"))?;
    Ok(parse_models(&value))
}

pub async fn probe_chat(
    client: &reqwest::Client,
    base_url: &str,
    api_key: Option<&str>,
    model: &str,
) -> Result<(), String> {
    let body = json!({
        "model": model,
        "max_tokens": 1,
        "messages": [{ "role": "user", "content": "ping" }],
    });
    let mut request = client
        .post(anthropic_url(base_url, "messages"))
        .header("anthropic-version", ANTHROPIC_VERSION)
        .header("content-type", "application/json");
    if let Some(key) = api_key.filter(|value| !value.trim().is_empty()) {
        let trimmed = key.trim();
        request = request
            .header("x-api-key", trimmed)
            .header("authorization", format!("Bearer {trimmed}"));
    }

    let response = request
        .json(&body)
        .send()
        .await
        .map_err(|error| format!("Failed to reach Anthropic provider: {error}"))?;
    let status = response.status();
    if status.is_success() {
        Ok(())
    } else {
        let text = response.text().await.unwrap_or_default();
        Err(http_error(status, &text, api_key))
    }
}

#[allow(clippy::too_many_arguments)]
pub async fn complete(
    client: &reqwest::Client,
    base_url: &str,
    api_key: Option<&str>,
    model: &str,
    system: &str,
    prompt: &str,
    temperature: f32,
    max_tokens: u32,
) -> Result<AiCompleteOutput, String> {
    let never_cancelled = AtomicBool::new(false);
    complete_stream(
        client,
        base_url,
        api_key,
        model,
        system,
        prompt,
        temperature,
        max_tokens,
        &never_cancelled,
        |_| {},
    )
    .await
}

#[allow(clippy::too_many_arguments)]
pub async fn complete_stream<F>(
    client: &reqwest::Client,
    base_url: &str,
    api_key: Option<&str>,
    model: &str,
    system: &str,
    prompt: &str,
    temperature: f32,
    max_tokens: u32,
    cancelled: &AtomicBool,
    mut on_delta: F,
) -> Result<AiCompleteOutput, String>
where
    F: FnMut(String),
{
    let body = json!({
        "model": model,
        "stream": true,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "system": system,
        "messages": [{ "role": "user", "content": prompt }],
    });
    let mut request = client
        .post(anthropic_url(base_url, "messages"))
        .header("anthropic-version", ANTHROPIC_VERSION)
        .header("content-type", "application/json")
        .header("accept", "text/event-stream, application/json");
    if let Some(key) = api_key.filter(|value| !value.trim().is_empty()) {
        let trimmed = key.trim();
        request = request
            .header("x-api-key", trimmed)
            .header("authorization", format!("Bearer {trimmed}"));
    }

    let mut response = request
        .json(&body)
        .send()
        .await
        .map_err(|error| format!("Failed to reach Anthropic provider: {error}"))?;
    let status = response.status();
    if !status.is_success() {
        let text = response.text().await.unwrap_or_default();
        return Err(http_error(status, &text, api_key));
    }

    let is_sse = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|ct| ct.to_ascii_lowercase().contains("text/event-stream"))
        .unwrap_or(false);

    let mut byte_buffer: Vec<u8> = Vec::new();
    let mut saw_sse_line = is_sse;
    let mut acc_text = String::new();
    let mut input_tokens: Option<u64> = None;
    let mut output_tokens: Option<u64> = None;
    let mut data_lines: Vec<String> = Vec::new();
    let mut stream_stopped = false;

    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|error| format!("Failed to read Anthropic response: {error}"))?
    {
        if cancelled.load(Ordering::Relaxed) {
            return Err("STREAM_CANCELLED".to_string());
        }
        byte_buffer.extend_from_slice(&chunk);
        if !saw_sse_line {
            let preview = String::from_utf8_lossy(&byte_buffer);
            let trimmed = preview.trim_start();
            if trimmed.starts_with("data:") || trimmed.starts_with("event:") {
                saw_sse_line = true;
            }
        }
        if !saw_sse_line {
            continue;
        }
        while let Some(pos) = byte_buffer.iter().position(|&b| b == b'\n') {
            let line_bytes: Vec<u8> = byte_buffer.drain(..=pos).collect();
            let line = String::from_utf8_lossy(&line_bytes)
                .trim_end_matches(['\r', '\n'])
                .to_string();
            if line.is_empty() {
                if !data_lines.is_empty() {
                    let payload = data_lines.join("\n");
                    data_lines.clear();
                    if let Ok(value) = serde_json::from_str::<Value>(payload.trim()) {
                        if let Some(error_msg) = value.pointer("/error/message").and_then(Value::as_str) {
                            return Err(error_msg.to_string());
                        }
                        if value.get("type").and_then(Value::as_str) == Some("content_block_delta") {
                            if let Some(delta) = value.pointer("/delta/text").and_then(Value::as_str) {
                                if !delta.is_empty() {
                                    acc_text.push_str(delta);
                                    on_delta(delta.to_string());
                                }
                            }
                        }
                        if let Some(u_in) = value.pointer("/message/usage/input_tokens").and_then(Value::as_u64) {
                            input_tokens = Some(u_in);
                        }
                        if let Some(u_out) = value.pointer("/usage/output_tokens").and_then(Value::as_u64) {
                            output_tokens = Some(u_out);
                        }
                        if value.get("type").and_then(Value::as_str) == Some("message_stop") {
                            stream_stopped = true;
                            break;
                        }
                    }
                }
                continue;
            }
            if let Some(rest) = line.strip_prefix("data:") {
                data_lines.push(rest.trim_start().to_string());
            }
        }
        if stream_stopped {
            break;
        }
    }

    if cancelled.load(Ordering::Relaxed) {
        return Err("STREAM_CANCELLED".to_string());
    }

    if saw_sse_line {
        if acc_text.trim().is_empty() {
            return Err("Anthropic returned an empty response".to_string());
        }
        return Ok(AiCompleteOutput {
            content: acc_text,
            usage: if input_tokens.is_some() || output_tokens.is_some() {
                Some(AiUsage {
                    input_tokens,
                    output_tokens,
                })
            } else {
                None
            },
        });
    }

    let raw = String::from_utf8_lossy(&byte_buffer);
    let value: Value = serde_json::from_str(raw.trim())
        .map_err(|error| format!("Failed to parse Anthropic response: {error}"))?;
    if let Some(error_msg) = value.pointer("/error/message").and_then(Value::as_str) {
        return Err(error_msg.to_string());
    }

    let text = value
        .get("content")
        .and_then(Value::as_array)
        .map(|blocks| {
            blocks
                .iter()
                .filter(|block| block.get("type").and_then(Value::as_str) == Some("text"))
                .filter_map(|block| block.get("text").and_then(Value::as_str))
                .collect::<Vec<_>>()
                .join("\n")
        })
        .unwrap_or_default();
    if text.trim().is_empty() {
        return Err("Anthropic returned an empty response".to_string());
    }

    on_delta(text.clone());
    let usage = value.get("usage").map(|u| AiUsage {
        input_tokens: u.get("input_tokens").and_then(Value::as_u64),
        output_tokens: u.get("output_tokens").and_then(Value::as_u64),
    });

    Ok(AiCompleteOutput {
        content: text,
        usage,
    })
}
