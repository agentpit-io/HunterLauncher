/*
 * 模型选择 / 检测的共享逻辑（0.1.33）。
 *
 * 首次安装的 `pages/Model.tsx` 与独立的 `pages/ModelSettings.tsx` 都从这里取：
 * 分组顺序、上次配置的预填、`ModelChoice` 的构造、每一步能不能往下走。
 * 页面里只留界面状态，不再各写一份判断 —— 两份判断迟早会出现
 * 「首次安装能过、设置页过不了」这种不一致。
 */
import { PROVIDER_BY_ID, CN_PROVIDER_IDS, GLOBAL_PROVIDER_IDS, presetsByIds } from './presets'
import type { LauncherSettings, ProviderPreset } from './types'
import type { ModelChoice } from './ipc'

/** P1：十个用途。变量名与 Rust 的 `config::AGENT_MODEL_KEYS` 逐字一致。 */
export const ROLES = [
  { key: 'ASSISTANT_MODEL_CHAT', id: 'chat' },
  { key: 'ASSISTANT_MODEL_ROUTE', id: 'route' },
  { key: 'ASSISTANT_MODEL_COMPRESS', id: 'compress' },
  { key: 'AGENT_MODEL_ROUTER', id: 'router' },
  { key: 'AGENT_MODEL_ROUTE_LITE', id: 'routeLite' },
  { key: 'AGENT_SUB_WL_MODEL', id: 'subWl' },
  { key: 'AGENT_SUB_PORT_MODEL', id: 'subPort' },
  { key: 'AGENT_SUB_EVENT_MODEL', id: 'subEvent' },
  { key: 'AGENT_SUB_RESEARCH_MODEL', id: 'subResearch' },
  { key: 'SIGNAL_ANALYSIS_MODEL', id: 'signal' },
] as const

export const BUILTIN_ID = 'hunter-builtin'
export const LATER_ID = 'later'

/** 国内在前、海外在后；本机与聚合网关由页面单独分组。 */
export const PROVIDER_GROUPS = [
  { id: 'cn', ids: CN_PROVIDER_IDS },
  { id: 'global', ids: GLOBAL_PROVIDER_IDS },
] as const

export function providersOf(groupId: string): ProviderPreset[] {
  return presetsByIds(PROVIDER_GROUPS.find((g) => g.id === groupId)?.ids ?? [])
}

/** 本机 / 私有网段地址：允许空 key 与 `http://`（与 Rust 的 `is_local_base` 同一套判据）。 */
export function isLocalUrl(url: string): boolean {
  const host = url.split('://')[1]?.split('/')[0]?.split(':')[0]?.toLowerCase() ?? ''
  if (!host) return false
  if (host === 'localhost' || host === 'host.docker.internal' || host === '::1') return true
  if (host.endsWith('.local') || host.endsWith('.internal')) return true
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true
  const m = /^172\.(\d+)\./.exec(host)
  if (m) {
    const n = Number(m[1])
    if (n >= 16 && n <= 31) return true
  }
  return false
}

export function localOf(preset: ProviderPreset | undefined, baseUrl: string): boolean {
  return preset?.kind === 'local' || isLocalUrl(baseUrl)
}

/** schema 清洗的建议值：预设自己带，DeepSeek 系模型再兜一层。 */
export function suggestedSanitize(preset: ProviderPreset | undefined, model: string): boolean {
  return (preset?.sanitize ?? false) || /deepseek/i.test(model)
}

/**
 * 再次进入时的预选卡片。
 *
 * * gateway → 官方内置额度；
 * * own → `modelPresetId` 对应的卡片，没有（或已不认识）就落到自定义；
 * * later / 读不到设置 → 不预选，交给用户自己选，不假装已经配置过。
 */
export function selectionFromSettings(settings: LauncherSettings | null): string | null {
  if (!settings) return null
  if (settings.modelMode === 'gateway') return BUILTIN_ID
  if (settings.modelMode === 'own') {
    if (settings.modelPresetId && PROVIDER_BY_ID[settings.modelPresetId]) return settings.modelPresetId
    return 'custom'
  }
  return null
}

