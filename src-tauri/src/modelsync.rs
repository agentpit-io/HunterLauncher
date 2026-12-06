//! 把用户选好的模型写进**网页的运行时配置**（v0.1.30）。
//!
//! ## 这一条修的是什么
//!
//! 2026-12-06 用户反馈：选了 DeepSeek、部署成功，`~/.hunter/app/.env` 里
//! `LLM_BASE_URL / LLM_DEFAULT_MODEL / LLM_API_KEY` 全是空，网页首启向导又把人
//! 弹回 `/setup`，等于打不开。
//!
//! 根因在「网页管理」这条默认路径上：上游的规则是
//! **环境变量非空 → 网页配置被锁**，所以 `web_manage = true` 时启动器把 `.env`
//! 留空是对的；但它**没有把模型写进网页的数据库**，而上游判断「配好了没有」的
//! 硬条件是 `configured = bool(base_url and api_key and model)`。两头都空，
//! 网页自然一直认为没配置。
//!
//! 本机模型（Ollama 等）还多一层死路：它本来不需要 key，可上游把「key 为空」
//! 当成没配置；同时只要 `.env` 里写了地址和模型，网页向导又显示「已锁定」，
//! 于是 Chat 被弹回 `/setup`、`/setup` 说已锁定 —— **来回弹**。
//!
//! ## 两条路，优先数据库
//!
//! 1. **写网页数据库**（首选）：`GET /api/setup/status` → `POST /llm/test`
//!    → `PUT /llm` → `POST /apply` → `POST /complete`。写进去之后网页里还能继续
//!    换模型，这正是 `web_manage = true` 的本意。
//! 2. **降级写 `.env`**：接口 401 / 409 / 超时 / 结构不认识，或三项检测不过
//!    （典型是本机小模型没有工具调用能力），就写 `.env` 并重建
//!    api / llm-shim / 对话引擎。网页能进得去，但暂时不能在网页里换模型。
//!
//! 本机地址在两种情况下都会改写成容器视角（`host.docker.internal`），
//! 因为探测与对话都发生在容器里；启动器自己在宿主机上的连通性检测不走这里。
//!
//! ## 幂等与「不覆盖」
//!
//! - 自动模式（安装完成 / 启动器启动 / 升级后）先读 status：
//!   `configured = true` 且地址、模型与本次选择一致 → 直接跳过，不测试、不重建。
//! - 网页里已经配了**别的**模型 → 自动模式保持网页的，只写一条日志与界面说明。
//! - 用户手动点「把当前模型写入网页」（[`SyncMode::Force`]）才会覆盖。

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};

use crate::compose;
use crate::config::{self, LauncherConfig};
use crate::err::{AppError, AppResult, Code};
use crate::flow::{self, AppState};
use crate::{linfo, lwarn};

/// 普通接口（status / apply / complete）的超时。
const HTTP_TIMEOUT: Duration = Duration::from_secs(12);
/// 三项检测要真的打一次上游，本机小模型可能很慢。
const TEST_TIMEOUT: Duration = Duration::from_secs(90);
/// 降级后重建 api / llm-shim / 对话引擎的等待上限。
const RECREATE_TIMEOUT: Duration = Duration::from_secs(180);

/// 自动：只在网页「还没配置」时补写，绝不覆盖网页里已有的模型。
/// 强制：用户明确要求「把当前模型写入网页」，已存在别的模型也覆盖。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum SyncMode {
    Auto,
    Force,
}

/// 这一次同步最后走了哪条路。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum SyncVia {
    /// 网页里已经是同一个模型，什么都没做。
    AlreadyConfigured,
    /// 写进了网页数据库（网页里还能继续换模型）。
    Database,
    /// 写进了 `.env`（网页里暂时不能换模型）。
    EnvFallback,
    /// 模式是「稍后配置」、没选模型、没有 key 等，本来就不该写。
    Skipped,
    /// 容器没在跑，等它起来再说。
    NotRunning,
    /// 云模型的 key 不在内存里，也没在 `.env` 里，没法写。
    NeedsKey,
}

impl SyncVia {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::AlreadyConfigured => "already-configured",
            Self::Database => "database",
            Self::EnvFallback => "env-fallback",
            Self::Skipped => "skipped",
            Self::NotRunning => "not-running",
            Self::NeedsKey => "needs-key",
        }
    }
}

