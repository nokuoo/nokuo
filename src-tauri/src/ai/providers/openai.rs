use std::sync::atomic::{AtomicBool, Ordering};
use serde_json::{json, Value};

use super::super::types::{AiCompleteOutput, AiUsage};
use super::{http_error, openai_url, parse_models};

pub async fn list_models(
    client: &reqwest::Client,
    base_url: &str,
    api_key: Option<&str>,
) -> Result<Vec<String>, String> {
    let mut request = client.get(openai_url(base_url, "models"));
    if let Some(key) = api_key.filter(|value| !value.trim().is_empty()) {
        request = request.bearer_auth(key.trim());
    }

    let response = request
        .send()
        .await
        .map_err(|error| format!("Failed to reach AI provider: {error}"))?;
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
        "stream": true,
        "messages": [{ "role": "user", "content": "ping" }],
    });
    let mut request = client
        .post(openai_url(base_url, "chat/completions"))
        .header("content-type", "application/json")
        .header("accept", "text/event-stream, application/json");
    if let Some(key) = api_key.filter(|value| !value.trim().is_empty()) {
        request = request.bearer_auth(key.trim());
    }

    let mut response = request
        .json(&body)
        .send()
        .await
        .map_err(|error| format!("Failed to reach AI provider: {error}"))?;
    let status = response.status();
    if !status.is_success() {
        let text = response.text().await.unwrap_or_default();
        return Err(http_error(status, &text, api_key));
    }

    // 消费流式响应确保中继层流内报错也能被捕获，probe 允许无正文的空分片
    let _ = collect_stream_or_json(&mut response, true).await?;
    Ok(())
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
        "temperature": temperature,
        "max_tokens": max_tokens,
        "messages": [
            { "role": "system", "content": system },
            { "role": "user", "content": prompt },
        ],
    });
    let mut request = client
        .post(openai_url(base_url, "chat/completions"))
        .header("content-type", "application/json")
        .header("accept", "text/event-stream, application/json");
    if let Some(key) = api_key.filter(|value| !value.trim().is_empty()) {
        request = request.bearer_auth(key.trim());
    }

    let mut response = request
        .json(&body)
        .send()
        .await
        .map_err(|error| format!("Failed to reach AI provider: {error}"))?;
    let status = response.status();
    if !status.is_success() {
        let text = response.text().await.unwrap_or_default();
        return Err(http_error(status, &text, api_key));
    }

    collect_stream_or_json_with_delta(&mut response, false, Some(cancelled), &mut on_delta).await
}

async fn collect_stream_or_json(
    response: &mut reqwest::Response,
    allow_empty_content: bool,
) -> Result<AiCompleteOutput, String> {
    let mut noop = |_| {};
    collect_stream_or_json_with_delta(response, allow_empty_content, None, &mut noop).await
}

async fn collect_stream_or_json_with_delta<F>(
    response: &mut reqwest::Response,
    allow_empty_content: bool,
    cancelled: Option<&AtomicBool>,
    on_delta: &mut F,
) -> Result<AiCompleteOutput, String>
where
    F: FnMut(String),
{
    let is_sse = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|ct| ct.to_ascii_lowercase().contains("text/event-stream"))
        .unwrap_or(false);

    let mut acc = StreamAccumulator::default();
    let mut byte_buffer: Vec<u8> = Vec::new();
    let mut saw_sse_line = is_sse;

    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|error| format!("Failed to read AI response: {error}"))?
    {
        if cancelled.is_some_and(|flag| flag.load(Ordering::Relaxed)) {
            return Err("STREAM_CANCELLED".to_string());
        }
        byte_buffer.extend_from_slice(&chunk);
        if !saw_sse_line {
            let preview = String::from_utf8_lossy(&byte_buffer);
            let trimmed = preview.trim_start();
            if trimmed.starts_with("data:") || trimmed.starts_with("event:") || trimmed.starts_with(':') {
                saw_sse_line = true;
            }
        }

        if saw_sse_line && acc.consume_byte_lines(&mut byte_buffer, on_delta)? {
            break;
        }
    }

    if cancelled.is_some_and(|flag| flag.load(Ordering::Relaxed)) {
        return Err("STREAM_CANCELLED".to_string());
    }

    if saw_sse_line {
        if !byte_buffer.is_empty() {
            byte_buffer.push(b'\n');
            let _ = acc.consume_byte_lines(&mut byte_buffer, on_delta)?;
        }
        if !allow_empty_content && acc.content.is_empty() {
            return Err("AI provider returned an empty response".to_string());
        }
        return Ok(AiCompleteOutput {
            content: acc.content,
            usage: acc.usage,
        });
    }

    let text = String::from_utf8_lossy(&byte_buffer);
    let output = parse_non_stream_json(&text, allow_empty_content)?;
    if !output.content.is_empty() {
        on_delta(output.content.clone());
    }
    Ok(output)
}

