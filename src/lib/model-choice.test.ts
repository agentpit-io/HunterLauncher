import { describe, expect, it } from 'vitest'
import {
  BUILTIN_ID,
  PROVIDER_GROUPS,
  buildModelChoice,
  canReuseKey,
  canRunDetect,
  initialFields,
  isLocalUrl,
  keyStatus,
  localOf,
  providersOf,
  selectionFromSettings,
  step1Ready,
  step2Action,
  step2ActionDisabled,
  step2Ready,
  step2Stage,
  suggestedSanitize,
} from './model-choice'
import { PROVIDER_BY_ID, PROVIDERS } from './presets'
import type { LauncherSettings } from './types'

/** 只填本组测试用得到的字段；其余字段与判断无关。 */
function settings(over: Partial<LauncherSettings> = {}): LauncherSettings {
  return {
    modelMode: 'gateway',
    modelBaseUrl: '',
    modelName: '',
    modelPresetId: '',
    modelEnvLocked: false,
    modelWebManage: true,
    modelAgentModels: {},
    hasHunterKey: true,
    ...over,
  } as LauncherSettings
}

describe('0.1.33 · 服务商分组顺序', () => {
  it('国内在前、海外在后，国内从 DeepSeek 开始、到腾讯混元结束', () => {
    expect(PROVIDER_GROUPS.map((g) => g.id)).toEqual(['cn', 'global'])
    const cn = providersOf('cn').map((p) => p.id)
    expect(cn[0]).toBe('deepseek')
    expect(cn.at(-1)).toBe('hunyuan')
    // 新补的三家国内服务商都在
    expect(cn).toEqual(expect.arrayContaining(['xfyun', 'qianfan', 'hunyuan']))
    const global = providersOf('global').map((p) => p.id)
    expect(global[0]).toBe('openai')
    expect(global).toEqual(expect.arrayContaining(['anthropic', 'gemini', 'groq', 'mistral']))
  })

  it('资源文件里每张卡都有 region，且分组与 region 对得上', () => {
    expect(PROVIDERS.every((p) => !!p.region)).toBe(true)
    for (const p of providersOf('cn')) expect(p.region).toBe('cn')
    for (const p of providersOf('global')) expect(p.region).toBe('global')
  })

  it('内置额度、本机与自定义各自落在自己的 region', () => {
    expect(PROVIDER_BY_ID[BUILTIN_ID]!.region).toBe('builtin')
    expect(PROVIDER_BY_ID['ollama']!.region).toBe('local')
    expect(PROVIDER_BY_ID['aggregator']!.region).toBe('gateway')
    expect(PROVIDER_BY_ID['custom']!.region).toBe('custom')
  })
})

describe('0.1.33 · 再次进入时的预填', () => {
  it('gateway → 官方内置额度', () => {
    expect(selectionFromSettings(settings({ modelMode: 'gateway' }))).toBe(BUILTIN_ID)
  })

  it('own → 按 presetId 预选；不认识或没有 presetId 时落到自定义', () => {
    expect(selectionFromSettings(settings({ modelMode: 'own', modelPresetId: 'deepseek' }))).toBe(
      'deepseek',
    )
    expect(selectionFromSettings(settings({ modelMode: 'own', modelPresetId: 'gone' }))).toBe('custom')
    expect(selectionFromSettings(settings({ modelMode: 'own', modelPresetId: '' }))).toBe('custom')
  })

  it('later / 读不到设置 → 不预选，不假装已配置', () => {
    expect(selectionFromSettings(settings({ modelMode: 'later' }))).toBeNull()
    expect(selectionFromSettings(null)).toBeNull()
  })

  it('同一张卡带出上次的地址与模型；换一家就回到新预设的默认值', () => {
    const d = settings({
      modelMode: 'own',
      modelPresetId: 'deepseek',
      modelBaseUrl: 'https://api.deepseek.com/v1',
      modelName: 'deepseek-flash',
    })
    expect(initialFields(d, 'deepseek', PROVIDER_BY_ID['deepseek'])).toEqual({
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-flash',
    })
    expect(initialFields(d, 'kimi', PROVIDER_BY_ID['kimi'])).toEqual({
      baseUrl: 'https://api.moonshot.cn/v1',
      model: '',
    })
  })

  it('自定义卡沿用上次的地址与模型', () => {
    const d = settings({
      modelMode: 'own',
      modelPresetId: '',
      modelBaseUrl: 'https://gateway.example.com/v1',
      modelName: 'my-model',
    })
    expect(initialFields(d, 'custom', PROVIDER_BY_ID['custom'])).toEqual({
      baseUrl: 'https://gateway.example.com/v1',
      model: 'my-model',
    })
  })
})