/// 写给界面 / 日志 / 命令返回值的一份结果。**不含任何 key**。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncOutcome {
    /// 网页现在能不能用（`AlreadyConfigured` / `Database` / `EnvFallback` 为真）。
    pub ok: bool,
    pub via: SyncVia,
    pub via_label: String,
    pub message: String,
    pub base_url: String,
    pub model: String,
    /// 过程里的补充说明（检测了多久、热推成没成之类的），界面可以折叠显示。
    pub details: Vec<String>,
}

impl SyncOutcome {
    fn new(ok: bool, via: SyncVia, message: impl Into<String>) -> Self {
        Self {
            ok,
            via,
            via_label: via.as_str().to_string(),
            message: message.into(),
            base_url: String::new(),
            model: String::new(),
            details: Vec::new(),
        }
    }

    fn with_target(mut self, t: &Target) -> Self {
        self.base_url = t.base_url.clone();
        self.model = t.model.clone();
        self
    }
}

/// 这一次要写进网页 / `.env` 的那套配置（地址已经是容器视角）。
#[derive(Debug, Clone)]
struct Target {
    base_url: String,
    model: String,
    api_key: String,
    sanitize: bool,
    builtin: bool,
    agent_models: BTreeMap<String, String>,
}

impl Target {
    /// 日志里只写主机名，绝不写完整地址（query 里可能有凭证）。
    fn host(&self) -> String {
        crate::http::host_of(&self.base_url)
    }
}

/// 网页 `/api/setup/status` 里我们关心的字段。
#[derive(Debug, Clone, PartialEq, Eq)]
struct Status {
    authed: bool,
    configured: bool,
    source: String,
    base_url: String,
    model: String,
    env_locked: bool,
}

/// 把当前配置解析成要写的那套模型。`Err` 里是**给人看的不写理由**。
fn target_for(state: &AppState, cfg: &LauncherConfig) -> Result<Target, String> {
    match cfg.model.mode.as_str() {
        "later" => Err("模型设置为「稍后配置」，不往网页里写。".to_string()),
        "own" => {
            let base = cfg.model.base_url.trim().trim_end_matches('/');
            let model = cfg.model.model.trim();
            if base.is_empty() || model.is_empty() {
                return Err("还没有选好模型地址和模型名，先不往网页里写。".to_string());
            }
            // key 的读取顺序：内存 → `.env` 里上一次写进去的那把。
            // 网页管理模式下 `.env` 本来是空的，所以启动器重启之后只有
            // 本机模型（不需要真 key）还能自动补写；云模型需要用户重新选一次。
            //
            // `.env` 那把只在**地址没变**时沿用 —— 换了服务商还用旧 key 只会得到 401。
            // 比较的是容器视角地址：本机模型写进 `.env` 的本来就是改写后的那个。
            let base_view = config::container_view_url(base);
            let mut key = state
                .own_key
                .lock()
                .ok()
                .and_then(|g| g.clone())
                .unwrap_or_default();
            if key.trim().is_empty() {
                let env = config::parse_env_file(&crate::paths::env_file());
                let same_base = env
                    .get("LLM_BASE_URL")
                    .map(|b| b.trim().trim_end_matches('/') == base_view)
                    .unwrap_or(false);
                if same_base {
                    key = env.get("LLM_API_KEY").cloned().unwrap_or_default();
                }
            }
            if key.trim().is_empty() {
                if config::is_local_model_base(base) {
                    key = config::LOCAL_MODEL_KEY_PLACEHOLDER.to_string();
                } else {
                    return Err("这把云模型的 key 不在启动器内存里，也没有留在 .env 里。\
                         请在设置页重新点一次「切换」，把它写进网页。"
                        .to_string());
                }
            }
            Ok(Target {
                base_url: base_view,
                model: model.to_string(),
                api_key: key.trim().to_string(),
                sanitize: cfg.model.schema_sanitize,
                builtin: false,
                agent_models: cfg.model.agent_models.clone(),
            })
        }
        _ => {
            // 官方内置额度网关：没有官方 key 就不能写，否则一定 401。
            let key = state.hunter_key().unwrap_or_default();
            if key.trim().is_empty() {
                return Err("这台机器上没有官方 key，网页配置保持原样。".to_string());
            }
            Ok(Target {
                base_url: config::container_view_url(crate::gateway::LLM_BASE_URL),
                model: crate::gateway::DEFAULT_MODEL.to_string(),
                api_key: key,
                sanitize: false,
                builtin: true,
                agent_models: BTreeMap::new(),
            })
        }
    }
}

