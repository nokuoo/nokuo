use std::{fs, path::Path};

use aws_config::BehaviorVersion;
use aws_sdk_s3::{
    config::{Credentials, Region},
    error::ProvideErrorMetadata,
    primitives::ByteStream,
    Client,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};

#[derive(Debug, Deserialize)]
pub struct S3UploadPayload {
    pub name: String,
    pub r#type: String,
    pub path: Option<String>,
    pub key: Option<String>,
    pub buffer: Option<Vec<u8>>,
}

#[derive(Debug, Serialize)]
pub struct S3ActionResult {
    pub success: bool,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub suspect_fields: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct S3ListResult {
    pub success: bool,
    pub files: Vec<Value>,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub suspect_fields: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct S3DiscoveredBucket {
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub region: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub endpoint: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct S3BucketDiscoveryResult {
    pub success: bool,
    pub buckets: Vec<S3DiscoveredBucket>,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    pub suspect_fields: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct S3DownloadResult {
    pub success: bool,
    pub base64: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct S3Config {
    pub endpoint: String,
    pub access_key_id: String,
    pub secret_access_key: String,
    pub region: Option<String>,
    pub bucket: Option<String>,
    pub public_url: Option<String>,
    pub upload_path: Option<String>,
}

#[derive(Debug)]
struct S3ErrorDiagnostic {
    message: String,
    detail: Option<String>,
    hint: Option<String>,
    suspect_fields: Vec<String>,
    error_code: Option<String>,
}

#[derive(Debug)]
struct OssErrorPayload {
    code: Option<String>,
    message: Option<String>,
}

fn normalize_endpoint(endpoint: &str) -> String {
    let endpoint = endpoint.trim().trim_end_matches('/');
    if endpoint.starts_with("http://") || endpoint.starts_with("https://") {
        endpoint.to_string()
    } else {
        format!("https://{}", endpoint)
    }
}

fn endpoint_host(endpoint: &str) -> Option<String> {
    let normalized = normalize_endpoint(endpoint);
    let (_, rest) = normalized.split_once("://")?;
    Some(
        rest.split_once('/')
            .map(|(host, _)| host)
            .unwrap_or(rest)
            .to_string(),
    )
}

fn normalize_region(region: Option<&str>) -> String {
    region
        .map(str::trim)
        .filter(|value| !value.is_empty() && *value != "auto")
        .map(|value| value.strip_prefix("oss-").unwrap_or(value).to_string())
        .unwrap_or_else(|| "auto".to_string())
}

fn is_aliyun_oss_host(host: &str) -> bool {
    let host = host.to_ascii_lowercase();
    host.ends_with(".aliyuncs.com") && host.contains("oss-")
}

fn endpoint_region_hint(endpoint: &str) -> Option<String> {
    let host = endpoint_host(endpoint)?;
    let host = host.strip_prefix("https://").unwrap_or(&host);
    let host = host.strip_prefix("http://").unwrap_or(host);
    let host = host
        .split('.')
        .find(|part| part.starts_with("oss-"))
        .unwrap_or("");

    host.strip_prefix("oss-").map(|value| value.to_string())
}

fn normalize_endpoint_for_request(endpoint: &str, bucket: Option<&str>) -> String {
    let normalized = normalize_endpoint(endpoint);
    let Some((scheme, rest)) = normalized.split_once("://") else {
        return normalized;
    };

    let (host, _) = rest.split_once('/').unwrap_or((rest, ""));
    let mut host = host.to_string();

    if is_aliyun_oss_host(&host) {
        if let Some(bucket) = bucket.map(str::trim).filter(|value| !value.is_empty()) {
            let bucket_prefix = format!("{bucket}.");
            if host.starts_with(&bucket_prefix) {
                host = host[bucket_prefix.len()..].to_string();
            }
        }
    }

    format!("{scheme}://{host}")
}

async fn create_s3_client(config: &S3Config) -> Client {
    create_s3_client_with_options(
        config,
        Some(normalize_endpoint_for_request(
            &config.endpoint,
            config.bucket.as_deref(),
        )),
        None,
    )
    .await
}

async fn create_s3_client_with_options(
    config: &S3Config,
    endpoint_override: Option<String>,
    region_override: Option<String>,
) -> Client {
    let region =
        Region::new(region_override.unwrap_or_else(|| normalize_region(config.region.as_deref())));
    let use_path_style = endpoint_override
        .as_deref()
        .and_then(|endpoint| endpoint.split_once("://").map(|(_, rest)| rest))
        .and_then(|rest| rest.split_once('/').map(|(host, _)| host).or(Some(rest)))
        .map(is_aliyun_oss_host)
        .map(|is_aliyun| !is_aliyun)
        .unwrap_or(false);

    let mut builder = aws_sdk_s3::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .region(region)
        .credentials_provider(Credentials::new(
            &config.access_key_id,
            &config.secret_access_key,
            None,
            None,
            "s3-provider",
        ))
        .force_path_style(use_path_style);

    if let Some(endpoint) = endpoint_override {
        builder = builder.endpoint_url(endpoint);
    }

    let conf = builder.build();

    Client::from_conf(conf)
}

fn push_unique_field(fields: &mut Vec<String>, field: &str) {
    if !fields.iter().any(|item| item == field) {
        fields.push(field.to_string());
    }
}

fn extract_between<'a>(text: &'a str, start: &str, end: &str) -> Option<&'a str> {
    let start_idx = text.find(start)? + start.len();
    let rest = &text[start_idx..];
    let end_idx = rest.find(end)?;
    Some(&rest[..end_idx])
}

fn decode_oss_error_payload(debug: &str) -> Option<OssErrorPayload> {
    let encoded = extract_between(
        debug,
        "\"x-oss-err\": HeaderValue { _private: H1(\"",
        "\") }",
    )?;
    let bytes = BASE64.decode(encoded).ok()?;
    let xml = String::from_utf8(bytes).ok()?;

    Some(OssErrorPayload {
        code: extract_between(&xml, "<Code>", "</Code>").map(|value| value.trim().to_string()),
        message: extract_between(&xml, "<Message>", "</Message>")
            .map(|value| value.trim().to_string()),
    })
}

fn diagnose_sdk_error<E>(operation: &str, config: &S3Config, err: &E) -> S3ErrorDiagnostic
where
    E: std::fmt::Display + std::fmt::Debug + ProvideErrorMetadata,
{
    let debug = format!("{err:?}");
    let oss_payload = decode_oss_error_payload(&debug);
    let error_code = err.code().map(|value| value.to_string()).or_else(|| {
        oss_payload
            .as_ref()
            .and_then(|payload| payload.code.clone())
    });
    let service_message = err
        .message()
        .map(|value| value.trim().to_string())
        .or_else(|| {
            oss_payload
                .as_ref()
                .and_then(|payload| payload.message.clone())
        });
    let display = err.to_string();
    let combined = format!(
        "{} {} {} {}",
        error_code.as_deref().unwrap_or(""),
        service_message.as_deref().unwrap_or(""),
        display,
        debug
    )
    .to_ascii_lowercase();

    let mut suspect_fields = Vec::new();
    let mut hint: Option<String> = None;
    let mut friendly_message: Option<String> = None;
    let mut friendly_detail: Option<String> = None;
    let is_list_operation = operation.contains("列出");

    if combined.contains("nosuchbucket") || combined.contains("no such bucket") {
        push_unique_field(&mut suspect_fields, "bucket");
        friendly_message = Some(format!("{operation}失败：找不到这个 Bucket。"));
        hint = Some("存储桶不存在，或 Bucket Name 填错了。".to_string());
        friendly_detail =
            Some("请确认 Bucket Name 是否和 OSS 控制台中的名称完全一致。".to_string());
    }

    if combined.contains("invalidbucketname") || combined.contains("invalid bucket") {
        push_unique_field(&mut suspect_fields, "bucket");
        friendly_message = Some(format!("{operation}失败：Bucket 名称格式不正确。"));
        hint = Some("Bucket Name 格式无效，请检查名称是否正确。".to_string());
    }

    if combined.contains("invalidaccesskeyid") {
        push_unique_field(&mut suspect_fields, "accessKeyId");
        friendly_message = Some(format!("{operation}失败：Access Key ID 不正确。"));
        hint = Some("Access Key ID 不正确，或该账号不存在。".to_string());
        friendly_detail = Some("请重新从阿里云控制台复制 Access Key ID。".to_string());
    }

    if combined.contains("signaturedoesnotmatch") {
        push_unique_field(&mut suspect_fields, "accessKeyId");
        push_unique_field(&mut suspect_fields, "secretAccessKey");
        push_unique_field(&mut suspect_fields, "region");
        push_unique_field(&mut suspect_fields, "endpoint");
        friendly_message = Some(format!("{operation}失败：密钥校验没有通过。"));
        hint = Some(
            "通常是 Access Key ID 和 Secret Access Key 不是同一对，或 Secret Access Key 填错了。"
                .to_string(),
        );
        friendly_detail = Some(
            "如果你刚复制过密钥，建议删除输入框内容后重新粘贴一次，避免带入空格或换行。"
                .to_string(),
        );
    }

    if combined.contains("authorizationheadermalformed")
        || combined.contains("permanentredirect")
        || combined.contains("incorrect region")
    {
        push_unique_field(&mut suspect_fields, "region");
        push_unique_field(&mut suspect_fields, "endpoint");
        friendly_message = Some(format!("{operation}失败：Region 或 Endpoint 不匹配。"));
        hint = Some("Region 或 Endpoint 与 Bucket 所在地域不一致。".to_string());
        friendly_detail = Some(
            "例如北京地域通常对应 `oss-cn-beijing.aliyuncs.com` 和 `cn-beijing`。".to_string(),
        );
    }

    if combined.contains("accessdenied")
        || combined.contains("access denied")
        || combined.contains("forbidden")
        || combined.contains("status code: 403")
    {
        push_unique_field(&mut suspect_fields, "accessKeyId");
        push_unique_field(&mut suspect_fields, "secretAccessKey");

        if is_list_operation {
            push_unique_field(&mut suspect_fields, "bucket");
            friendly_message =
                Some("读取远程 Vault 目录失败：当前账号没有列出文件的权限。".to_string());
            hint = Some("鉴权通过后仍无法列举对象。更像是当前 AK/SK 缺少这个 Bucket 的 ListBucket / ListObjects 权限。".to_string());
            friendly_detail = Some("这通常不是网络问题，而是当前账号权限不够。".to_string());
        } else {
            push_unique_field(&mut suspect_fields, "bucket");
            friendly_message = Some(format!(
                "{operation}失败：当前账号没有访问这个 Bucket 的权限。"
            ));
            hint = Some("访问被拒绝。重点检查 Access Key ID、Secret Access Key，以及该账号是否有此 Bucket 的访问权限。".to_string());
        }
    }

    if combined.contains("dispatch failure")
        || combined.contains("dns error")
        || combined.contains("failed to lookup address")
        || combined.contains("name or service not known")
        || combined.contains("nodename nor servname provided")
        || combined.contains("connection refused")
        || combined.contains("timed out")
        || combined.contains("timeout")
        || combined.contains("tls")
        || combined.contains("certificate")
    {
        push_unique_field(&mut suspect_fields, "endpoint");
        friendly_message = Some(format!("{operation}失败：无法连接到 Endpoint。"));
        hint = Some("更像是 Endpoint 无法连通，或域名/网络/TLS 证书有问题。".to_string());
        friendly_detail = Some("请确认 Endpoint 能正常访问，且没有填错域名。".to_string());
    }

    if let (Some(endpoint_region), configured_region) = (
        endpoint_region_hint(&config.endpoint),
        normalize_region(config.region.as_deref()),
    ) {
        if configured_region != "auto" && configured_region != endpoint_region {
            push_unique_field(&mut suspect_fields, "endpoint");
            push_unique_field(&mut suspect_fields, "region");
            if hint.is_none() {
                hint = Some(format!(
                    "Endpoint 看起来属于 `{endpoint_region}`，但 Region 当前是 `{configured_region}`，这两个值可能不一致。"
                ));
            }
            if friendly_message.is_none() {
                friendly_message = Some(format!(
                    "{operation}失败：Region 和 Endpoint 看起来不是同一个地域。"
                ));
            }
        }
    }

    let message = if let Some(message) = friendly_message {
        message
    } else if let Some(service_message) = service_message.clone().filter(|value| !value.is_empty())
    {
        format!("{operation}失败：{service_message}")
    } else if display.trim().is_empty()
        || display.trim() == "service error"
        || display.starts_with("ServiceError(")
    {
        format!("{operation}失败")
    } else {
        format!("{operation}失败：{display}")
    };

    let detail = if friendly_detail.is_some() {
        friendly_detail
    } else if let Some(code) = error_code.clone() {
        Some(format!("服务器返回错误代码：{code}"))
    } else if debug
        .to_ascii_lowercase()
        .contains("status: statuscode(403)")
    {
        Some("服务器拒绝了这次请求。".to_string())
    } else {
        None
    };

    S3ErrorDiagnostic {
        message,
        detail,
        hint,
        suspect_fields,
        error_code,
    }
}

fn sanitize_prefix(prefix: Option<&str>) -> String {
    prefix
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("uploads")
        .trim_matches('/')
        .to_string()
}

fn random_id() -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .subsec_nanos() as usize;

    (0..8)
        .map(|offset| {
            let idx = (nanos + offset) % 36;
            "abcdefghijklmnopqrstuvwxyz0123456789"
                .chars()
                .nth(idx)
                .unwrap()
        })
        .collect()
}

fn build_object_key(file_name: &str, prefix: Option<&str>) -> String {
    let date = chrono::Local::now();
    let ext = Path::new(file_name)
        .extension()
        .and_then(|ext| ext.to_str())
        .filter(|ext| !ext.is_empty())
        .unwrap_or("bin");
    let prefix = sanitize_prefix(prefix);

    format!(
        "{}/{}/{}/{}/{}.{}",
        prefix,
        date.format("%Y"),
        date.format("%m"),
        date.format("%d"),
        random_id(),
        ext
    )
}

fn make_object_url(config: &S3Config, bucket: &str, key: &str) -> String {
    if let Some(public_url) = config
        .public_url
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        return format!("{}/{}", public_url.trim_end_matches('/'), key);
    }

    let endpoint = normalize_endpoint_for_request(&config.endpoint, Some(bucket));
    let Some((scheme, rest)) = endpoint.split_once("://") else {
        return format!("{}/{}/{}", endpoint.trim_end_matches('/'), bucket, key);
    };
    let host = rest.split_once('/').map(|(value, _)| value).unwrap_or(rest);

    if is_aliyun_oss_host(host) {
        let public_host = host.strip_prefix("s3.").unwrap_or(host);
        return format!("{scheme}://{bucket}.{public_host}/{key}");
    }

    let is_ip_or_local = host == "localhost" || host.parse::<std::net::IpAddr>().is_ok();
    if is_ip_or_local {
        format!("{scheme}://{host}/{bucket}/{key}")
    } else {
        format!("{scheme}://{bucket}.{host}/{key}")
    }
}

fn clean_provider(provider: Option<&str>) -> String {
    provider
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("custom")
        .to_ascii_lowercase()
}

fn provider_default_region(provider: &str) -> &'static str {
    match provider {
        "aws" => "us-east-1",
        "aliyun" => "cn-hangzhou",
        "tencent" => "ap-guangzhou",
        "qiniu" => "cn-east-1",
        "volcengine" => "cn-beijing",
        "cloudflare" => "auto",
        _ => "auto",
    }
}