describe('0.1.33 · choice 构造与步骤禁用条件', () => {
  const base = {
    preset: PROVIDER_BY_ID['deepseek'],
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    apiKey: 'sk-test',
    sanitize: true,
    webManage: true,
    agentModels: { AGENT_MODEL_ROUTER: 'deepseek-reasoner' },
  }

  it('内置额度只带 mode / webManage / 空的按用途模型', () => {
    expect(
      buildModelChoice({ ...base, selected: BUILTIN_ID, agentModels: { X: 'y' } }),
    ).toEqual({ mode: 'gateway', webManage: true, agentModels: {} })
  })

  it('未选择按稍后配置处理', () => {
    expect(buildModelChoice({ ...base, selected: null })).toEqual({ mode: 'later' })
  })

  it('自带模型把地址、模型、key 与按用途配置原样带出', () => {
    expect(buildModelChoice({ ...base, selected: 'deepseek' })).toEqual({
      mode: 'own',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      apiKey: 'sk-test',
      presetId: 'deepseek',
      sanitize: true,
      webManage: true,
      agentModels: { AGENT_MODEL_ROUTER: 'deepseek-reasoner' },
    })
  })

  it('第 1 步：没选卡不能走；官方内置额度没有官方 key 时不能走', () => {
    expect(step1Ready(null, true)).toBe(false)
    expect(step1Ready(BUILTIN_ID, false)).toBe(false)
    expect(step1Ready(BUILTIN_ID, true)).toBe(true)
    expect(step1Ready('deepseek', false)).toBe(true)
  })

  it('第 2 步：内置额度直接能过；自带模型必须检测通过', () => {
    expect(step2Ready({ selected: BUILTIN_ID, tested: false })).toBe(true)
    expect(step2Ready({ selected: 'deepseek', tested: false })).toBe(false)
    expect(step2Ready({ selected: 'deepseek', tested: true })).toBe(true)
    expect(step2Ready({ selected: null, tested: true })).toBe(false)
  })

  it('检测按钮：本机可空 key，远端要 key 或沿用已保存的 key', () => {
    const common = { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: '' }
    expect(canRunDetect({ ...common, local: false, reuseKey: false })).toBe(false)
    expect(canRunDetect({ ...common, local: false, reuseKey: true })).toBe(true)
    expect(
      canRunDetect({ baseUrl: 'http://localhost:11434/v1', model: 'qwen', apiKey: '', local: true, reuseKey: false }),
    ).toBe(true)
    expect(canRunDetect({ baseUrl: '', model: 'x', apiKey: 'k', local: false, reuseKey: false })).toBe(false)
  })

  it('key 状态永远不回显明文，只分四档', () => {
    expect(keyStatus({ apiKey: 'sk-test', local: false, reuseKey: false })).toBe('filled')
    expect(keyStatus({ apiKey: '', local: false, reuseKey: true })).toBe('reused')
    expect(keyStatus({ apiKey: '', local: true, reuseKey: false })).toBe('local')
    expect(keyStatus({ apiKey: '', local: false, reuseKey: false })).toBe('missing')
  })
})