/// 主入口。`Ok` 里永远是**一份可以照实展示的结果**；只有 `.env` 都写不下去
/// 这种真正的故障才返回 `Err`。
pub fn sync(state: &AppState, mode: SyncMode) -> AppResult<SyncOutcome> {
    let cfg = state.config();
    if cfg.model.mode == "later" {
        return Ok(SyncOutcome::new(
            false,
            SyncVia::Skipped,
            "模型设置为「稍后配置」，装完在网页首启向导里选。",
        ));
    }
    // 明确由 `.env` 管理的机器：网页已经能用了，数据库那条路不该插手。
    // 要改成网页管理，走设置页的「改为网页管理」。
    if !cfg.model.web_manage && !cfg.model.web_env_fallback {
        return Ok(SyncOutcome::new(
            false,
            SyncVia::Skipped,
            "当前模型由 .env 管理，网页里直接可用；要改成网页管理，请在设置页点「改为网页管理」。",
        ));
    }

    let target = match target_for(state, &cfg) {
        Ok(t) => t,
        Err(why) => return Ok(SyncOutcome::new(false, SyncVia::Skipped, why)),
    };

    if !compose::is_up() {
        return Ok(SyncOutcome::new(
            false,
            SyncVia::NotRunning,
            "容器还没在运行，等 Hunter 启动之后再写网页配置。",
        )
        .with_target(&target));
    }

    let api_port = cfg.hunter.ports.api;
    // 自动模式给 api 一点启动时间（刚 healthy 的那一下，迁移可能还没跑完）。
    let attempts = if mode == SyncMode::Auto { 3 } else { 1 };
    let status = match read_status_with_retry(api_port, attempts) {
        Ok(s) => s,
        Err(e) => {
            return fallback(
                state,
                &cfg,
                &target,
                &format!("读不到网页配置接口（{}）", e.msg),
            );
        }
    };

    let same = same_model(&status, &target);
    if status.configured && same && !(mode == SyncMode::Force && status.env_locked) {
        // 按用途模型只存在于 `.env` 里，网页数据库存不下。网页里虽然主模型相同，
        // 但环境变量没有这些映射（`env_locked = false`）时仍要降级写 `.env`。
        if !target.agent_models.is_empty() && !status.env_locked {
            return fallback(
                state,
                &cfg,
                &target,
                "当前配置里有按用途指定的模型，网页数据库那条路存不下这份映射",
            );
        }
        // 网页里已经是同一个模型：**不测试、不重建、不改文件**（幂等）。
        //
        // 只有配置真的来自数据库（没有环境变量锁）时才清「降级」标志；
        // 还锁在 `.env` 里的那一档必须保留标志，否则下一次改模型会先把 `.env`
        // 清空、而数据库里又没有配置，网页就又打不开了。
        if !status.env_locked {
            clear_fallback_flag(state, &cfg)?;
        }
        let mut out = SyncOutcome::new(
            true,
            SyncVia::AlreadyConfigured,
            format!(
                "网页里已经配置了同一个模型 {}，这次不重复写入。",
                target.model
            ),
        )
        .with_target(&target);
        out.details.push(format!("来源：{}", status.source));
        return Ok(out);
    }
    // 读得到状态却**没有鉴权**（用户自己给这台实例设了 HUNTER_SETUP_TOKEN）：
    // 这时 base_url / model 也读不到，不能拿它跟本次选择比较，更不能当成
    // 「网页里配的是别的模型」。直接降级写 `.env`，保证网页能用。
    if !status.authed {
        return fallback(
            state,
            &cfg,
            &target,
            "网页配置接口要求初始化口令（这台实例设置了 HUNTER_SETUP_TOKEN）",
        );
    }
    if status.configured && !same && mode == SyncMode::Auto {
        // 用户后来在网页里换过模型：**保持网页的**，只如实说一句。
        let mut out = SyncOutcome::new(
            true,
            SyncVia::Skipped,
            format!(
                "网页里已经配置了另一个模型（{}），保持网页里的设置，不覆盖。",
                status.model
            ),
        )
        .with_target(&target);
        out.details
            .push(format!("网页当前地址：{}", status.base_url));
        return Ok(out);
    }
    // 按用途模型只存在于启动器的 `.env` 里：上游 `PUT /api/setup/llm` 不接收
    // 这份映射，写库会把它丢掉。宁可不写库，也要把这十个模型名保留下来。
    if !target.agent_models.is_empty() {
        return fallback(
            state,
            &cfg,
            &target,
            "当前配置里有按用途指定的模型，网页数据库那条路存不下这份映射",
        );
    }

    // 走数据库这条路之前，先把环境变量锁解开：
    // 上游的 `PUT /llm` 在 `env_locked()` 为真时直接 409。
    let mut cur = cfg.clone();
    if status.env_locked {
        cur.model.web_env_fallback = false;
        cur.save()?;
        state.set_config(cur.clone());
        match flow::apply_model_change(state) {
            Ok(m) => {
                linfo!("写网页配置前已清空 .env 里的 LLM_*：{m}");
            }
            Err(e) => {
                return fallback(
                    state,
                    &cur,
                    &target,
                    &format!("清空 .env 后重建服务失败（{}）", e.msg),
                );
            }
        }
    }

    match write_database(api_port, &target) {
        Ok(out) => {
            // 成功了就把「降级」标志清掉，下次启动不会再往 `.env` 里写。
            let mut c = state.config();
            if c.model.web_env_fallback {
                c.model.web_env_fallback = false;
                c.save()?;
                state.set_config(c);
            }
            Ok(out.with_target(&target))
        }
        Err(why) => fallback(state, &cur, &target, &why),
    }
}

