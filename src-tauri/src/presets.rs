//! 服务商预设目录（v0.1.26）。
//!
//! 数据**不在前端代码里**：`src/assets/llm-providers.json` 是唯一来源，
//! 前端用 Vite 直接 import，Rust 侧用 `include_str!` 编译进二进制。
//! 上游 hunter-community 的 `data/llm-presets.json` 另有一份逐字节同步的
//! `src/assets/llm-presets.json`，由 `scripts/check-llm-presets.py` 校验。
//!
//! 这里只反序列化命令行真正需要的那几项；其余字段（备注、申请地址等）
//! 由前端读取，Rust 侧不复制一份，避免两边漂移。

use serde::Deserialize;

use crate::err::{AppError, AppResult, Code};

#[derive(Debug, Clone, Deserialize)]
pub struct ProviderPreset {
    pub id: String,
    /// builtin | provider | local | aggregator | custom
    pub kind: String,
    pub base_url: String,
    #[serde(default)]
    pub model_hint: String,
    #[serde(default)]
    pub sanitize: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Catalog {
    pub providers: Vec<ProviderPreset>,
}

impl Catalog {
    pub fn get(&self, id: &str) -> Option<&ProviderPreset> {
        self.providers.iter().find(|p| p.id == id)
    }

    /// 帮助信息里列出来的 id（顺序与文件一致）。
    pub fn ids(&self) -> Vec<&str> {
        self.providers.iter().map(|p| p.id.as_str()).collect()
    }
}

/// 读编译进二进制的预设目录。文件坏了是构建期就能发现的事，但真坏了
/// 也要给一句人话，不能 panic。
pub fn catalog() -> AppResult<Catalog> {
    serde_json::from_str(include_str!("../../src/assets/llm-providers.json")).map_err(|e| {
        AppError::new(
            Code::Unknown,
            format!("内置的服务商预设解析失败（这是构建产物的问题）：{e}"),
        )
    })
}