describe('0.1.33 · 地址与 schema 建议', () => {
  it('本机 / 私有网段允许 http://，公网地址不算本机', () => {
    expect(isLocalUrl('http://localhost:11434/v1')).toBe(true)
    expect(isLocalUrl('http://host.docker.internal:8000/v1')).toBe(true)
    expect(isLocalUrl('http://192.168.1.9:8000/v1')).toBe(true)
    expect(isLocalUrl('https://api.deepseek.com/v1')).toBe(false)
  })

  it('本机预设即使地址还是默认也按本机处理', () => {
    expect(localOf(PROVIDER_BY_ID['ollama'], '')).toBe(true)
    expect(localOf(PROVIDER_BY_ID['deepseek'], '')).toBe(false)
  })

  it('schema 建议：预设要求或模型名带 deepseek 时打开', () => {
    expect(suggestedSanitize(PROVIDER_BY_ID['gemini'], 'gemini-2.0-flash')).toBe(true)
    expect(suggestedSanitize(PROVIDER_BY_ID['deepseek'], 'whatever')).toBe(true)
    expect(suggestedSanitize(PROVIDER_BY_ID['deepseek'], 'deepseek-chat')).toBe(true)
    expect(suggestedSanitize(PROVIDER_BY_ID['openai'], 'gpt-4o')).toBe(false)
  })

  it('同一地址（忽略末尾斜杠）且 .env 锁定时可以沿用 key', () => {
    const d = settings({ modelEnvLocked: true, modelBaseUrl: 'https://api.deepseek.com/v1/' })
    expect(canReuseKey(d, 'https://api.deepseek.com/v1')).toBe(true)
    expect(canReuseKey(d, 'https://api.moonshot.cn/v1')).toBe(false)
    expect(canReuseKey(settings({ modelEnvLocked: false }), 'https://api.deepseek.com/v1')).toBe(false)
  })
})

describe('0.1.34 · 第 2 步底部顺序下一步', () => {
  const base = {
    builtin: false,
    listRead: false,
    modelFilled: false,
    testBusy: false,
    testOk: false,
    testFailed: false,
    detectReady: true,
    canRead: true,
  }

  it('刚进入：下一步是读取模型列表；只有地址为空时禁用', () => {
    expect(step2Action(base)).toBe('read')
    expect(step2ActionDisabled(base)).toBe(false)
    expect(step2ActionDisabled({ ...base, canRead: false })).toBe(true)
    expect(step2Stage(base)).toBe(1)
  })

  it('读到列表后：下一步是检测三项', () => {
    const s = { ...base, listRead: true }
    expect(step2Action(s)).toBe('detect')
    expect(step2ActionDisabled(s)).toBe(false)
    expect(step2Stage(s)).toBe(2)
    // 地址 / 模型 / key 不齐时检测按钮禁用
    expect(step2ActionDisabled({ ...s, detectReady: false })).toBe(true)
  })

  it('手动填写模型名也能直接进入检测，不必先读列表', () => {
    const s = { ...base, modelFilled: true }
    expect(step2Action(s)).toBe('detect')
    expect(step2Stage(s)).toBe(2)
  })

  it('检测中只有一个禁用的「正在检测」动作，不会重复发请求', () => {
    const s = { ...base, listRead: true, testBusy: true }
    expect(step2Action(s)).toBe('detecting')
    expect(step2ActionDisabled(s)).toBe(true)
    expect(step2Stage(s)).toBe(2)
  })

  it('三项通过后：下一步是确认并保存', () => {
    const s = { ...base, listRead: true, testOk: true }
    expect(step2Action(s)).toBe('confirm')
    expect(step2ActionDisabled(s)).toBe(false)
    expect(step2Stage(s)).toBe(3)
  })

  it('三次重试后最终失败：主按钮变成重新检测', () => {
    const s = { ...base, listRead: true, testFailed: true }
    expect(step2Action(s)).toBe('retest')
    expect(step2ActionDisabled(s)).toBe(false)
    expect(step2Stage(s)).toBe(2)
    expect(step2ActionDisabled({ ...s, detectReady: false })).toBe(true)
  })

  it('官方内置额度不读列表、不检测，直接确认保存', () => {
    const s = { ...base, builtin: true }
    expect(step2Action(s)).toBe('confirm')
    expect(step2ActionDisabled(s)).toBe(false)
    expect(step2Stage(s)).toBe(3)
  })

  it('step2Ready 仍然只认「检测通过」或内置额度', () => {
    expect(step2Ready({ selected: 'deepseek', tested: false })).toBe(false)
    expect(step2Ready({ selected: 'deepseek', tested: true })).toBe(true)
    expect(step2Ready({ selected: BUILTIN_ID, tested: false })).toBe(true)
  })
})