/// 写网页数据库：检测 → 保存 → 热推 → 标记完成。任何一步不成就把原因交回去，
/// 由 [`fallback`] 写 `.env`。
fn write_database(api_port: u16, t: &Target) -> Result<SyncOutcome, String> {
    let base = setup_base(api_port);

    // 1. 三项检测。上游要求先拿到 `test_token` 才能保存。
    let test_body = json!({
        "base_url": t.base_url,
        "api_key": t.api_key,
        "model": t.model,
    });
    let started = Instant::now();
    let tr = crate::http::post_json(
        &format!("{base}/api/setup/llm/test"),
        &[],
        &test_body,
        TEST_TIMEOUT,
    )
    .map_err(|e| format!("三项检测请求失败：{}", e.msg))?;
    if !tr.ok() {
        return Err(format!(
            "三项检测接口返回 HTTP {}：{}",
            tr.status,
            brief_body(&tr.body)
        ));
    }
    let tj: Value = tr
        .json()
        .ok_or_else(|| "三项检测接口返回的不是 JSON".to_string())?;
    let ok = tj.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
    if !ok {
        return Err(format!("三项检测没通过：{}", check_summary(&tj)));
    }
    let token = tj
        .get("test_token")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if token.is_empty() {
        return Err("三项检测通过了，但没有拿到保存凭证".to_string());
    }
    let elapsed = started.elapsed().as_millis();

    // 2. 保存到数据库。sanitize 上游只认 "0" / "1" / "auto"。
    let sanitize = if t.sanitize { "1" } else { "0" };
    let put_body = json!({
        "base_url": t.base_url,
        "api_key": t.api_key,
        "model": t.model,
        "sanitize": sanitize,
        "test_token": token,
        "builtin": t.builtin,
    });
    let pr = crate::http::put_json(
        &format!("{base}/api/setup/llm"),
        &[],
        &put_body,
        HTTP_TIMEOUT,
    )
    .map_err(|e| format!("保存网页配置失败：{}", e.msg))?;
    if !pr.ok() {
        return Err(format!(
            "保存网页配置返回 HTTP {}：{}",
            pr.status,
            brief_body(&pr.body)
        ));
    }

    // 3. 热推给对话引擎；4. 写 `setup.completed_at`。
    //    这两步失败不影响「网页里已经配好」这个事实，但要如实说出来。
    let applied = match crate::http::post_json(
        &format!("{base}/api/setup/apply"),
        &[],
        &json!({}),
        HTTP_TIMEOUT,
    ) {
        Ok(r) if r.ok() => r
            .json()
            .and_then(|v| v.get("ok").and_then(|b| b.as_bool()))
            .unwrap_or(false),
        _ => false,
    };
    let completed = crate::http::post_json(
        &format!("{base}/api/setup/complete"),
        &[],
        &json!({ "skipped": false }),
        HTTP_TIMEOUT,
    )
    .map(|r| r.ok())
    .unwrap_or(false);

    let mut msg = format!(
        "已把模型 {} 写进网页配置（{}），现在打开网页就能直接对话。",
        t.model,
        t.host()
    );
    if !applied {
        msg.push_str("热推对话引擎没有成功，网页里重启一次对话引擎后生效。");
    }
    let mut out = SyncOutcome::new(true, SyncVia::Database, msg);
    out.details.push(format!(
        "三项检测通过（{} ms），配置保存在网页数据库里，之后仍可在网页里更换模型。",
        elapsed
    ));
    if !applied {
        out.details
            .push("热推 /api/setup/apply 返回未成功。".to_string());
    }
    if !completed {
        out.details
            .push("setup.completed_at 没写成（不影响：已配置时网页不会跳向导）。".to_string());
    }
    Ok(out)
}

