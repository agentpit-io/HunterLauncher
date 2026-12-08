//! 模型网关与 key 校验（技术方案 §5.4、§8，按 M0 §1 实测全面修正）。
//!
//! 方案写的 `POST https://llm.agentpit.io/v1/keys/validate` **不存在**。真实接口是：
//!
//! | 用途 | 真实接口 |
//! |---|---|
//! | 额度 | `GET https://hunter.agentpit.io/api/saas/llm/quota` |
//! | 模型列表 | `GET https://hunter.agentpit.io/api/saas/llm/v1/models`（OpenAI 兼容） |
//!
//! key 前缀 `hunt_tools_`，长度 43。模型别名是 `hunter-chat` / `hunter-deep`。
//!
//! **关于「区分无效原因」**：方案 §18 要求把「格式错 / 不存在 / 已吊销 / 未带 key」分开给文案，
//! M0 §1.3 实测这四种网关返回**字节级完全相同**的 401，网关侧做不到。
//! 所以这里只做两件事：本地判格式（不发请求），以及把 401 统一归成「网关不认」。
//! **不假装能区分「已吊销」** —— 那会是编造的诊断结论（红线 1）。

use std::time::{Duration, Instant};

use serde::Serialize;

use crate::err::{AppError, AppResult, Code};

/// 网关的主机名。容器里「解析得动 / 连得上」那两项探测（I10）也用它 ——
/// **一个常量，别在两处各写一份主机名**。
pub const GATEWAY_HOST: &str = "hunter.agentpit.io";
pub const GATEWAY_BASE: &str = "https://hunter.agentpit.io/api/saas/llm";
pub const LLM_BASE_URL: &str = "https://hunter.agentpit.io/api/saas/llm/v1";
pub const APPLY_URL: &str = "https://hunter.agentpit.io/dev/api-keys";
pub const DEFAULT_MODEL: &str = "hunter-chat";
pub const KEY_PREFIX: &str = "hunt_tools_";
pub const KEY_LEN: usize = 43;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuotaInfo {
    pub used_today: i64,
    pub limit_daily: i64,
    pub remaining: i64,
    pub reset_at: Option<String>,
    pub rpm: Option<i64>,
    pub concurrency: Option<i64>,
    /// 今天的额度是不是已经用完了。
    ///
    /// **这一项只能从 `/quota` 的响应里读，不能靠 `check_key` 收到 402 来判** ——
    /// I1 实测：额度压到 1 token 之后 `GET /quota` 仍然回 **HTTP 200**
    /// （体里 `exhausted: true`、`remaining: 0`），402 只会出现在
    /// `POST /v1/chat/completions` 上。也就是说 [`check_key`] 永远见不到 402。
    pub exhausted: bool,
}

/// 千分位。与前端 `format.ts` 的 `thousands()` 同一套写法 —— 额度数字在界面上
/// 到处都是 `300,000` 的形状，只有这条提醒里原来是裸数字。
pub(crate) fn thousands(n: i64) -> String {
    let neg = n < 0;
    let digits = n.unsigned_abs().to_string();
    let mut out = String::with_capacity(digits.len() + digits.len() / 3 + 1);
    if neg {
        out.push('-');
    }
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(c);
    }
    out
}