fn normalize_discovered_region(region: &str) -> String {
    let value = region.trim();
    if value.eq_ignore_ascii_case("EU") {
        return "eu-west-1".to_string();
    }
    value.strip_prefix("oss-").unwrap_or(value).to_string()
}

fn endpoint_for_provider(provider: &str, region: &str) -> Option<String> {
    let region = normalize_discovered_region(region);
    if region.is_empty() || region == "auto" {
        return None;
    }

    match provider {
        "aws" if region == "us-east-1" => Some("https://s3.amazonaws.com".to_string()),
        "aws" => Some(format!("https://s3.{region}.amazonaws.com")),
        "aliyun" => Some(format!("https://oss-{region}.aliyuncs.com")),
        "tencent" => Some(format!("https://cos.{region}.myqcloud.com")),
        "qiniu" => Some(format!("https://s3-{region}.qiniucs.com")),
        "volcengine" => Some(format!("https://tos-s3-{region}.volces.com")),
        _ => None,
    }
}

fn normalized_manual_endpoint(config: &S3Config) -> Option<String> {
    if config.endpoint.trim().is_empty() {
        None
    } else {
        Some(normalize_endpoint(&config.endpoint))
    }
}

fn discovery_endpoint_for_provider(
    provider: &str,
    config: &S3Config,
    region: &str,
) -> Option<String> {
    let manual_endpoint = normalized_manual_endpoint(config);

    match provider {
        "aws" => None,
        "aliyun" => Some("https://oss.aliyuncs.com".to_string()),
        "tencent" => Some("https://service.cos.myqcloud.com".to_string()),
        "qiniu" | "volcengine" | "cloudflare" => {
            manual_endpoint.or_else(|| endpoint_for_provider(provider, region))
        }
        _ => manual_endpoint,
    }
}