/// 降级：写 `.env`（模型三项一定非空）并重建 api / llm-shim / 对话引擎。
fn fallback(
    state: &AppState,
    cfg: &LauncherConfig,
    t: &Target,
    reason: &str,
) -> AppResult<SyncOutcome> {
    lwarn!("写网页模型配置没成，降级写 .env：{reason}");
    let mut c = cfg.clone();
    // 只有原本就想「网页管理」的机器才需要记住降级；`.env` 模式本来就该写。
    if c.model.web_manage {
        c.model.web_env_fallback = true;
    }
    c.save()?;
    state.set_config(c.clone());

    // 本机模型的地址在 `resolve_model` 里会改成容器视角；占位 key 也在那里补。
    flow::write_env_only(state, &c, &c.hunter.tag, true)?;

    let eng = config::current_engine_service();
    let services = ["api", eng, "llm-shim"];
    compose::up_services(&services).map_err(|e| {
        AppError::new(
            e.code,
            format!(
                "模型已经写进 .env，可是重建 api / {eng} / llm-shim 失败：{}。",
                e.msg
            ),
        )
    })?;
    wait_services(&services)?;

    let mut msg = format!(
        "网页配置接口这条路没走通（{reason}），已把模型 {} 写进 .env 并重建服务，网页现在可以直接用。",
        t.model
    );
    msg.push_str("网页里暂时不能换模型；可在设置页点「改为网页管理」解锁。");
    let mut out = SyncOutcome::new(true, SyncVia::EnvFallback, msg);
    out.details.push(format!("写入地址：{}", t.base_url));
    if config::is_placeholder_model_key(&t.api_key) {
        out.details.push(format!(
            "本机模型不需要 key，.env 里用的是占位值 {}（Ollama / vLLM / LM Studio 都不校验它）。",
            config::LOCAL_MODEL_KEY_PLACEHOLDER
        ));
    }
    if !t.agent_models.is_empty() {
        out.details
            .push("按用途模型也一并写进了 .env。".to_string());
    }
    Ok(out)
}

fn clear_fallback_flag(state: &AppState, cfg: &LauncherConfig) -> AppResult<()> {
    if !cfg.model.web_env_fallback {
        return Ok(());
    }
    // 网页里已经配置好了；把「降级」标志清掉，恢复「网页管理」的本意。
    // 这里不重建容器、也不重写 `.env`：`env_locked = false` 说明环境变量
    // 本来就是空的，没有需要清理的残留。
    let mut c = cfg.clone();
    c.model.web_env_fallback = false;
    c.save()?;
    state.set_config(c);
    Ok(())
}

fn wait_services(services: &[&str]) -> AppResult<()> {
    let deadline = Instant::now() + RECREATE_TIMEOUT;
    loop {
        let list = compose::ps().unwrap_or_default();
        let ready = services.iter().all(|n| {
            list.iter()
                .any(|s| s.service == *n && compose::service_ready(s))
        });
        if ready {
            return Ok(());
        }
        if Instant::now() >= deadline {
            let bad: Vec<&str> = services
                .iter()
                .filter(|n| {
                    !list
                        .iter()
                        .any(|s| s.service == **n && compose::service_ready(s))
                })
                .copied()
                .collect();
            return Err(AppError::new(
                Code::StartTimeout,
                format!(
                    "模型配置已经写好了，但等了 {} 秒这几个服务还没就绪：{}。可以在「查看日志」里看它们的输出。",
                    RECREATE_TIMEOUT.as_secs(),
                    bad.join("、")
                ),
            ));
        }
        std::thread::sleep(Duration::from_secs(2));
    }
}

fn setup_base(api_port: u16) -> String {
    format!("http://127.0.0.1:{api_port}/api")
}

fn read_status_with_retry(api_port: u16, attempts: usize) -> AppResult<Status> {
    let mut last: Option<AppError> = None;
    for i in 0..attempts.max(1) {
        match read_status(api_port) {
            Ok(s) => return Ok(s),
            Err(e) => {
                last = Some(e);
                if i + 1 < attempts {
                    std::thread::sleep(Duration::from_secs(3));
                }
            }
        }
    }
    Err(last.unwrap_or_else(|| AppError::new(Code::Unknown, "读不到网页配置接口".to_string())))
}

