/*
 * 预设数据（v0.1.26）。
 *
 * 两张表都是**资源文件**，不是前端代码常量：
 *   · `src/assets/llm-presets.json` —— 从 hunter-community 的
 *     `data/llm-presets.json` 逐字节同步，`scripts/check-llm-presets.py` 校验；
 *   · `src/assets/llm-providers.json` —— 启动器维护的服务商目录（上游没有
 *     这一层），Rust 侧的 `--llm-preset` 也用同一份。
 *
 * 放 `src/assets/` 而不是 `src-tauri/resources/` 的理由：Vite 能直接 import，
 * Rust 用 `include_str!` 编译进去，一个文件两边用，不需要 Tauri 运行时资源
 * 路径解析，也不会出现两份副本。
 */
import providersJson from '../assets/llm-providers.json'
import presetsJson from '../assets/llm-presets.json'
import type { ProviderPreset } from './types'

interface RawProvider {
  id: string
  kind: string
  title: string
  vendor: string
  base_url: string
  model_hint: string
  deep_model: string
  sanitize: boolean
  requires_hunter_key: boolean
  requires_api_key: boolean
  apply_url: string
  probe: { at: string; path: string; status: number }
  notes: { zh: string[]; en: string[] }
}

export const PROVIDERS: ProviderPreset[] = (providersJson.providers as RawProvider[]).map((p) => ({
  id: p.id,
  kind: p.kind,
  title: p.title,
  vendor: p.vendor,
  baseUrl: p.base_url,
  modelHint: p.model_hint,
  deepModel: p.deep_model,
  sanitize: p.sanitize,
  requiresHunterKey: p.requires_hunter_key,
  requiresApiKey: p.requires_api_key,
  applyUrl: p.apply_url,
  probe: p.probe,
  notes: p.notes,
}))

export const PROVIDER_BY_ID: Record<string, ProviderPreset> = Object.fromEntries(
  PROVIDERS.map((p) => [p.id, p]),
)

/** 方案 P0 要求的「常见服务商」八家（不含官方、本机与聚合网关）。 */
export const PROVIDER_IDS = [
  'deepseek',
  'zhipu',
  'kimi',
  'bailian',
  'volcano',
  'siliconflow',
  'openrouter',
  'aihubmix',
] as const

export const LOCAL_IDS = ['ollama', 'vllm'] as const

/** 上游模型级预设（内置额度 / DeepSeek / 经 AIHubMix 的几家 / 自定义）。 */
export interface UpstreamPreset {
  id: string
  title: string
  vendor: string
  base_url: string
  model: string
  sanitize: string
  builtin?: boolean
  deep_model?: string
  apply_url?: string
  notes?: string[]
}

export const UPSTREAM_PRESETS: UpstreamPreset[] = presetsJson.presets as UpstreamPreset[]

/** 备注按当前语言取；英文缺失时退回中文（资源文件里两者都有，但别让界面炸）。 */
export function notesOf(p: ProviderPreset, locale: string): string[] {
  return locale === 'en' ? p.notes.en : p.notes.zh
}