fn parse_non_stream_json(raw: &str, allow_empty_content: bool) -> Result<AiCompleteOutput, String> {
    let value: Value = serde_json::from_str(raw.trim())
        .map_err(|error| format!("Failed to parse AI response: {error}"))?;
    if let Some(error_msg) = value.pointer("/error/message").and_then(Value::as_str) {
        return Err(error_msg.to_string());
    }

    let content = match extract_openai_content(&value) {
        Some(text) => text,
        None if allow_empty_content => String::new(),
        None => return Err("AI provider returned an empty response".to_string()),
    };
    let usage = extract_usage(&value);
    Ok(AiCompleteOutput { content, usage })
}

#[derive(Default)]
struct StreamAccumulator {
    content: String,
    usage: Option<AiUsage>,
    data_lines: Vec<String>,
}

impl StreamAccumulator {
    /// 按字节 `0x0A` 切行，确保多字节 UTF-8 中文字符跨越 TCP chunk 时不会被截断乱码。
    fn consume_byte_lines<F>(&mut self, buffer: &mut Vec<u8>, on_delta: &mut F) -> Result<bool, String>
    where
        F: FnMut(String),
    {
        while let Some(pos) = buffer.iter().position(|&b| b == b'\n') {
            let line_bytes: Vec<u8> = buffer.drain(..=pos).collect();
            let line = String::from_utf8_lossy(&line_bytes)
                .trim_end_matches(['\r', '\n'])
                .to_string();

            if line.is_empty() {
                if self.flush_event(on_delta)? {
                    return Ok(true);
                }
                continue;
            }
            if line.starts_with(':') {
                continue;
            }
            if let Some(rest) = line.strip_prefix("data:") {
                self.data_lines.push(rest.trim_start().to_string());
            }
        }
        Ok(false)
    }

    fn flush_event<F>(&mut self, on_delta: &mut F) -> Result<bool, String>
    where
        F: FnMut(String),
    {
        if self.data_lines.is_empty() {
            return Ok(false);
        }
        let payload = self.data_lines.join("\n");
        self.data_lines.clear();

        let trimmed = payload.trim();
        if trimmed.is_empty() {
            return Ok(false);
        }
        if trimmed == "[DONE]" {
            return Ok(true);
        }

        let value: Value = serde_json::from_str(trimmed)
            .map_err(|error| format!("Failed to parse AI stream chunk: {error}"))?;
        if let Some(error_msg) = value.pointer("/error/message").and_then(Value::as_str) {
            return Err(error_msg.to_string());
        }

        if let Some(delta_text) = extract_sse_delta_text(&value) {
            if !delta_text.is_empty() {
                self.content.push_str(&delta_text);
                on_delta(delta_text);
            }
        }
        if let Some(usage) = extract_usage(&value) {
            self.usage = Some(usage);
        }
        Ok(false)
    }
}

fn extract_usage(value: &Value) -> Option<AiUsage> {
    let usage_obj = value.get("usage").filter(|v| v.is_object())?;
    let input_tokens = usage_obj
        .get("prompt_tokens")
        .or_else(|| usage_obj.get("input_tokens"))
        .and_then(Value::as_u64);
    let output_tokens = usage_obj
        .get("completion_tokens")
        .or_else(|| usage_obj.get("output_tokens"))
        .and_then(Value::as_u64);
    if input_tokens.is_none() && output_tokens.is_none() {
        return None;
    }
    Some(AiUsage {
        input_tokens,
        output_tokens,
    })
}