fn read_status(api_port: u16) -> AppResult<Status> {
    let url = format!("{}/setup/status", setup_base(api_port));
    let r = crate::http::get(&url, &[], HTTP_TIMEOUT)?;
    if !r.ok() {
        return Err(AppError::new(
            Code::Unknown,
            format!("网页配置接口返回 HTTP {}", r.status),
        ));
    }
    let v: Value = r
        .json()
        .ok_or_else(|| AppError::new(Code::Unknown, "网页配置接口返回的不是 JSON".to_string()))?;
    parse_status(&v)
}

/// 从 `/api/setup/status` 的 JSON 里取字段。**结构不认识就报错**（调用方会降级写
/// `.env`），不去猜。
fn parse_status(v: &Value) -> AppResult<Status> {
    let llm = v
        .get("llm")
        .and_then(|x| x.as_object())
        .ok_or_else(|| AppError::new(Code::Unknown, "网页配置接口里没有 llm 这一段".to_string()))?;
    let configured = llm
        .get("configured")
        .and_then(|x| x.as_bool())
        .ok_or_else(|| {
            AppError::new(
                Code::Unknown,
                "网页配置接口里没有 llm.configured 这一项".to_string(),
            )
        })?;
    Ok(Status {
        authed: v.get("authed").and_then(|x| x.as_bool()).unwrap_or(false),
        configured,
        source: llm
            .get("source")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .to_string(),
        base_url: llm
            .get("base_url")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .trim()
            .trim_end_matches('/')
            .to_string(),
        model: llm
            .get("model")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .trim()
            .to_string(),
        env_locked: llm
            .get("env_locked")
            .and_then(|x| x.as_bool())
            .unwrap_or(false),
    })
}

fn same_model(s: &Status, t: &Target) -> bool {
    s.base_url.trim_end_matches('/') == t.base_url.trim_end_matches('/') && s.model == t.model
}

/// 检测失败时把三项里失败的那一项挑出来说，别只回一个 false。
fn check_summary(v: &Value) -> String {
    if let Some(msg) = v.get("message").and_then(|x| x.as_str()) {
        if !msg.trim().is_empty() {
            return msg.trim().to_string();
        }
    }
    if let Some(checks) = v.get("checks").and_then(|x| x.as_array()) {
        for c in checks {
            let ok = c.get("ok").and_then(|x| x.as_bool()).unwrap_or(true);
            if !ok {
                let name = c.get("name").and_then(|x| x.as_str()).unwrap_or("检测");
                let msg = c.get("message").and_then(|x| x.as_str()).unwrap_or("");
                return format!("{name}：{msg}");
            }
        }
    }
    "检测结果没有说是哪一项失败".to_string()
}

/// 响应体截一小段给人看。**先过一遍全局脱敏**，避免上游把 key 回显出来。
fn brief_body(body: &str) -> String {
    let cleaned = crate::redact::redact(body);
    let s: String = cleaned.chars().take(200).collect();
    if s.trim().is_empty() {
        "（响应体为空）".to_string()
    } else {
        s
    }
}

