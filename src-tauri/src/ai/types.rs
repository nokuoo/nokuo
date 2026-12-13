use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProviderKind {
    Anthropic,
    OpenAi,
}

impl ProviderKind {
    pub fn parse(value: &str) -> Result<Self, String> {
        match value.trim() {
            "anthropic" => Ok(Self::Anthropic),
            "openai" => Ok(Self::OpenAi),
            _ => Err("Unsupported AI provider protocol".to_string()),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProbeInput {
    pub kind: String,
    pub base_url: String,
    pub api_key: Option<String>,
    pub model: Option<String>,
    #[serde(default = "default_true")]
    pub requires_key: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCompleteInput {
    pub kind: String,
    pub base_url: String,
    pub api_key: Option<String>,
    pub model: String,
    pub system: String,
    pub prompt: String,
    #[serde(default = "default_true")]
    pub requires_key: bool,
    pub temperature: Option<f32>,
    pub max_tokens: Option<u32>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCompleteStreamInput {
    pub stream_id: String,
    #[serde(flatten)]
    pub request: AiCompleteInput,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiStreamEventPayload {
    pub stream_id: String,
    pub kind: String,
    pub delta: Option<String>,
    pub content: Option<String>,
    pub usage: Option<AiUsage>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiUsage {
    pub input_tokens: Option<u64>,
    pub output_tokens: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCompleteOutput {
    pub content: String,
    pub usage: Option<AiUsage>,
}

fn default_true() -> bool {
    true
}