/**
 * 上次保存的地址 / 模型名能不能带出来。
 *
 * 只在「还是同一张卡」时沿用：从 DeepSeek 切到 Kimi 却把 DeepSeek 的地址
 * 预填进去，用户会以为已经配好了。自定义卡没有预设地址，只要上次是 own
 * 就把上次的地址带出来。
 */
export function initialFields(
  settings: LauncherSettings | null,
  selected: string | null,
  preset: ProviderPreset | undefined,
): { baseUrl: string; model: string } {
  const known = !!settings?.modelPresetId && !!PROVIDER_BY_ID[settings.modelPresetId]
  const same =
    settings?.modelMode === 'own' &&
    !!selected &&
    (selected === 'custom' ? !known : settings.modelPresetId === selected)
  if (same) return { baseUrl: settings.modelBaseUrl, model: settings.modelName }
  return { baseUrl: preset?.baseUrl ?? '', model: preset?.modelHint ?? '' }
}

/** `.env` 里留着同一地址的 key：界面上看不见明文，但可以不重填直接保存。 */
export function canReuseKey(settings: LauncherSettings | null, baseUrl: string): boolean {
  return !!settings?.modelEnvLocked && sameBase(settings.modelBaseUrl, baseUrl)
}

function sameBase(a: string, b: string): boolean {
  return a.trim().replace(/\/+$/, '') === b.trim().replace(/\/+$/, '')
}

export interface ChoiceInput {
  selected: string | null
  preset: ProviderPreset | undefined
  baseUrl: string
  model: string
  apiKey: string
  sanitize: boolean
  webManage: boolean
  agentModels: Record<string, string>
}

/** 由界面状态构造请求体；检测与保存共用同一份，保证「看到的」与「存的」是一套。 */
export function buildModelChoice(input: ChoiceInput): ModelChoice {
  if (input.selected === BUILTIN_ID) {
    // 官方额度由网关侧分好 hunter-chat / hunter-deep，别把自带模型的用途残留带进来。
    return { mode: 'gateway', webManage: input.webManage, agentModels: {} }
  }
  if (!input.selected || input.selected === LATER_ID) return { mode: 'later' }
  return {
    mode: 'own',
    baseUrl: input.baseUrl,
    model: input.model,
    apiKey: input.apiKey,
    presetId: input.selected,
    sanitize: input.sanitize,
    webManage: input.webManage,
    agentModels: input.agentModels,
  }
}

/** 检测按钮能不能点：地址与模型名要有，key 按本机 / 沿用上次处理。 */
export function canRunDetect(input: {
  baseUrl: string
  model: string
  apiKey: string
  local: boolean
  reuseKey: boolean
}): boolean {
  if (!input.baseUrl.trim() || !input.model.trim()) return false
  return input.local || input.apiKey.trim() !== '' || input.reuseKey
}

/** 第 1 步能不能进第 2 步：必须选了卡；官方内置额度还要求本机已有一把官方 key。 */
export function step1Ready(selected: string | null, hasHunterKey: boolean | undefined): boolean {
  if (!selected) return false
  if (selected === BUILTIN_ID) return !!hasHunterKey
  return true
}

/** 第 2 步能不能进第 3 步：内置额度直接过；自带模型必须三项检测通过。 */
export function step2Ready(input: { selected: string | null; tested: boolean }): boolean {
  if (!input.selected) return false
  if (input.selected === BUILTIN_ID) return true
  return input.tested
}

/** key 在摘要里怎么说 —— 永远不回显明文。 */
export function keyStatus(input: {
  apiKey: string
  local: boolean
  reuseKey: boolean
}): 'filled' | 'reused' | 'local' | 'missing' {
  if (input.apiKey.trim() !== '') return 'filled'
  if (input.reuseKey) return 'reused'
  if (input.local) return 'local'
  return 'missing'
}