/// 启动器起来之后在后台补一次（只在网页还没配置时）。容器没起就什么都不做。
pub fn startup_check(state: &AppState) {
    let cfg = state.config();
    if !cfg.install.done || cfg.model.mode == "later" {
        return;
    }
    if !cfg.model.web_manage && !cfg.model.web_env_fallback {
        return;
    }
    if !compose::is_up() {
        linfo!("开机自查模型同步：容器没在跑，跳过");
        return;
    }
    match sync(state, SyncMode::Auto) {
        Ok(r) => linfo!("开机自查模型同步：{}", r.message),
        Err(e) => lwarn!("开机自查模型同步没做成：{}", e.msg),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 假上游收到的一个请求：方法、路径、正文。
    type Captured = (String, String, String);

    fn target() -> Target {
        Target {
            base_url: "http://host.docker.internal:11434/v1".into(),
            model: "deepseek-r1:7b".into(),
            api_key: config::LOCAL_MODEL_KEY_PLACEHOLDER.into(),
            sanitize: false,
            builtin: false,
            agent_models: BTreeMap::new(),
        }
    }

    #[test]
    fn 状态解析得出一张表() {
        let v: Value = serde_json::from_str(
            r#"{
                "authed": true,
                "llm": {
                    "configured": true,
                    "source": "db",
                    "base_url": "https://api.deepseek.com/v1/",
                    "model": "deepseek-flash",
                    "env_locked": false
                },
                "setup": {"completed_at": "1", "should_run": false}
            }"#,
        )
        .unwrap();
        let s = parse_status(&v).unwrap();
        assert!(s.authed);
        assert!(s.configured);
        assert_eq!(s.source, "db");
        assert_eq!(s.base_url, "https://api.deepseek.com/v1");
        assert_eq!(s.model, "deepseek-flash");
        assert!(!s.env_locked);
    }

    #[test]
    fn 状态里没有配置项就报错而不是猜() {
        let v: Value = serde_json::from_str(r#"{"authed": true, "llm": {}}"#).unwrap();
        assert!(parse_status(&v).is_err());
        let v2: Value = serde_json::from_str(r#"{"authed": true}"#).unwrap();
        assert!(parse_status(&v2).is_err());
    }

    #[test]
    fn 同一个模型才算幂等() {
        let t = target();
        let same = Status {
            authed: true,
            configured: true,
            source: "db".into(),
            base_url: "http://host.docker.internal:11434/v1/".into(),
            model: "deepseek-r1:7b".into(),
            env_locked: false,
        };
        assert!(same_model(&same, &t));
        let mut other = same.clone();
        other.model = "qwen2.5:7b".into();
        assert!(!same_model(&other, &t));
        let mut other2 = same;
        other2.base_url = "https://api.deepseek.com/v1".into();
        assert!(!same_model(&other2, &t));
    }

    #[test]
    fn 检测失败时说清是哪一项() {
        let v: Value = serde_json::from_str(
            r#"{"ok": false, "checks": [
                {"name": "连通", "ok": true},
                {"name": "工具调用", "ok": false, "message": "模型没有返回 tool_calls"}
            ]}"#,
        )
        .unwrap();
        let s = check_summary(&v);
        assert!(s.contains("工具调用"), "{s}");
        assert!(s.contains("tool_calls"), "{s}");
    }

    /// 本机模型、key 为空时：地址必须改成容器视角，key 必须是非空占位值。
    #[test]
    fn 本机模型空_key_用占位值且地址改成容器视角() {
        let _h = crate::paths::test_home("modelsync-target-local");
        let st = AppState::new();
        let mut cfg = st.config();
        cfg.model.mode = "own".into();
        cfg.model.base_url = "http://localhost:11434/v1".into();
        cfg.model.model = "deepseek-r1:7b".into();
        cfg.model.web_manage = true;
        let t = target_for(&st, &cfg).expect("本机模型不需要真 key");
        assert_eq!(t.base_url, "http://host.docker.internal:11434/v1");
        assert_eq!(t.api_key, config::LOCAL_MODEL_KEY_PLACEHOLDER);
        assert!(!config::is_placeholder_model_key("sk-real"));
    }

    /// 云模型、内存与 `.env` 都没有 key 时不能瞎写 —— 交回一句能看懂的理由。
    #[test]
    fn 云模型没_key_时不去猜() {
        let _h = crate::paths::test_home("modelsync-target-cloud");
        let st = AppState::new();
        let mut cfg = st.config();
        cfg.model.mode = "own".into();
        cfg.model.base_url = "https://api.deepseek.com/v1".into();
        cfg.model.model = "deepseek-flash".into();
        let why = target_for(&st, &cfg).unwrap_err();
        assert!(why.contains("key"), "{why}");
    }

    /// 一次真实的协议往返：检测 → PUT 保存 → 热推 → 标记完成。
    ///
    /// 假上游只跑在 127.0.0.1 的随机端口上，验证的是**发出去的请求体**：
    /// 本机地址是容器视角、占位 key 原样送、保存时带 test_token。
    #[test]
    fn 写网页数据库会按上游协议依次调用四个接口() {
        let (port, handle) = fake_upstream(vec![
            (
                200,
                r#"{"ok":true,"test_token":"tok-123","sanitize_suggest":"0"}"#,
            ),
            (200, r#"{"ok":true}"#),
            (200, r#"{"ok":true}"#),
            (200, r#"{"ok":true}"#),
        ]);
        let out = write_database(port, &target()).expect("四个接口都成功");
        assert_eq!(out.via, SyncVia::Database);
        assert!(out.ok);
        assert!(out.message.contains("deepseek-r1:7b"), "{}", out.message);

        let reqs = handle.join().unwrap();
        let lines: Vec<(String, String)> =
            reqs.iter().map(|r| (r.0.clone(), r.1.clone())).collect();
        assert_eq!(
            lines.iter().map(|x| x.0.as_str()).collect::<Vec<_>>(),
            vec!["POST", "PUT", "POST", "POST"]
        );
        assert!(
            lines[0].1.ends_with("/api/setup/llm/test"),
            "{:?}",
            lines[0]
        );
        assert!(lines[1].1.ends_with("/api/setup/llm"), "{:?}", lines[1]);
        assert!(lines[2].1.ends_with("/api/setup/apply"), "{:?}", lines[2]);
        assert!(
            lines[3].1.ends_with("/api/setup/complete"),
            "{:?}",
            lines[3]
        );
        // ureq 发的是带缩进的 JSON，比较前先把空白去掉。
        let compact = |s: &str| -> String { s.chars().filter(|c| !c.is_whitespace()).collect() };
        let test_body = compact(&reqs[0].2);
        assert!(
            test_body.contains(r#""api_key":"local-model""#),
            "{test_body}"
        );
        assert!(
            test_body.contains(r#""base_url":"http://host.docker.internal:11434/v1""#),
            "{test_body}"
        );
        let put_body = compact(&reqs[1].2);
        assert!(put_body.contains(r#""test_token":"tok-123""#), "{put_body}");
        assert!(
            put_body.contains(r#""model":"deepseek-r1:7b""#),
            "{put_body}"
        );
    }

    /// 检测不过（本机小模型没有工具调用）→ 返回可以降级的理由，而不是假装成功。
    #[test]
    fn 三项检测不过时不写数据库() {
        let (port, handle) = fake_upstream(vec![(
            200,
            r#"{"ok":false,"checks":[{"name":"工具调用","ok":false,"message":"没有 tool_calls"}]}"#,
        )]);
        let err = write_database(port, &target()).unwrap_err();
        assert!(err.contains("三项检测没通过"), "{err}");
        assert!(err.contains("工具调用"), "{err}");
        let reqs = handle.join().unwrap();
        assert_eq!(reqs.len(), 1, "检测不过就不该继续保存");
    }

    /// 上游被环境变量锁住时 PUT 返回 409 → 必须交回理由让调用方降级写 `.env`。
    #[test]
    fn 保存被_409_拒绝时交回理由() {
        let (port, handle) = fake_upstream(vec![
            (
                200,
                r#"{"ok":true,"test_token":"tok","sanitize_suggest":"0"}"#,
            ),
            (409, r#"{"message":"env locked"}"#),
        ]);
        let err = write_database(port, &target()).unwrap_err();
        assert!(err.contains("409"), "{err}");
        handle.join().unwrap();
    }

    /// 起一个只会按顺序回答 N 个请求的假上游，返回端口与「收到的请求」。
    fn fake_upstream(
        responses: Vec<(u16, &'static str)>,
    ) -> (u16, std::thread::JoinHandle<Vec<Captured>>) {
        use std::io::Write;
        use std::net::TcpListener;

        let listener = TcpListener::bind("127.0.0.1:0").expect("绑一个随机端口");
        let port = listener.local_addr().unwrap().port();
        let handle = std::thread::spawn(move || {
            let mut got = Vec::new();
            for (status, body) in responses {
                let (mut stream, _) = listener.accept().expect("等一个请求");
                stream.set_read_timeout(Some(Duration::from_secs(10))).ok();
                let req = read_http_request(&mut stream);
                let reason = if status == 200 { "OK" } else { "ERR" };
                let resp = format!(
                    "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                );
                let _ = stream.write_all(resp.as_bytes());
                got.push(req);
            }
            got
        });
        (port, handle)
    }

    fn read_http_request(stream: &mut std::net::TcpStream) -> (String, String, String) {
        use std::io::Read;

        let mut buf = Vec::new();
        let mut tmp = [0u8; 4096];
        let header_end = loop {
            let n = stream.read(&mut tmp).unwrap_or(0);
            if n == 0 {
                break buf.len();
            }
            buf.extend_from_slice(&tmp[..n]);
            if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                break i + 4;
            }
        };
        let head = String::from_utf8_lossy(&buf[..header_end.min(buf.len())]).to_string();
        let mut lines = head.lines();
        let mut first = lines.next().unwrap_or("").split_whitespace();
        let method = first.next().unwrap_or("").to_string();
        let path = first.next().unwrap_or("").to_string();
        let len = head
            .lines()
            .find_map(|l| {
                let (k, v) = l.split_once(':')?;
                k.eq_ignore_ascii_case("content-length")
                    .then(|| v.trim().parse::<usize>().ok())
                    .flatten()
            })
            .unwrap_or(0);
        while buf.len() < header_end + len {
            let n = stream.read(&mut tmp).unwrap_or(0);
            if n == 0 {
                break;
            }
            buf.extend_from_slice(&tmp[..n]);
        }
        let body = String::from_utf8_lossy(&buf[header_end..])
            .chars()
            .take(len)
            .collect();
        (method, path, body)
    }
}