async fn discover_bucket_region(
    client: &Client,
    bucket: &str,
    fallback: Option<&str>,
) -> Option<String> {
    if let Ok(location) = client.get_bucket_location().bucket(bucket).send().await {
        if let Some(region) = location.location_constraint() {
            return Some(normalize_discovered_region(region.as_str()));
        }
    }

    fallback
        .map(normalize_discovered_region)
        .filter(|region| !region.is_empty() && region != "auto")
}

#[tauri::command]
pub async fn s3_discover_buckets(
    config: S3Config,
    provider: Option<String>,
) -> S3BucketDiscoveryResult {
    if config.access_key_id.trim().is_empty() || config.secret_access_key.trim().is_empty() {
        return S3BucketDiscoveryResult {
            success: false,
            buckets: vec![],
            message: "发现 Bucket 失败：Access Key 不能为空。".to_string(),
            detail: None,
            hint: Some("请先填写 AccessKey ID 和 AccessKey Secret。".to_string()),
            suspect_fields: vec!["accessKeyId".to_string(), "secretAccessKey".to_string()],
            error_code: None,
        };
    }

    let provider = clean_provider(provider.as_deref());
    let configured_region = normalize_region(config.region.as_deref());
    let discovery_region = if configured_region == "auto" {
        provider_default_region(&provider).to_string()
    } else {
        configured_region
    };
    let endpoint = discovery_endpoint_for_provider(&provider, &config, &discovery_region);
    let client =
        create_s3_client_with_options(&config, endpoint, Some(discovery_region.clone())).await;

    match client.list_buckets().send().await {
        Ok(resp) => {
            let mut buckets = Vec::new();
            for bucket in resp.buckets() {
                let Some(name) = bucket.name().map(str::to_string) else {
                    continue;
                };
                let bucket_region = bucket.bucket_region().map(normalize_discovered_region);
                let region = if bucket_region.is_some() {
                    bucket_region
                } else {
                    discover_bucket_region(
                        &client,
                        &name,
                        if provider == "aws" {
                            Some("us-east-1")
                        } else {
                            Some(discovery_region.as_str())
                        },
                    )
                    .await
                };
                let endpoint = region
                    .as_deref()
                    .and_then(|value| endpoint_for_provider(&provider, value))
                    .or_else(|| normalized_manual_endpoint(&config));

                buckets.push(S3DiscoveredBucket {
                    name,
                    region,
                    endpoint,
                });
            }

            S3BucketDiscoveryResult {
                success: true,
                buckets,
                message: "Bucket 列表已发现。".to_string(),
                detail: None,
                hint: None,
                suspect_fields: vec![],
                error_code: None,
            }
        }
        Err(err) => {
            let diagnostic = diagnose_sdk_error("发现 Bucket", &config, &err);
            S3BucketDiscoveryResult {
                success: false,
                buckets: vec![],
                message: diagnostic.message,
                detail: diagnostic.detail,
                hint: diagnostic.hint,
                suspect_fields: diagnostic.suspect_fields,
                error_code: diagnostic.error_code,
            }
        }
    }
}