fn extract_sse_delta_text(value: &Value) -> Option<String> {
    if let Some(text) = value.pointer("/choices/0/delta/content").and_then(Value::as_str) {
        return Some(text.to_string());
    }
    if let Some(parts) = value
        .pointer("/choices/0/delta/content")
        .and_then(Value::as_array)
    {
        let joined = parts
            .iter()
            .filter_map(|part| part.get("text").and_then(Value::as_str))
            .collect::<Vec<_>>()
            .join("");
        if !joined.is_empty() {
            return Some(joined);
        }
    }
    // 兼容部分中继在最后一帧或非标准流里直接返回 message.content
    if let Some(text) = extract_openai_content(value) {
        return Some(text);
    }
    // 兼容 OpenAI Responses API 风格事件
    if value.get("type").and_then(Value::as_str) == Some("response.output_text.delta") {
        if let Some(delta) = value.get("delta").and_then(Value::as_str) {
            return Some(delta.to_string());
        }
    }
    None
}

fn extract_openai_content(value: &Value) -> Option<String> {
    let content = value.pointer("/choices/0/message/content")?;
    if let Some(text) = content.as_str() {
        return Some(text.to_string());
    }
    if let Some(parts) = content.as_array() {
        let joined = parts
            .iter()
            .filter_map(|part| part.get("text").and_then(Value::as_str))
            .collect::<Vec<_>>()
            .join("\n");
        if !joined.is_empty() {
            return Some(joined);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_sse_chunks_and_stops_on_done() {
        let sse = concat!(
            "data: {\"choices\":[{\"delta\":{\"content\":\"Hello \"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"content\":\"World\"}}],\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":2}}\n\n",
            "data: [DONE]\n\n"
        );

        let mut acc = StreamAccumulator::default();
        let mut buf = sse.as_bytes().to_vec();
        let mut deltas = Vec::new();
        let done = acc.consume_byte_lines(&mut buf, &mut |d| deltas.push(d)).unwrap();
        assert!(done);
        assert_eq!(acc.content, "Hello World");
        assert_eq!(deltas, vec!["Hello ".to_string(), "World".to_string()]);
        assert_eq!(acc.usage.as_ref().and_then(|u| u.input_tokens), Some(10));
        assert_eq!(acc.usage.as_ref().and_then(|u| u.output_tokens), Some(2));
    }

    #[test]
    fn preserves_utf8_characters_split_across_sse_chunks() {
        let full = "data: {\"choices\":[{\"delta\":{\"content\":\"你好世界\"}}]}\n\ndata: [DONE]\n\n";
        let bytes = full.as_bytes();
        // 故意在多字节汉字中间切分两段 chunk
        let split_at = full.find("好").unwrap() + 1;

        let mut acc = StreamAccumulator::default();
        let mut buf = bytes[..split_at].to_vec();
        let mut noop = |_| {};
        assert!(!acc.consume_byte_lines(&mut buf, &mut noop).unwrap());
        buf.extend_from_slice(&bytes[split_at..]);
        assert!(acc.consume_byte_lines(&mut buf, &mut noop).unwrap());
        assert_eq!(acc.content, "你好世界");
    }

    #[test]
    fn surfaces_mid_stream_error_message() {
        let sse = "data: {\"error\":{\"message\":\"rate limit exceeded\"}}\n\n";
        let mut acc = StreamAccumulator::default();
        let mut buf = sse.as_bytes().to_vec();
        let mut noop = |_| {};
        let err = acc.consume_byte_lines(&mut buf, &mut noop).unwrap_err();
        assert_eq!(err, "rate limit exceeded");
    }

    #[test]
    fn falls_back_to_non_streaming_json_payload() {
        let raw = r#"{"choices":[{"message":{"content":"ok"}}],"usage":{"prompt_tokens":3,"completion_tokens":1}}"#;
        let out = parse_non_stream_json(raw, false).unwrap();
        assert_eq!(out.content, "ok");
        assert_eq!(out.usage.unwrap().output_tokens, Some(1));
    }
}