impl QuotaInfo {
    /// 「2026-09-21 00:00（上海）」。网关没给 `reset_at` 时返回 None —— 不猜一个出来。
    pub fn reset_hint(&self) -> Option<String> {
        self.reset_at.as_deref().map(pretty_reset)
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelAlias {
    pub id: String,
    pub purpose: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum KeyReason {
    Ok,
    /// 本地就判得出来的格式问题，**不发请求**
    Malformed,
    /// 网关回了 401：可能填错了，也可能被吊销了 —— 网关分不出（M0 §1.3）
    Rejected,
    /// 额度用尽（HTTP 402）。key 本身是好的
    Exhausted,
    /// 网关限流（HTTP 429）。key 本身也是好的，等一分钟就行
    RateLimited,
    /// 网络层没通（DNS、超时、代理拦截）
    Network,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyCheckResult {
    pub valid: bool,
    pub reason: KeyReason,
    pub quota: Option<QuotaInfo>,
    pub models: Vec<ModelAlias>,
    /// 给用户看的中文说明。valid 时为 None
    pub message: Option<String>,
    /// 对应的错误码，界面与 headless 共用
    pub code: Option<String>,
}

/// 本地格式判断（M0 §1.1：前缀 11 位 + 随机 32 位 = 43）。
/// 格式不对就**不发请求** —— 既省一次往返，也避免把一串乱码送到网关去。
pub fn key_shape_ok(key: &str) -> bool {
    key.len() == KEY_LEN
        && key.starts_with(KEY_PREFIX)
        && key[KEY_PREFIX.len()..]
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// 完整校验：格式 → quota → models。
pub fn check_key(key: &str, timeout: Duration) -> KeyCheckResult {
    if !key_shape_ok(key) {
        return KeyCheckResult {
            valid: false,
            reason: KeyReason::Malformed,
            quota: None,
            models: Vec::new(),
            message: Some(format!(
                "key 的格式不对。应该是 {KEY_PREFIX} 开头、一共 {KEY_LEN} 位的一串字符（你填的是 {} 位）。到 {APPLY_URL} 免费申请一把。",
                key.chars().count()
            )),
            code: Some(Code::KeyInvalid.as_str().to_string()),
        };
    }
    crate::redact::register_secret(key);

    let auth = format!("Bearer {key}");
    let quota_resp = crate::http::get(
        &format!("{GATEWAY_BASE}/quota"),
        &[("Authorization", &auth)],
        timeout,
    );

    let resp = match quota_resp {
        Err(e) => {
            return KeyCheckResult {
                valid: false,
                reason: KeyReason::Network,
                quota: None,
                models: Vec::new(),
                message: Some(format!(
                    "连不上 Hunter 网关（{}）。检查一下网络或代理设置；用 Clash 之类代理时把 hunter.agentpit.io 放行。",
                    e.msg
                )),
                code: Some(Code::ProxyBlock.as_str().to_string()),
            };
        }
        Ok(r) => r,
    };

    match resp.status {
        200 => {}
        401 => {
            return KeyCheckResult {
                valid: false,
                reason: KeyReason::Rejected,
                quota: None,
                models: Vec::new(),
                // M0 §1.3：网关对「填错了」和「已吊销」返回一模一样的 401，这里不编
                message: Some(format!(
                    "这把 key 网关不认（可能填错了，也可能已经被吊销）。到 {APPLY_URL} 可以免费再申请一把（约 30 秒）。"
                )),
                code: Some(Code::KeyInvalid.as_str().to_string()),
            };
        }
        402 => {
            let q = resp.json().and_then(|v| parse_quota(&v));
            return KeyCheckResult {
                valid: false,
                reason: KeyReason::Exhausted,
                quota: q,
                models: Vec::new(),
                message: Some("今天的免费额度已经用完了。等明天 0 点（上海时间）重置，或者在下一步改用你自己的模型 key。".to_string()),
                code: Some(Code::QuotaExhausted.as_str().to_string()),
            };
        }
        429 => {
            // I2 实测（见 I2 报告用例 4）：限流**只作用于**
            // `POST /v1/chat/completions`，`/quota` 与 `/v1/models` 连打 30 次都不触发，
            // 所以正常情况下这一支走不到。留着是因为「key 好好的但这一刻问不出来」
            // 绝不能显示成「这把 key 无效」—— 那会让用户去重新申请一把根本不需要的 key。
            let wait = retry_after(&resp).unwrap_or(60);
            return KeyCheckResult {
                valid: false,
                reason: KeyReason::RateLimited,
                quota: None,
                models: Vec::new(),
                message: Some(format!(
                    "网关说请求太频繁了（每分钟最多 20 次），这一下没问成。\
                     **这不是 key 的问题** —— 等 {wait} 秒再点一次「校验」就行。"
                )),
                code: Some(Code::RateLimited.as_str().to_string()),
            };
        }
        s => {
            return KeyCheckResult {
                valid: false,
                reason: KeyReason::Network,
                quota: None,
                models: Vec::new(),
                message: Some(format!("网关返回了 HTTP {s}：{}", first_line(&resp.body))),
                code: Some(Code::Unknown.as_str().to_string()),
            };
        }
    }

    let quota = resp.json().and_then(|v| parse_quota(&v));
    let models = fetch_models(&auth, timeout).unwrap_or_default();

    // 额度用完了的 key **仍然是一把好 key**：明天 0 点（上海）就会重置，
    // 而且下一步就能改用自带模型 key。所以 `valid` 还是 true，装照装 ——
    // 但必须把话说在前面，不能让用户装完之后在 Hunter 里撞一鼻子灰
    // （I1 之前就是这样：`/quota` 回 200，校验直接过，一个字都不提）。
    if quota.as_ref().is_some_and(|q| q.exhausted) {
        let q = quota.as_ref().expect("上面刚判过");
        return KeyCheckResult {
            valid: true,
            reason: KeyReason::Exhausted,
            message: Some(format!(
                "这把 key 是好的，但今天的额度已经用完了（已用 {} / 上限 {}）。{}装可以照装，\
                 装完之后对话会被网关挡住，直到额度重置。现在就想用的话，下一步改用你自己的模型 key。",
                // 界面上别处的数字都带千分位（视觉稿里就是 300,000），这里也要带 ——
                // I3 的回归截图上一眼就能看出 `304144 / 300000` 和旁边的卡片不是一套
                thousands(q.used_today),
                thousands(q.limit_daily),
                match q.reset_hint() {
                    // 「（上海）」后面不再空一格：中文标点后跟空格读起来是断开的
                    Some(t) => format!("额度在 {t}重置。"),
                    None => String::new(),
                }
            )),
            code: Some(Code::QuotaExhausted.as_str().to_string()),
            quota,
            models,
        };
    }

    KeyCheckResult {
        valid: true,
        reason: KeyReason::Ok,
        quota,
        models,
        message: None,
        code: None,
    }
}

/// 只查额度（运行面板每次刷新用）。
pub fn quota(key: &str, timeout: Duration) -> AppResult<QuotaInfo> {
    let auth = format!("Bearer {key}");
    let r = crate::http::get(
        &format!("{GATEWAY_BASE}/quota"),
        &[("Authorization", &auth)],
        timeout,
    )?;
    if r.status == 401 {
        return Err(AppError::new(
            Code::KeyInvalid,
            "网关不认这把 key".to_string(),
        ));
    }
    if r.status == 429 {
        let wait = retry_after(&r).unwrap_or(60);
        return Err(AppError::new(
            Code::RateLimited,
            format!("网关限流了（每分钟最多 20 次），{wait} 秒后再试。这不是 key 的问题。"),
        ));
    }
    if !r.ok() && r.status != 402 {
        return Err(AppError::new(
            Code::Unknown,
            format!("额度接口返回 HTTP {}", r.status),
        ));
    }
    r.json()
        .and_then(|v| parse_quota(&v))
        .ok_or_else(|| AppError::new(Code::Unknown, "额度响应里没有认得的字段".to_string()))
}

/// 网关给的是 ISO 8601（`2026-09-21T00:00:00+08:00`），直接上屏太长也不像话。
/// 网关自己就说了是上海时间（`reset_tz: Asia/Shanghai`），所以只要把 `T` 换成空格、
/// 砍掉秒与时区，再补一句「（上海）」。**不做时区换算** —— 那需要一个时区库，
/// 而这里唯一要传达的信息是「明天 0 点」。认不出来的格式原样返回，不猜。
pub(crate) fn pretty_reset(iso: &str) -> String {
    let (date, rest) = match iso.split_once('T') {
        Some(x) => x,
        None => return iso.to_string(),
    };
    let hm: String = rest.chars().take(5).collect();
    if date.len() != 10 || hm.len() != 5 || !hm.contains(':') {
        return iso.to_string();
    }
    format!("{date} {hm}（上海）")
}

pub fn parse_quota(v: &serde_json::Value) -> Option<QuotaInfo> {
    let used = v.get("used_today")?.as_i64().unwrap_or(0);
    let limit = v.get("limit_daily").and_then(|x| x.as_i64()).unwrap_or(0);
    let remaining = v
        .get("remaining")
        .and_then(|x| x.as_i64())
        .unwrap_or(limit - used);
    Some(QuotaInfo {
        used_today: used,
        limit_daily: limit,
        remaining,
        reset_at: v
            .get("reset_at")
            .and_then(|x| x.as_str())
            .map(|s| s.to_string()),
        rpm: v.get("rate_per_min").and_then(|x| x.as_i64()),
        concurrency: v.get("max_concurrency").and_then(|x| x.as_i64()),
        // 网关自己给的结论优先；没有这个字段时按 remaining 兜底
        exhausted: v
            .get("exhausted")
            .and_then(|x| x.as_bool())
            .unwrap_or(limit > 0 && remaining <= 0),
    })
}

fn fetch_models(auth: &str, timeout: Duration) -> Option<Vec<ModelAlias>> {
    let r = crate::http::get(
        &format!("{LLM_BASE_URL}/models"),
        &[("Authorization", auth)],
        timeout,
    )
    .ok()?;
    if !r.ok() {
        return None;
    }
    Some(parse_models(&r.json()?))
}

pub fn parse_models(v: &serde_json::Value) -> Vec<ModelAlias> {
    v.get("data")
        .and_then(|d| d.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|m| {
                    let id = m.get("id")?.as_str()?.to_string();
                    let purpose = m
                        .get("description")
                        .and_then(|x| x.as_str())
                        .or_else(|| m.get("display_name").and_then(|x| x.as_str()))
                        .unwrap_or("")
                        .to_string();
                    Some(ModelAlias { id, purpose })
                })
                .collect()
        })
        .unwrap_or_default()
}

// ── 自带 key 模式 ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbeItem {
    pub ok: bool,
    /// 前一项失败、这一项根本没发请求（界面显示「未检测」而不是红叉）
    pub skipped: bool,
    pub message: String,
    pub elapsed_ms: u64,
    /// 这次失败**值不值得再试一次**（0.1.34）。
    ///
    /// 只给日志和重试逻辑看：HTTP 400/401/403/404、地址格式错这类是**答案**，
    /// 再试十次也一样；超时、连接重置、429/5xx、200 但正文为空才是「这次运气不好」。
    /// 前端可以忽略这个字段。
    pub retryable: bool,
}

impl ProbeItem {
    fn skipped(why: &str) -> Self {
        Self {
            ok: false,
            skipped: true,
            message: why.to_string(),
            elapsed_ms: 0,
            retryable: false,
        }
    }

    fn passed(message: String, elapsed_ms: u64) -> Self {
        Self {
            ok: true,
            skipped: false,
            message,
            elapsed_ms,
            retryable: false,
        }
    }

    fn failed(message: String, elapsed_ms: u64, retryable: bool) -> Self {
        Self {
            ok: false,
            skipped: false,
            message,
            elapsed_ms,
            retryable,
        }
    }
}

// ── 检测重试（0.1.34） ──────────────────────────────────────────────────
//
// 用户 Mac 上实测：14:30:45 三项里对话失败，14:30:51 同一套地址与 key 三项全过。
// 两次都不是配置问题 —— 一次是推理模型把 16 个 token 全花在 reasoning 上、
// HTTP 200 但正文为空；另一次是上游偶发 429/5xx。这类失败重试一次大概率就过，
// 不该丢给用户再点一遍。
//
// **按单项重试**，不要把整个 `check_own_key` 包一层：那会把已经通过的连通、对话
// 重新发一遍，等待时间也会失控。

/// 首次失败后再试几次（最多 4 次尝试）。
const PROBE_MAX_RETRIES: usize = 3;
/// 读模型列表是「可选步骤」，少试一次，别让用户卡在这一步。
const LIST_MAX_RETRIES: usize = 2;
/// 每次重试前的等待。递增，给上游一点恢复时间。
const RETRY_DELAYS_MS: [u64; PROBE_MAX_RETRIES] = [800, 1500, 2500];
/// 整个检测（三项合计）的总时长上限。到点就用最后一次结果返回。
const PROBE_TOTAL_BUDGET: Duration = Duration::from_secs(60);
/// 单次 HTTP 请求上限。调用方传 30s 也压到 12s —— 一次探测等 30 秒没有意义。
const PROBE_REQUEST_TIMEOUT: Duration = Duration::from_secs(12);

/// 这些状态码是「这次不行、下次可能行」：限流与上游临时故障。
/// 400/401/403/404 不在此列 —— 那是配置或权限的答案，重试只会浪费用户时间。
fn retryable_status(status: u16) -> bool {
    matches!(status, 408 | 425 | 429 | 500 | 502 | 503 | 504)
}

fn probe_timeout(timeout: Duration) -> Duration {
    timeout.min(PROBE_REQUEST_TIMEOUT)
}

/// 这一次请求还能用多久。到点就只给 1ms，让请求立刻结束（总时长上限优先）。
fn remaining_timeout(timeout: Duration, deadline: Instant) -> Duration {
    let now = Instant::now();
    if now >= deadline {
        return Duration::from_millis(1);
    }
    timeout.min(deadline - now).max(Duration::from_millis(1))
}

/// 对**单个探测**做有限次重试。`attempt(i)` 里 i 从 0 开始。
///
/// 返回最后一项；如果重试过仍失败，message 会带上「已自动重试 N 次仍未通过：」，
/// 用户看到的最终原因因此是最后一次的真实原因，不是第一次的。
/// `sleep` 单独传进来是为了单测能在不真等 4.8 秒的情况下验证次数与上限。
fn retry_probe_with<F, S>(
    label: &str,
    max_retries: usize,
    deadline: Instant,
    mut attempt: F,
    mut sleep: S,
) -> ProbeItem
where
    F: FnMut(usize) -> ProbeItem,
    S: FnMut(Duration),
{
    let mut made = 0usize;
    // 只有在「已经失败、准备再试」之后才会 break，所以 break 时 last 一定被赋过值；
    // 声明成未初始化而不是 `None`，免得 clippy 判「初始值从未被读」。
    let mut last: ProbeItem;
    loop {
        let item = attempt(made);
        made += 1;
        crate::linfo!(
            "模型检测 · {} 第 {}/{} 次：ok={} skipped={} retryable={} 耗时 {}ms · {}",
            label,
            made,
            max_retries + 1,
            item.ok,
            item.skipped,
            item.retryable,
            item.elapsed_ms,
            item.message
        );
        if item.ok || !item.retryable {
            if item.ok {
                crate::linfo!("模型检测 · {} 通过（尝试 {} 次）", label, made);
            } else {
                crate::linfo!(
                    "模型检测 · {} 最终失败（不可重试，尝试 {} 次）",
                    label,
                    made
                );
            }
            return item;
        }
        last = item;
        if made > max_retries {
            break;
        }
        let delay = Duration::from_millis(
            RETRY_DELAYS_MS
                .get(made - 1)
                .copied()
                .unwrap_or(*RETRY_DELAYS_MS.last().unwrap()),
        );
        // 再等一轮就会越过总时长上限：不再发请求，直接把最后一次原因返回。
        if Instant::now() + delay >= deadline {
            crate::linfo!("模型检测 · {} 已到总时长上限，停止重试", label);
            break;
        }
        sleep(delay);
    }
    let mut item = last;
    let retries = made.saturating_sub(1);
    item.message = if retries > 0 {
        format!("已自动重试 {retries} 次仍未通过：{}", item.message)
    } else {
        format!("未重试（已达到总时长上限）：{}", item.message)
    };
    item.retryable = false;
    crate::linfo!(
        "模型检测 · {} 最终失败（尝试 {} 次）· {}",
        label,
        made,
        item.message
    );
    item
}

fn retry_probe<F>(label: &str, max_retries: usize, deadline: Instant, attempt: F) -> ProbeItem
where
    F: FnMut(usize) -> ProbeItem,
{
    retry_probe_with(label, max_retries, deadline, attempt, std::thread::sleep)
}

/// 对话响应里到底有没有「回复」。拆成纯函数是为了能单测：
/// 推理模型的 reasoning 可能非空而 content 为空，那仍然说明对话可达。
#[derive(Debug, PartialEq, Eq)]
enum ChatBody {
    Content(String),
    Reasoning(String),
    Empty,
}

fn parse_chat_body(v: &serde_json::Value) -> ChatBody {
    let Some(message) = v
        .get("choices")
        .and_then(|c| c.get(0))
        .and_then(|c| c.get("message"))
    else {
        return ChatBody::Empty;
    };
    let content = message
        .get("content")
        .and_then(|c| c.as_str())
        .unwrap_or("")
        .trim();
    if !content.is_empty() {
        return ChatBody::Content(content.to_string());
    }
    let reasoning = message
        .get("reasoning_content")
        .and_then(|c| c.as_str())
        .unwrap_or("")
        .trim();
    if !reasoning.is_empty() {
        return ChatBody::Reasoning(reasoning.to_string());
    }
    ChatBody::Empty
}

impl OwnKeyCheck {
    /// 「没有发请求」的结论（官方网关 / 稍后配置）。三项都标成未检测，
    /// 界面上不会出现假勾。
    pub fn without_probe(ok: bool, message: String, sanitize: bool, models: Vec<String>) -> Self {
        Self {
            ok,
            via: Some(if ok { "gateway" } else { "none" }.to_string()),
            message,
            schema_sanitize: sanitize,
            models,
            connectivity: ProbeItem::skipped("这一档没有发检测请求"),
            chat: ProbeItem::skipped("这一档没有发检测请求"),
            tools: ProbeItem::skipped("这一档没有发检测请求"),
            local: false,
            key_required: false,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnKeyCheck {
    pub ok: bool,
    /// 真跑通的那条路径：`models` 或 `chat`
    pub via: Option<String>,
    pub message: String,
    /// 建议打开的 schema 清洗（预设 / 模型名 / 主机名）
    pub schema_sanitize: bool,
    /// `/v1/models` 能列出来时，顺手把模型名列回去
    pub models: Vec<String>,
    /// ① 连通：拿到任何 HTTP 应答就算通（401 也算 —— 地址是可达的）
    pub connectivity: ProbeItem,
    /// ② 对话：真的发一条 `max_tokens=16` 的请求并读到非空正文
    pub chat: ProbeItem,
    /// ③ 工具调用：带一个最简工具定义，检查是否返回 `tool_calls`
    pub tools: ProbeItem,
    /// 这个地址是不是本机 / 私有网段（本机模型允许空 key 与 http://）
    pub local: bool,
    /// 这次检测用不用得上 key（本机模型为 false）
    pub key_required: bool,
}

/// 自带 key 模式的检测结果（只拉模型列表，不落任何配置）。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelListResult {
    pub ok: bool,
    pub message: String,
    pub models: Vec<String>,
}

/// DeepSeek 的 OpenAI 兼容接口对 JSON Schema 的支持有出入，要开 `LLM_SCHEMA_SANITIZE=1`
/// （方案 §5.4 明确要求）。判断依据是「主机名或模型名里出现 deepseek」——
/// 0.1.25 只看主机名，模型名带 deepseek（例如经聚合网关）时会漏。
pub fn needs_schema_sanitize(base_url: &str, model: &str) -> bool {
    let host = crate::http::host_of(base_url).to_ascii_lowercase();
    host.contains("deepseek") || model.to_ascii_lowercase().contains("deepseek")
}

/// 本机 / 私有网段地址：允许空 key 与 `http://`（Ollama、vLLM、LM Studio）。
pub fn is_local_base(base_url: &str) -> bool {
    let host = crate::http::host_of(base_url).to_ascii_lowercase();
    let host = host.split(':').next().unwrap_or(&host).to_string();
    if host == "localhost" || host == "host.docker.internal" || host == "::1" {
        return true;
    }
    if host.ends_with(".local") || host.ends_with(".internal") {
        return true;
    }
    if let Ok(ip) = host.parse::<std::net::IpAddr>() {
        return match ip {
            std::net::IpAddr::V4(v4) => v4.is_loopback() || v4.is_private() || v4.is_link_local(),
            std::net::IpAddr::V6(v6) => v6.is_loopback(),
        };
    }
    false
}

fn empty_check(sanitize: bool, local: bool, message: String) -> OwnKeyCheck {
    OwnKeyCheck {
        ok: false,
        via: None,
        message,
        schema_sanitize: sanitize,
        models: Vec::new(),
        connectivity: ProbeItem::skipped("没有发起请求"),
        chat: ProbeItem::skipped("没有发起请求"),
        tools: ProbeItem::skipped("没有发起请求"),
        local,
        key_required: !local,
    }
}

fn model_list_of(v: &serde_json::Value) -> Vec<String> {
    parse_models(v).into_iter().map(|m| m.id).collect()
}

/// 拉一次 `GET {base}/models`。成功返回模型名；失败给真实原因（不编）。
pub fn list_models(base_url: &str, api_key: &str, timeout: Duration) -> ModelListResult {
    let base = base_url.trim().trim_end_matches('/');
    if base.is_empty() {
        return ModelListResult {
            ok: false,
            message: "先填 BASE_URL。".into(),
            models: Vec::new(),
        };
    }
    if !base.starts_with("https://") && !base.starts_with("http://") {
        return ModelListResult {
            ok: false,
            message: "BASE_URL 要以 http:// 或 https:// 开头。".into(),
            models: Vec::new(),
        };
    }
    let local = is_local_base(base);
    if api_key.trim().is_empty() && !local {
        return ModelListResult {
            ok: false,
            message: "这个地址需要 API key 才能读取模型列表；本机模型才可以留空。".into(),
            models: Vec::new(),
        };
    }
    crate::redact::register_secret(api_key);
    let auth = format!("Bearer {}", api_key.trim());
    let host = crate::http::host_of(base);
    let deadline = Instant::now() + PROBE_TOTAL_BUDGET;
    let req_timeout = probe_timeout(timeout);
    let mut models: Vec<String> = Vec::new();
    let item = retry_probe("读取模型列表", LIST_MAX_RETRIES, deadline, |_| {
        let t0 = Instant::now();
        let to = remaining_timeout(req_timeout, deadline);
        match crate::http::get(&format!("{base}/models"), &[("Authorization", &auth)], to) {
            Ok(r) if r.ok() => {
                models = r.json().map(|v| model_list_of(&v)).unwrap_or_default();
                let ms = t0.elapsed().as_millis() as u64;
                if models.is_empty() {
                    ProbeItem::failed(
                        format!("{host} 返回了 200，但响应里没有模型列表。请手动填写模型名。"),
                        ms,
                        false,
                    )
                } else {
                    ProbeItem::passed(format!("从 {host} 读到 {} 个模型。", models.len()), ms)
                }
            }
            Ok(r) if r.status == 401 || r.status == 403 => ProbeItem::failed(
                format!(
                    "{host} 拒绝了这把 key（HTTP {}）：{}",
                    r.status,
                    first_line(&r.body)
                ),
                t0.elapsed().as_millis() as u64,
                false,
            ),
            Ok(r) if r.status == 404 => ProbeItem::failed(
                "这个服务没有提供 /models 接口，请手动填写模型名，然后检测三项。".into(),
                t0.elapsed().as_millis() as u64,
                false,
            ),
            Ok(r) if retryable_status(r.status) => ProbeItem::failed(
                format!("{host} 返回 HTTP {}：{}", r.status, first_line(&r.body)),
                t0.elapsed().as_millis() as u64,
                true,
            ),
            Ok(r) => ProbeItem::failed(
                format!("{host} 返回 HTTP {}：{}", r.status, first_line(&r.body)),
                t0.elapsed().as_millis() as u64,
                false,
            ),
            Err(e) => ProbeItem::failed(
                format!("连不上 {host}：{}", e.msg),
                t0.elapsed().as_millis() as u64,
                true,
            ),
        }
    });
    let ok = item.ok && !models.is_empty();
    crate::linfo!(
        "读取模型列表最终结果：ok={} 共 {} 个 · {}",
        ok,
        models.len(),
        item.message
    );
    ModelListResult {
        ok,
        message: item.message,
        models: if ok { models } else { Vec::new() },
    }
}

/// 自带 key 模式的**三项真实检测**（v0.1.26，与上游网页向导同一口径）：
///
/// 1. 连通：`GET {base}/models` —— 拿到任何 HTTP 应答就算地址可达；
/// 2. 对话：`POST {base}/chat/completions`，读到非空正文或非空 reasoning；
/// 3. 工具调用：带一个最简工具定义，检查响应里有没有 `tool_calls`。
///
/// 0.1.34 起**每项单独重试**（最多 3 次，0.8s / 1.5s / 2.5s，总时长 60 秒封顶）。
/// 用户 Mac 上同一套配置 6 秒内一次失败一次成功，根因是推理模型把 token 预算
/// 花在 reasoning 上、以及上游偶发 429/5xx —— 这些都是可重试的，不该让用户再点。
/// 重试全在 Rust 侧完成，前端只收到最终结果，所以界面上看不到中间失败。
///
/// 前一项失败就停（连不上还发对话请求只会白等三次超时），后面的项标成
/// `skipped` 并在界面上写「前一项失败，未检测」——不做假勾。
///
/// 本机模型（Ollama / vLLM）允许空 key，只做前两项；工具项标 `skipped`，
/// 卡片上写明「本机模型未做工具调用检测」。
pub fn check_own_key(base_url: &str, model: &str, api_key: &str, timeout: Duration) -> OwnKeyCheck {
    let r = check_own_key_inner(base_url, model, api_key, timeout);
    crate::linfo!(
        "模型检测最终结果：ok={} 连通={} 对话={} 工具={} · {}",
        r.ok,
        r.connectivity.ok,
        r.chat.ok,
        r.tools.ok,
        r.message
    );
    r
}

fn check_own_key_inner(
    base_url: &str,
    model: &str,
    api_key: &str,
    timeout: Duration,
) -> OwnKeyCheck {
    let base = base_url.trim().trim_end_matches('/');
    let model = model.trim();
    let local = is_local_base(base);
    let sanitize = needs_schema_sanitize(base, model);
    let key_required = !local;
    if base.is_empty() || model.is_empty() {
        return empty_check(sanitize, local, "BASE_URL 与模型名两项都要填。".into());
    }
    if !base.starts_with("https://") && !base.starts_with("http://") {
        return empty_check(
            sanitize,
            local,
            "BASE_URL 要以 http:// 或 https:// 开头（本机服务常用 http://）。".into(),
        );
    }
    if key_required && api_key.trim().is_empty() {
        return empty_check(
            sanitize,
            local,
            "这个地址需要 API key；本机模型（Ollama / vLLM）才可以留空。".into(),
        );
    }
    if !api_key.trim().is_empty() {
        crate::redact::register_secret(api_key);
    }
    let auth = format!("Bearer {}", api_key.trim());
    let host = crate::http::host_of(base);
    let deadline = Instant::now() + PROBE_TOTAL_BUDGET;
    let req_timeout = probe_timeout(timeout);

    // ① 连通。任何 4xx 都说明地址可达（401/403/404 是答案，不重试）；
    // 只有传输错误与 5xx/429 值得再来一次。
    let mut models: Vec<String> = Vec::new();
    let connectivity = retry_probe("连通", PROBE_MAX_RETRIES, deadline, |_| {
        let t0 = Instant::now();
        let to = remaining_timeout(req_timeout, deadline);
        models.clear();
        match crate::http::get(&format!("{base}/models"), &[("Authorization", &auth)], to) {
            Ok(r) => {
                let ms = t0.elapsed().as_millis() as u64;
                if r.ok() {
                    models = r.json().map(|v| model_list_of(&v)).unwrap_or_default();
                    let msg = if models.is_empty() {
                        format!("{host} 可达，但 /models 没有返回模型列表。")
                    } else {
                        format!("{host} 可达，读到 {} 个模型。", models.len())
                    };
                    ProbeItem::passed(msg, ms)
                } else if r.status == 401 || r.status == 403 {
                    ProbeItem::passed(
                        format!("{host} 可达，但这把 key 没有被接受（HTTP {}）。", r.status),
                        ms,
                    )
                } else if r.status == 404 {
                    ProbeItem::passed(format!("{host} 可达（该服务没有提供 /models 接口）。"), ms)
                } else if retryable_status(r.status) {
                    ProbeItem::failed(
                        format!(
                            "{host} 可达，但 /models 返回 HTTP {}：{}",
                            r.status,
                            first_line(&r.body)
                        ),
                        ms,
                        true,
                    )
                } else {
                    ProbeItem::passed(
                        format!("{host} 可达，但 /models 返回 HTTP {}。", r.status),
                        ms,
                    )
                }
            }
            Err(e) => ProbeItem::failed(
                format!("连不上 {host}：{}", e.msg),
                t0.elapsed().as_millis() as u64,
                true,
            ),
        }
    });

    if !connectivity.ok {
        let msg = connectivity.message.clone();
        return OwnKeyCheck {
            ok: false,
            via: None,
            message: msg,
            schema_sanitize: sanitize,
            models,
            chat: ProbeItem::skipped("连通失败，未检测"),
            tools: ProbeItem::skipped("连通失败，未检测"),
            connectivity,
            local,
            key_required,
        };
    }

    // ② 对话。max_tokens 从 16 提到 64 —— 推理模型会先花 token 想，再回答；
    // 重试时再抬到 128，但不无限加。正文为空但 reasoning 非空也算对话可达。
    let chat = retry_probe("对话", PROBE_MAX_RETRIES, deadline, |attempt| {
        let max_tokens = if attempt >= 2 { 128 } else { 64 };
        let t1 = Instant::now();
        let to = remaining_timeout(req_timeout, deadline);
        let chat_body = serde_json::json!({
            "model": model,
            "messages": [{"role": "user", "content": "只回复两个字：收到"}],
            "max_tokens": max_tokens,
        });
        match crate::http::post_json(
            &format!("{base}/chat/completions"),
            &[("Authorization", &auth)],
            &chat_body,
            to,
        ) {
            Ok(r) if r.ok() => {
                let ms = t1.elapsed().as_millis() as u64;
                match parse_chat_body(&r.json().unwrap_or(serde_json::Value::Null)) {
                    ChatBody::Content(text) => ProbeItem::passed(
                        format!("收到回复：{}", truncate(&text, 60)),
                        ms,
                    ),
                    ChatBody::Reasoning(_) => ProbeItem::passed(
                        "模型返回了推理内容（未返回正文），对话可达".into(),
                        ms,
                    ),
                    ChatBody::Empty => ProbeItem::failed(
                        format!(
                            "上游回了 200，但正文为空（max_tokens={max_tokens}，可能被推理过程吃光）。"
                        ),
                        ms,
                        true,
                    ),
                }
            }
            Ok(r) if retryable_status(r.status) => ProbeItem::failed(
                format!("{} 返回 HTTP {}：{}", host, r.status, first_line(&r.body)),
                t1.elapsed().as_millis() as u64,
                true,
            ),
            Ok(r) => ProbeItem::failed(
                format!("{} 返回 HTTP {}：{}", host, r.status, first_line(&r.body)),
                t1.elapsed().as_millis() as u64,
                false,
            ),
            Err(e) => ProbeItem::failed(
                format!("对话请求失败：{}", e.msg),
                t1.elapsed().as_millis() as u64,
                true,
            ),
        }
    });

    if !chat.ok {
        let msg = chat.message.clone();
        return OwnKeyCheck {
            ok: false,
            via: None,
            message: msg,
            schema_sanitize: sanitize,
            models,
            connectivity,
            chat,
            tools: ProbeItem::skipped("对话失败，未检测"),
            local,
            key_required,
        };
    }

    // ③ 工具调用。本机模型空 key 时跳过：很多本地模型没开 function calling，
    // 但用它聊天完全正常，不该因此把整条安装卡住。
    if key_required || !api_key.trim().is_empty() {
        let tools = serde_json::json!([{
            "type": "function",
            "function": {
                "name": "hunter_setup_probe_quote",
                "description": "查询某只股票的最新价格。用户问到股价时必须调用它。",
                "parameters": {
                    "type": "object",
                    "properties": {"code": {"type": "string", "description": "股票代码，如 600519"}},
                    "required": ["code"]
                }
            }
        }]);
        let tool_item = retry_probe("工具调用", PROBE_MAX_RETRIES, deadline, |_| {
            let t2 = Instant::now();
            let to = remaining_timeout(req_timeout, deadline);
            let tool_body = serde_json::json!({
                "model": model,
                "messages": [{"role": "user", "content": "查一下 600519 现在的股价。你必须调用工具，不要凭记忆回答。"}],
                "tools": tools,
                "tool_choice": "auto",
                "max_tokens": 256,
            });
            match crate::http::post_json(
                &format!("{base}/chat/completions"),
                &[("Authorization", &auth)],
                &tool_body,
                to,
            ) {
                Ok(r) if r.ok() => {
                    let names = tool_call_names(&r.json().unwrap_or(serde_json::Value::Null));
                    let ms = t2.elapsed().as_millis() as u64;
                    if names.iter().any(|n| n == "hunter_setup_probe_quote") {
                        ProbeItem::passed("模型正确调用了工具。".into(), ms)
                    } else if names.is_empty() {
                        // 模型这次没调，可能下次会调 —— 可重试。
                        ProbeItem::failed(
                            "模型没有调用工具，直接用文字回答了。行情、K 线与深度分析都依赖工具调用，这个模型用不了。".into(),
                            ms,
                            true,
                        )
                    } else {
                        // 调了但名字不对，通常是网关改写了工具定义，重试也不会变。
                        ProbeItem::failed(
                            format!(
                                "模型调用了工具，但名字不对（{}）。这通常说明网关改写了工具定义。",
                                names.join(", ")
                            ),
                            ms,
                            false,
                        )
                    }
                }
                Ok(r) if retryable_status(r.status) => ProbeItem::failed(
                    format!("{} 返回 HTTP {}：{}", host, r.status, first_line(&r.body)),
                    t2.elapsed().as_millis() as u64,
                    true,
                ),
                Ok(r) => ProbeItem::failed(
                    format!("{} 返回 HTTP {}：{}", host, r.status, first_line(&r.body)),
                    t2.elapsed().as_millis() as u64,
                    false,
                ),
                Err(e) => ProbeItem::failed(
                    format!("工具调用请求失败：{}", e.msg),
                    t2.elapsed().as_millis() as u64,
                    true,
                ),
            }
        });
        let ok = connectivity.ok && chat.ok && tool_item.ok;
        let message = if ok {
            "三项检测通过：连通、对话、工具调用。".to_string()
        } else {
            tool_item.message.clone()
        };
        return OwnKeyCheck {
            ok,
            via: if ok { Some("chat".into()) } else { None },
            message,
            schema_sanitize: sanitize,
            models,
            connectivity,
            chat,
            tools: tool_item,
            local,
            key_required,
        };
    }

    // 本机模型 + 空 key：只做两项
    OwnKeyCheck {
        ok: true,
        via: Some("chat".into()),
        message: "本机模型连通、对话正常（工具调用未检测）。".into(),
        schema_sanitize: sanitize,
        models,
        connectivity,
        chat,
        tools: ProbeItem::skipped("本机模型未做工具调用检测"),
        local,
        key_required,
    }
}

/// 从响应体里读 `tool_calls[].function.name`（少数网关回旧的 `function_call`）。
fn tool_call_names(v: &serde_json::Value) -> Vec<String> {
    let Some(msg) = v
        .get("choices")
        .and_then(|c| c.get(0))
        .and_then(|c| c.get("message"))
    else {
        return Vec::new();
    };
    let mut out = Vec::new();
    if let Some(calls) = msg.get("tool_calls").and_then(|c| c.as_array()) {
        for c in calls {
            if let Some(n) = c
                .get("function")
                .and_then(|f| f.get("name"))
                .and_then(|n| n.as_str())
            {
                out.push(n.to_string());
            }
        }
    }
    if let Some(n) = msg
        .get("function_call")
        .and_then(|f| f.get("name"))
        .and_then(|n| n.as_str())
    {
        out.push(n.to_string());
    }
    out
}

/// 429 时该等几秒。先看响应头 `retry-after`，再看响应体里的 `error.retry_after`。
///
/// I2 实测的真实 429（把 `POST /v1/chat/completions` 一分钟打到第 21 次）：
///
/// ```text
/// HTTP/1.1 429 Too Many Requests
/// retry-after: 60
/// {"error":{"message":"请求太频繁了：每分钟最多 20 次，这一分钟已经第 21 次。…",
///           "type":"rate_limit_error","code":"rate_limited","param":null,"retry_after":60}}
/// ```
///
/// 两处都读是因为它们是两个不同的东西（HTTP 头 / 业务体），谁都可能先变。
/// 两处都读不出来就由调用方按 60 兜底 —— 那是网关自报的窗口长度。
fn retry_after(r: &crate::http::Resp) -> Option<i64> {
    if let Some(v) = r.header("retry-after").and_then(|v| v.trim().parse().ok()) {
        return Some(v);
    }
    r.json()?
        .get("error")?
        .get("retry_after")?
        .as_i64()
        .filter(|n| *n > 0)
}

fn first_line(body: &str) -> String {
    let b = body.trim();
    // 网关的错误体是 {"error":{"message":"…"}}，直接把 message 拎出来最好读
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(b) {
        if let Some(m) = v
            .get("error")
            .and_then(|e| e.get("message"))
            .and_then(|m| m.as_str())
        {
            return truncate(m, 200);
        }
        if let Some(m) = v.get("message").and_then(|m| m.as_str()) {
            return truncate(m, 200);
        }
    }
    truncate(b.lines().next().unwrap_or(""), 200)
}

fn truncate(s: &str, n: usize) -> String {
    if s.chars().count() <= n {
        s.to_string()
    } else {
        format!("{}…", s.chars().take(n).collect::<String>())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_格式判断() {
        // 43 位、hunt_tools_ 开头（编造的假 key）
        let good = "hunt_tools_q6sKaaaaaaaaaaaaaaaaaaaaaaaaQMo2";
        assert_eq!(good.len(), 43);
        assert!(key_shape_ok(good));

        assert!(!key_shape_ok(""), "空串");
        assert!(!key_shape_ok("sk-totally-wrong-format-123"), "别家的前缀");
        assert!(!key_shape_ok("hunt_tools_short"), "长度不够");
        assert!(!key_shape_ok(&format!("{good}x")), "多一位");
        assert!(
            !key_shape_ok(
                &"hunt_tools_"
                    .chars()
                    .chain(std::iter::repeat('中').take(11))
                    .collect::<String>()
            ),
            "非 ASCII"
        );
    }

    #[test]
    fn 格式错时不发请求并给出位数() {
        let r = check_key("sk-wrong", Duration::from_secs(1));
        assert!(!r.valid);
        assert_eq!(r.reason, KeyReason::Malformed);
        assert_eq!(r.code.as_deref(), Some("E_KEY_INVALID"));
        let m = r.message.unwrap();
        assert!(m.contains("hunt_tools_"), "{m}");
        assert!(m.contains("8 位"), "要告诉用户他填了几位：{m}");
    }

    #[test]
    fn 额度响应解析用的是_m0_实测的真实响应体() {
        let v: serde_json::Value = serde_json::from_str(
            r#"{"ok":true,"used_today":115,"limit_daily":300000,"remaining":299885,
                "reset_at":"2026-09-20T00:00:00+08:00","reset_tz":"Asia/Shanghai",
                "rate_per_min":20,"max_concurrency":4,"unit":"token","enabled":true,
                "exhausted":false,"global_exhausted":false}"#,
        )
        .unwrap();
        let q = parse_quota(&v).unwrap();
        assert_eq!(q.used_today, 115);
        assert_eq!(q.limit_daily, 300_000);
        assert_eq!(q.remaining, 299_885);
        assert_eq!(q.reset_at.as_deref(), Some("2026-09-20T00:00:00+08:00"));
        assert_eq!(q.rpm, Some(20));
        assert_eq!(q.concurrency, Some(4));
        assert!(!q.exhausted);
    }

    #[test]
    fn 额度用尽时_quota_接口回的仍然是_200() {
        // I1 实测：把测试 key 的日额度压到 1 token 之后，`GET /quota` **不是 402**，
        // 而是 200 + `exhausted: true`。402 只出现在 `POST /v1/chat/completions` 上。
        // 下面这一段是当时真实抓到的响应体，一个字没改。
        let v: serde_json::Value = serde_json::from_str(
            r#"{"ok":true,"used_today":170206,"limit_daily":1,"remaining":0,"exhausted":true,
                "reset_at":"2026-09-21T00:00:00+08:00","reset_tz":"Asia/Shanghai",
                "rate_per_min":20,"max_concurrency":4,
                "unit":"token（输入 + 含 thinking 的输出）","enabled":true,"global_exhausted":false}"#,
        )
        .unwrap();
        let q = parse_quota(&v).unwrap();
        assert!(q.exhausted, "额度用尽必须认出来，否则装完才发现对话被拒");
        assert_eq!(q.remaining, 0);
        assert_eq!(q.limit_daily, 1);
    }

    /// 待办池 P1-11：I2 把限流真打了一次（并发 4 × 7 批，28 次压进十几秒），
    /// 下面用的就是当时抓到的响应头与响应体原文，一个字没改。
    #[test]
    fn 限流_429_能读出要等多久() {
        use std::collections::HashMap;
        let body = r#"{"error":{"message":"请求太频繁了：每分钟最多 20 次，这一分钟已经第 21 次。等一分钟再试即可；如果是脚本在批量跑，请自行加个间隔。","type":"rate_limit_error","code":"rate_limited","param":null,"retry_after":60}}"#;

        // 响应头里有 retry-after
        let mut h = HashMap::new();
        h.insert("retry-after".to_string(), "60".to_string());
        let r = crate::http::Resp {
            status: 429,
            headers: h,
            body: body.to_string(),
        };
        assert_eq!(retry_after(&r), Some(60));

        // 头没了也要能从体里读出来
        let r2 = crate::http::Resp {
            status: 429,
            headers: HashMap::new(),
            body: body.to_string(),
        };
        assert_eq!(retry_after(&r2), Some(60));

        // 两处都没有时返回 None，由调用方兜底成 60
        let r3 = crate::http::Resp {
            status: 429,
            headers: HashMap::new(),
            body: "{}".to_string(),
        };
        assert_eq!(retry_after(&r3), None);
    }

    /// 限流绝不能显示成「这把 key 无效」—— 那会让用户去重新申请一把根本不需要的 key。
    #[test]
    fn 限流的文案里不许说_key_有问题() {
        let t = Code::RateLimited.title();
        assert!(!t.contains("key"), "{t}");
        assert_ne!(Code::RateLimited.as_str(), Code::KeyInvalid.as_str());
    }

    #[test]
    fn 重置时间上屏前会被整理成人话() {
        assert_eq!(
            pretty_reset("2026-09-21T00:00:00+08:00"),
            "2026-09-21 00:00（上海）"
        );
        // 认不出来的格式原样返回，不猜
        assert_eq!(pretty_reset("明天"), "明天");
        assert_eq!(pretty_reset("2026-09-21"), "2026-09-21");
        assert_eq!(pretty_reset("2026-09-21T0"), "2026-09-21T0");
    }

    #[test]
    fn 千分位与界面上别处一致() {
        assert_eq!(thousands(300000), "300,000");
        assert_eq!(thousands(304144), "304,144");
        assert_eq!(thousands(0), "0");
        assert_eq!(thousands(999), "999");
        assert_eq!(thousands(1000), "1,000");
        assert_eq!(thousands(-1234567), "-1,234,567");
        assert_eq!(thousands(i64::MIN), "-9,223,372,036,854,775,808");
    }

    #[test]
    fn 额度用尽的提醒里数字带千分位_并且句子读得通() {
        let q = QuotaInfo {
            used_today: 304144,
            limit_daily: 300000,
            remaining: 0,
            reset_at: Some("2026-09-21T00:00:00+08:00".into()),
            rpm: Some(20),
            concurrency: Some(4),
            exhausted: true,
        };
        let hint = q.reset_hint().expect("网关给了 reset_at");
        assert_eq!(hint, "2026-09-21 00:00（上海）");
        let msg = format!("额度在 {hint}重置。");
        // I3 回归截图上看出来的两处：裸数字、以及「（上海） 重置」中间多一个空格
        assert!(!msg.contains("） 重"), "中文右括号后面不该再空一格：{msg}");
        assert_eq!(thousands(q.used_today), "304,144");
    }

    #[test]
    fn 网关没给_exhausted_字段时按剩余量兜底() {
        let v: serde_json::Value =
            serde_json::from_str(r#"{"used_today":300000,"limit_daily":300000,"remaining":0}"#)
                .unwrap();
        assert!(parse_quota(&v).unwrap().exhausted);

        let v2: serde_json::Value =
            serde_json::from_str(r#"{"used_today":1,"limit_daily":300000,"remaining":299999}"#)
                .unwrap();
        assert!(!parse_quota(&v2).unwrap().exhausted);

        // 上限读不到（0）时不能一口咬定「用完了」—— 那是「不知道」，不是「用完」
        let v3: serde_json::Value = serde_json::from_str(r#"{"used_today":5}"#).unwrap();
        assert!(!parse_quota(&v3).unwrap().exhausted);
    }

    #[test]
    fn 模型列表解析用的是_m0_实测的真实响应体() {
        let v: serde_json::Value = serde_json::from_str(
            r#"{"object":"list","data":[
               {"id":"hunter-chat","object":"model","description":"默认对话与工具调用 · 快、便宜","display_name":"Gemini 3.8 Flash"},
               {"id":"hunter-deep","object":"model","description":"深度分析与长任务 · 更强但更贵","display_name":"Gemini 3.1 Pro"}]}"#,
        )
        .unwrap();
        let m = parse_models(&v);
        assert_eq!(m.len(), 2);
        assert_eq!(m[0].id, "hunter-chat", "不是方案里写的 hunter-default");
        assert_eq!(m[1].id, "hunter-deep");
        assert!(m[0].purpose.contains("对话"));
    }

    #[test]
    fn 网关的错误体能拎出_message() {
        let body = r#"{"error":{"message":"这个地址是 HunterCode 的内置模型额度网关，需要一把 Hunter 平台 key 才能用。","type":"invalid_api_key","code":"hunter_key_required"}}"#;
        assert!(first_line(body).starts_with("这个地址是 HunterCode"));
        // 数据网关是扁平结构（M0 §1.4 的注），也要能吃
        assert_eq!(
            first_line(r#"{"error":"hunter_key_required","message":"不在白名单里"}"#),
            "不在白名单里"
        );
        assert_eq!(first_line("plain text\nsecond line"), "plain text");
    }

    #[test]
    fn deepseek_自动开_schema_sanitize() {
        assert!(needs_schema_sanitize("https://api.deepseek.com/v1", "x"));
        assert!(needs_schema_sanitize("https://API.DeepSeek.com/v1/", "x"));
        // v0.1.26：主机名不认识、但模型名带 deepseek（经聚合网关）也要建议打开
        assert!(needs_schema_sanitize(
            "https://gw.example.com/v1",
            "deepseek-v4-pro"
        ));
        assert!(!needs_schema_sanitize("https://api.openai.com/v1", "gpt-5"));
        assert!(!needs_schema_sanitize(
            "https://dashscope.aliyuncs.com/compatible-mode/v1",
            "qwen-max"
        ));
        // 只看主机名 / 模型名：路径里带 deepseek 不算
        assert!(!needs_schema_sanitize(
            "https://gw.example.com/deepseek/v1",
            "x"
        ));
    }

    #[test]
    fn 本机地址允许空_key_并识别私有网段() {
        assert!(is_local_base("http://host.docker.internal:11434/v1"));
        assert!(is_local_base("http://localhost:8000/v1"));
        assert!(is_local_base("http://127.0.0.1:1234/v1"));
        assert!(is_local_base("http://192.168.1.9:8000/v1"));
        assert!(is_local_base("http://10.0.0.2:8000/v1"));
        assert!(is_local_base("http://172.20.0.3:8000/v1"));
        assert!(!is_local_base("https://api.deepseek.com/v1"));
        assert!(
            !is_local_base("https://172.200.0.3/v1"),
            "172.200 不是私有段"
        );
    }

    #[test]
    fn 自带_key_地址与模型必填_key_只在非本机时必填() {
        let r = check_own_key("", "", "", Duration::from_millis(1));
        assert!(!r.ok);
        assert!(r.message.contains("两项都要填"), "{}", r.message);

        let r = check_own_key(
            "api.deepseek.com/v1",
            "deepseek-chat",
            "sk-x",
            Duration::from_millis(1),
        );
        assert!(!r.ok);
        assert!(r.message.contains("http://"), "{}", r.message);
        assert!(r.schema_sanitize, "deepseek 的判断不该受这个早退影响");

        // 非本机、空 key：本地就拒绝，不发请求
        let r = check_own_key(
            "https://api.deepseek.com/v1",
            "deepseek-chat",
            "",
            Duration::from_millis(1),
        );
        assert!(!r.ok);
        assert!(r.message.contains("需要 API key"), "{}", r.message);
        assert!(r.key_required);
        assert!(r.connectivity.skipped, "本地拒绝时不该发请求");

        // 本机、空 key：允许走到网络那一步（这里不发请求，只验证前置判断）
        let r = check_own_key(
            "http://host.docker.internal:11434/v1",
            "qwen2.5",
            "",
            Duration::from_millis(1),
        );
        assert!(r.local);
        assert!(!r.key_required);
        assert!(!r.connectivity.skipped, "本机空 key 应该真的去试连通");
    }

    #[test]
    fn 工具调用结果解析() {
        let v: serde_json::Value = serde_json::from_str(
            r#"{"choices":[{"message":{"tool_calls":[{"function":{"name":"hunter_setup_probe_quote"}}]}}]}"#,
        )
        .unwrap();
        assert_eq!(tool_call_names(&v), vec!["hunter_setup_probe_quote"]);

        let old: serde_json::Value = serde_json::from_str(
            r#"{"choices":[{"message":{"function_call":{"name":"hunter_setup_probe_quote"}}}]}"#,
        )
        .unwrap();
        assert_eq!(tool_call_names(&old), vec!["hunter_setup_probe_quote"]);

        let none: serde_json::Value =
            serde_json::from_str(r#"{"choices":[{"message":{"content":"600519 是 1500"}}]}"#)
                .unwrap();
        assert!(tool_call_names(&none).is_empty());
    }

    #[test]
    fn 可重试状态码只覆盖临时故障() {
        for s in [408, 425, 429, 500, 502, 503, 504] {
            assert!(retryable_status(s), "HTTP {s} 应该可重试");
        }
        for s in [400, 401, 403, 404, 409, 422] {
            assert!(!retryable_status(s), "HTTP {s} 是答案，不该重试");
        }
    }

    #[test]
    fn 对话正文解析接受正文与推理内容() {
        let content: serde_json::Value =
            serde_json::from_str(r#"{"choices":[{"message":{"content":"  收到  "}}]}"#).unwrap();
        assert_eq!(parse_chat_body(&content), ChatBody::Content("收到".into()));

        // 推理模型：content 为空、reasoning_content 非空 —— 对话仍然可达
        let reasoning: serde_json::Value = serde_json::from_str(
            r#"{"choices":[{"message":{"content":"","reasoning_content":"让我想一想"}}]}"#,
        )
        .unwrap();
        assert_eq!(
            parse_chat_body(&reasoning),
            ChatBody::Reasoning("让我想一想".into())
        );

        // 两个都为空：这是可重试的「预算被吃光」，不是通过
        let empty: serde_json::Value =
            serde_json::from_str(r#"{"choices":[{"message":{"content":"   "}}]}"#).unwrap();
        assert_eq!(parse_chat_body(&empty), ChatBody::Empty);
        assert_eq!(
            parse_chat_body(&serde_json::Value::Null),
            ChatBody::Empty,
            "没有 choices 时不能当成功"
        );
    }

    #[test]
    fn 单项重试最多四次尝试且最终原因取最后一次() {
        let mut calls = 0;
        let r = retry_probe_with(
            "对话",
            PROBE_MAX_RETRIES,
            Instant::now() + Duration::from_secs(60),
            |_| {
                calls += 1;
                ProbeItem::failed(format!("第 {calls} 次 HTTP 503"), 3, true)
            },
            |_| {},
        );
        assert_eq!(calls, 4, "首次 + 3 次重试");
        assert!(!r.ok);
        assert!(
            r.message
                .starts_with("已自动重试 3 次仍未通过：第 4 次 HTTP 503"),
            "{}",
            r.message
        );
    }

    #[test]
    fn 不可重试的失败只发一次() {
        let mut calls = 0;
        let r = retry_probe_with(
            "对话",
            PROBE_MAX_RETRIES,
            Instant::now() + Duration::from_secs(60),
            |_| {
                calls += 1;
                ProbeItem::failed("401 key 不对".into(), 5, false)
            },
            |_| {},
        );
        assert_eq!(calls, 1);
        assert_eq!(r.message, "401 key 不对", "不该把「已重试」加到确定失败上");
    }

    #[test]
    fn 重试成功时消息保持原样() {
        let mut calls = 0;
        let r = retry_probe_with(
            "工具调用",
            PROBE_MAX_RETRIES,
            Instant::now() + Duration::from_secs(60),
            |i| {
                calls += 1;
                if i < 2 {
                    ProbeItem::failed("模型这次没调工具".into(), 9, true)
                } else {
                    ProbeItem::passed("模型正确调用了工具。".into(), 11)
                }
            },
            |_| {},
        );
        assert_eq!(calls, 3);
        assert!(r.ok);
        assert_eq!(
            r.message, "模型正确调用了工具。",
            "UI 不该出现「重试了 N 次」"
        );
    }

    #[test]
    fn 总时长到点就不再重试() {
        let past = Instant::now() - Duration::from_secs(1);
        let mut calls = 0;
        let r = retry_probe_with(
            "工具调用",
            PROBE_MAX_RETRIES,
            past,
            |_| {
                calls += 1;
                ProbeItem::failed("超时".into(), 2, true)
            },
            |_| {},
        );
        assert_eq!(calls, 1, "总预算已过，不再发第二次");
        assert!(
            r.message.starts_with("未重试（已达到总时长上限）"),
            "{}",
            r.message
        );

        // 读列表只重试 2 次（共 3 次尝试）
        let mut list_calls = 0;
        let _ = retry_probe_with(
            "读取模型列表",
            LIST_MAX_RETRIES,
            Instant::now() + Duration::from_secs(60),
            |_| {
                list_calls += 1;
                ProbeItem::failed("503".into(), 1, true)
            },
            |_| {},
        );
        assert_eq!(list_calls, 3);
    }

    #[test]
    fn 单次请求超时压到十二秒() {
        assert_eq!(
            probe_timeout(Duration::from_secs(30)),
            Duration::from_secs(12)
        );
        assert_eq!(
            probe_timeout(Duration::from_millis(1)),
            Duration::from_millis(1)
        );
    }

    #[test]
    fn 常量与_m0_实测一致() {
        assert_eq!(LLM_BASE_URL, "https://hunter.agentpit.io/api/saas/llm/v1");
        assert_eq!(DEFAULT_MODEL, "hunter-chat");
        assert_eq!(KEY_PREFIX, "hunt_tools_");
        assert_eq!(KEY_LEN, 43);
    }
}