fn upload_body(file: &S3UploadPayload) -> Result<ByteStream, String> {
    if let Some(buffer) = &file.buffer {
        return Ok(ByteStream::from(buffer.clone()));
    }

    if let Some(path) = &file.path {
        let bytes = fs::read(path).map_err(|err| format!("Failed to read upload file: {err}"))?;
        return Ok(ByteStream::from(bytes));
    }

    Err("No file content provided".to_string())
}

#[tauri::command]
pub async fn s3_test_connection(config: S3Config) -> S3ActionResult {
    let client = create_s3_client(&config).await;

    if let Some(bucket) = config
        .bucket
        .as_deref()
        .filter(|value| !value.trim().is_empty())
    {
        match client.head_bucket().bucket(bucket).send().await {
            Ok(_) => S3ActionResult {
                success: true,
                message: format!("连接成功，已确认可访问存储桶 \"{}\"。", bucket),
                detail: None,
                hint: None,
                suspect_fields: vec![],
                error_code: None,
            },
            Err(err) => {
                let diagnostic = diagnose_sdk_error("连接测试", &config, &err);
                S3ActionResult {
                    success: false,
                    message: diagnostic.message,
                    detail: diagnostic.detail,
                    hint: diagnostic.hint,
                    suspect_fields: diagnostic.suspect_fields,
                    error_code: diagnostic.error_code,
                }
            }
        }
    } else {
        S3ActionResult {
            success: true,
            message: "连接成功，配置有效。".to_string(),
            detail: None,
            hint: None,
            suspect_fields: vec![],
            error_code: None,
        }
    }
}

