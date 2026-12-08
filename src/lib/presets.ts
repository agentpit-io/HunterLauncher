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
  region: string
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
  region: p.region,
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

/**
 * 服务商分组（0.1.33）。
 *
 * 分组顺序与 `llm-providers.json` 里的 `region` 一一对应：国内在前、海外在后，
 * 本机与聚合网关 / 自定义排在最后。首次安装页和独立的模型设置向导都从这里取，
 * **不要在页面里各写一份数组** —— 两份顺序迟早会不一致。
 */
export const CN_PROVIDER_IDS = [
  'deepseek',
  'zhipu',
  'kimi',
  'bailian',
  'volcano',
  'siliconflow',
  'xfyun',
  'qianfan',
  'hunyuan',
] as const

export const GLOBAL_PROVIDER_IDS = [
  'openai',
  'anthropic',
  'gemini',
  'openrouter',
  'groq',
  'mistral',
  'aihubmix',
] as const

/** 国内 + 海外（不含官方、本机与聚合网关）。 */
export const PROVIDER_IDS = [...CN_PROVIDER_IDS, ...GLOBAL_PROVIDER_IDS] as const

export const LOCAL_IDS = ['ollama', 'vllm'] as const

/** 按 id 取一组预设卡；资源文件里缺了某一项时跳过，不让界面炸。 */
export function presetsByIds(ids: readonly string[]): ProviderPreset[] {
  return ids.map((id) => PROVIDER_BY_ID[id]).filter((p): p is ProviderPreset => !!p)
}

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