#[tauri::command]
pub async fn s3_upload(file: S3UploadPayload, config: S3Config) -> Result<String, String> {
    let bucket = config
        .bucket
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "Bucket is required".to_string())?;
    let key = file
        .key
        .clone()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| build_object_key(&file.name, config.upload_path.as_deref()));
    let body = upload_body(&file)?;
    let client = create_s3_client(&config).await;

    client
        .put_object()
        .bucket(bucket)
        .key(&key)
        .body(body)
        .content_type(file.r#type)
        .send()
        .await
        .map_err(|err| err.to_string())?;

    Ok(make_object_url(&config, bucket, &key))
}

#[tauri::command]
pub async fn s3_delete_file(key: String, config: S3Config) -> S3ActionResult {
    let Some(bucket) = config
        .bucket
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return S3ActionResult {
            success: false,
            message: "Bucket is required".to_string(),
            detail: None,
            hint: Some("Bucket Name 不能为空。".to_string()),
            suspect_fields: vec!["bucket".to_string()],
            error_code: None,
        };
    };
    let client = create_s3_client(&config).await;

    match client.delete_object().bucket(bucket).key(&key).send().await {
        Ok(_) => S3ActionResult {
            success: true,
            message: "删除成功".to_string(),
            detail: None,
            hint: None,
            suspect_fields: vec![],
            error_code: None,
        },
        Err(err) => {
            let diagnostic = diagnose_sdk_error("删除文件", &config, &err);
            S3ActionResult {
                success: false,
                message: diagnostic.message,
                detail: diagnostic.detail,
                hint: diagnostic.hint,
                suspect_fields: diagnostic.suspect_fields,
                error_code: diagnostic.error_code,
            }
        }
    }
}

#[tauri::command]
pub async fn s3_list_files(prefix: String, config: S3Config) -> S3ListResult {
    let Some(bucket) = config
        .bucket
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return S3ListResult {
            success: false,
            files: vec![],
            message: "列出远程 Vault 失败：Bucket Name 不能为空。".to_string(),
            detail: None,
            hint: Some("Bucket Name 不能为空。".to_string()),
            suspect_fields: vec!["bucket".to_string()],
            error_code: None,
        };
    };
    let client = create_s3_client(&config).await;

    match client
        .list_objects_v2()
        .bucket(bucket)
        .prefix(prefix)
        .send()
        .await
    {
        Ok(resp) => S3ListResult {
            success: true,
            files: resp
                .contents()
                .iter()
                .map(|obj| {
                    serde_json::json!({
                        "key": obj.key(),
                        "size": obj.size(),
                        "lastModified": obj.last_modified().map(|value| value.to_string())
                    })
                })
                .collect(),
            message: "列出成功".to_string(),
            detail: None,
            hint: None,
            suspect_fields: vec![],
            error_code: None,
        },
        Err(err) => {
            let diagnostic = diagnose_sdk_error("列出远程 Vault", &config, &err);
            S3ListResult {
                success: false,
                files: vec![],
                message: diagnostic.message,
                detail: diagnostic.detail,
                hint: diagnostic.hint,
                suspect_fields: diagnostic.suspect_fields,
                error_code: diagnostic.error_code,
            }
        }
    }
}

#[tauri::command]
pub async fn s3_download_file(key: String, config: S3Config) -> S3DownloadResult {
    let Some(bucket) = config
        .bucket
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return S3DownloadResult {
            success: false,
            base64: String::new(),
            message: Some("Bucket is required".to_string()),
        };
    };
    let client = create_s3_client(&config).await;

    match client.get_object().bucket(bucket).key(&key).send().await {
        Ok(resp) => match resp.body.collect().await {
            Ok(bytes) => S3DownloadResult {
                success: true,
                base64: BASE64.encode(bytes.into_bytes()),
                message: None,
            },
            Err(_) => S3DownloadResult {
                success: false,
                base64: String::new(),
                message: Some("Failed to read downloaded object body".to_string()),
            },
        },
        Err(_) => S3DownloadResult {
            success: false,
            base64: String::new(),
            message: Some("Failed to download object".to_string()),
        },
    }
}
