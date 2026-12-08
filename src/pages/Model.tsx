import { useMemo, useState } from 'react'
import { Button, ChevronRight, LinkButton } from '../components/Button'
import { DetectResult } from '../components/DetectResult'
import { Checkbox, Field, TextInput } from '../components/Field'
import { Spinner } from '../components/Icons'
import { PresetCard } from '../components/ModelPresetCard'
import { OfflineImport } from '../components/OfflineImport'
import { WizardLayout } from '../components/WizardLayout'
import { useStore } from '../state/context'
import { useAsync } from '../lib/useAsync'
import * as ipc from '../lib/ipc'
import { PROVIDER_BY_ID, LOCAL_IDS, notesOf } from '../lib/presets'
import {
  BUILTIN_ID,
  LATER_ID,
  ROLES,
  buildModelChoice,
  canReuseKey as canReuseSavedKey,
  localOf,
  providersOf,
  suggestedSanitize as suggestedSanitizeFor,
} from '../lib/model-choice'
import type { OwnKeyCheck, ProviderPreset } from '../lib/types'

/**
 * 选择模型页（v0.1.26 预设化）。
 *
 * 官方内置额度 / 常见服务商 / 本机模型 / 聚合网关 / 稍后配置，数据全部来自
 * `src/assets/llm-providers.json`，前端不写死地址与模型名。
 *
 * 检测是**真的三项**：连通（GET /models）、对话（最小 POST）、工具调用
 * （带一个工具定义，检查 tool_calls）。失败的那一项写真实原因，不做假勾。
 * 只有检测通过才允许进入安装（`set_model` 在 Rust 侧还会再检一次并落配置）。
 */
export function Model() {
  const { t, send, state, locale } = useStore()
  const settings = useAsync(() => ipc.readSettings(), [])
  const d = settings.data

  // 用户点过哪张卡 / 改过哪个输入框，就记下来；没动过的部分跟着设置里的上次配置走。
  // 这样异步拿到的设置不需要在 effect 里再 setState 一次（避免级联渲染）。
  const [selectedEdit, setSelectedEdit] = useState<string | null>(null)
  const [baseEdit, setBaseEdit] = useState<string | null>(null)
  const [modelEdit, setModelEdit] = useState<string | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [sanitize, setSanitize] = useState(false)
  const [sanitizeTouched, setSanitizeTouched] = useState(false)
  const [webEdit, setWebEdit] = useState<boolean | null>(null)
  const [agentsEdit, setAgentsEdit] = useState<Record<string, string> | null>(null)
  const [advanced, setAdvanced] = useState(false)
  const [models, setModels] = useState<string[]>([])
  const [listBusy, setListBusy] = useState(false)
  const [listMsg, setListMsg] = useState<string | null>(null)
  const [testBusy, setTestBusy] = useState(false)
  const [test, setTest] = useState<OwnKeyCheck | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // 来源（state.source）决定默认落在哪张卡：
  //   官方 key → 内置额度；自带模型 → 上次的预设 / DeepSeek；先跳过 → 稍后配置。
  const source = state.name === 'Error' ? undefined : state.source
  const hasKey = d?.hasHunterKey ?? false
  const defaultSelected = useMemo(() => {
    if (source === 'none') return 'later'
    if (source === 'own') {
      if (d?.modelPresetId && PROVIDER_BY_ID[d.modelPresetId]) return d.modelPresetId
      if (d?.modelBaseUrl) return 'custom'
      return 'deepseek'
    }
    return hasKey ? 'hunter-builtin' : 'deepseek'
  }, [source, d?.modelPresetId, d?.modelBaseUrl, hasKey])
  const selected = selectedEdit ?? defaultSelected

  const preset = PROVIDER_BY_ID[selected]
  const isBuiltin = selected === BUILTIN_ID
  const isLater = selected === LATER_ID
  const isCustomLike = preset?.kind === 'aggregator' || preset?.kind === 'custom'
  // 上次那一套配置只在「还是同一个预设」时沿用；换了一家就回到新预设的默认值
  const saved = !!d?.modelBaseUrl && (!d?.modelPresetId || d.modelPresetId === selected)
  const baseUrl = baseEdit ?? (saved ? (d?.modelBaseUrl ?? '') : (preset?.baseUrl ?? ''))
  const model = modelEdit ?? (saved && d?.modelName ? d.modelName : (preset?.modelHint ?? ''))
  const local = localOf(preset, baseUrl)
  const suggestedSanitize = suggestedSanitizeFor(preset, model)
  const effectiveSanitize = sanitizeTouched ? sanitize : suggestedSanitize
  const webManage = webEdit ?? d?.modelWebManage ?? true
  const agents = agentsEdit ?? d?.modelAgentModels ?? {}

  function choose(id: string) {
    setSelectedEdit(id)
    // 自定义 / 聚合网关没有预置地址：切过去时清空，别把上一家的地址留下来
    setBaseEdit(null)
    setModelEdit(null)
    setApiKey('')
    setTest(null)
    setErr(null)
    setModels([])
    setListMsg(null)
    setSanitizeTouched(false)
    // 回到上次那张卡时沿用上次的按用途配置；换一家就清空（模型名多半不存在）
    setAgentsEdit(id === d?.modelPresetId ? null : {})
  }

  function patchAgent(key: string, value: string) {
    const next = { ...agents }
    if (value.trim()) next[key] = value
    else delete next[key]
    setAgentsEdit(next)
  }

  /** 当前这一张卡对应的请求体（检测与保存共用，保证「看到的」与「存的」是同一套）。 */
  function choice() {
    return buildModelChoice({
      selected,
      preset,
      baseUrl,
      model,
      apiKey,
      sanitize: effectiveSanitize,
      webManage,
      agentModels: agents,
    })
  }

  async function readModels() {
    setListBusy(true)
    setListMsg(null)
    try {
      const r = await ipc.listModels(baseUrl, apiKey)
      setModels(r.models)
      setListMsg(r.message)
      if (r.ok && r.models.length > 0 && !model.trim()) setModelEdit(r.models[0]!)
    } catch (e) {
      setListMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setListBusy(false)
    }
  }

  async function detect() {
    setTestBusy(true)
    setErr(null)
    try {
      setTest(await ipc.testModel(choice()))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setTestBusy(false)
    }
  }

  async function next() {
    setBusy(true)
    setErr(null)
    setTest(null)
    try {
      const r = await ipc.setModel(choice())
      setTest(r)
      if (!r.ok) {
        setErr(r.message)
        return
      }
      send({ type: 'MODEL_CHOSEN' })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const ownReady =
    !isBuiltin && !isLater && baseUrl.trim() !== '' && model.trim() !== '' && (local || apiKey.trim() !== '')
  // 上次在 .env 里留着的那把模型 key：界面上看不见明文，但可以「不重填」直接用
  const canReuseKey = canReuseSavedKey(d, baseUrl)
  const nextDisabled =
    busy || (isBuiltin && !hasKey) || (!isBuiltin && !isLater && !ownReady && !canReuseKey)

  const cnProviders = useMemo(() => providersOf('cn'), [])
  const globalProviders = useMemo(() => providersOf('global'), [])
  const locals = useMemo(
    () => LOCAL_IDS.map((id) => PROVIDER_BY_ID[id]).filter((p): p is ProviderPreset => !!p),
    [],
  )
  const aggregator = PROVIDER_BY_ID['aggregator']!
  const custom = PROVIDER_BY_ID['custom']!

  return (
    <WizardLayout
      title={t.model.title}
      intro={t.model.intro}
      footerLeft={
        err ? (
          <span className="max-w-[620px] text-sm leading-[1.5] text-danger" data-testid="model-error">
            {err}
          </span>
        ) : (
          <OfflineImport />
        )
      }
      footerRight={
        <>
          <Button onClick={() => send({ type: 'BACK' })}>{t.common.back}</Button>
          <Button
            variant="primary"
            trailing={busy ? undefined : <ChevronRight />}
            leading={busy ? <Spinner size={14} /> : undefined}
            disabled={nextDisabled}
            onClick={() => void next()}
            data-testid="model-next"
          >
            {busy ? t.model.checking : t.common.next}
          </Button>
        </>
      }
    >
      {/* 1 · 官方内置额度 */}
      <div className="mt-[26px]">
        <div className="mb-[10px] text-sm font-medium text-ink">{t.model.builtinGroup}</div>
        <PresetCard
          preset={PROVIDER_BY_ID['hunter-builtin']!}
          selected={isBuiltin}
          disabled={!hasKey}
          disabledText={t.model.builtinNeedsKey}
          notes={notesOf(PROVIDER_BY_ID['hunter-builtin']!, locale)}
          onSelect={() => choose('hunter-builtin')}
          testId="model-preset-hunter-builtin"
          wide
        />
      </div>

      {/* 2 · 国内服务商（0.1.33 起按 region 分组，国内在前） */}
      <div className="mt-[22px]">
        <div className="mb-[10px] text-sm font-medium text-ink">{t.model.cnGroup}</div>
        <div className="grid grid-cols-2 gap-[10px] lg:grid-cols-3">
          {cnProviders.map((p) => (
            <PresetCard
              key={p.id}
              preset={p}
              selected={selected === p.id}
              notes={notesOf(p, locale)}
              onSelect={() => choose(p.id)}
              testId={`model-preset-${p.id}`}
            />
          ))}
        </div>
      </div>

      {/* 3 · 海外服务商 */}
      <div className="mt-[22px]">
        <div className="mb-[10px] text-sm font-medium text-ink">{t.model.globalGroup}</div>
        <div className="grid grid-cols-2 gap-[10px] lg:grid-cols-3">
          {globalProviders.map((p) => (
            <PresetCard
              key={p.id}
              preset={p}
              selected={selected === p.id}
              notes={notesOf(p, locale)}
              onSelect={() => choose(p.id)}
              testId={`model-preset-${p.id}`}
            />
          ))}
        </div>
      </div>

      {/* 3 · 本机模型 */}
      <div className="mt-[22px]">
        <div className="mb-[10px] text-sm font-medium text-ink">{t.model.localGroup}</div>
        <div className="grid grid-cols-2 gap-[10px]">
          {locals.map((p) => (
            <PresetCard
              key={p.id}
              preset={p}
              selected={selected === p.id}
              notes={notesOf(p, locale)}
              onSelect={() => choose(p.id)}
              testId={`model-preset-${p.id}`}
            />
          ))}
        </div>
      </div>

      {/* 4 · 聚合网关 / 自定义 / 稍后配置 */}
      <div className="mt-[22px]">
        <div className="mb-[10px] text-sm font-medium text-ink">{t.model.aggregateGroup}</div>
        <div className="grid grid-cols-3 gap-[10px]">
          <PresetCard
            preset={aggregator}
            selected={selected === aggregator.id}
            notes={notesOf(aggregator, locale)}
            onSelect={() => choose(aggregator.id)}
            testId="model-preset-aggregator"
          />
          <PresetCard
            preset={custom}
            selected={selected === custom.id}
            notes={notesOf(custom, locale)}
            onSelect={() => choose(custom.id)}
            testId="model-preset-custom"
          />
          <div
            role="radio"
            tabIndex={0}
            aria-checked={isLater}
            data-testid="model-preset-later"
            onClick={() => choose('later')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                choose('later')
              }
            }}
            className={`cursor-pointer rounded-lg border bg-card p-4 ${
              isLater ? 'border-amber/60' : 'border-line hover:border-line-strong'
            }`}
          >
            <div className="text-md font-medium text-ink">{t.model.laterTitle}</div>
            <p className="mt-[8px] text-xs leading-[1.5] text-body">{t.model.laterDesc}</p>
          </div>
        </div>
      </div>

      {/* 选中一张需要地址的卡：地址 / 模型 / key / 读取列表 / 检测 */}
      {preset && !isBuiltin && !isLater && (
        <div className="mt-[22px] rounded-lg border border-line bg-card px-5 py-4">
          <div className="flex items-start justify-between gap-[16px]">
            <div className="min-w-0">
              <div className="text-md font-medium text-ink">{preset.title}</div>
              <div className="mt-[4px] text-xs text-muted">{preset.vendor}</div>
            </div>
            {preset.applyUrl && (
              <LinkButton onClick={() => void ipc.openExternal(preset.applyUrl)}>
                {t.model.applyKey}
              </LinkButton>
            )}
          </div>

          <div className="mt-[14px] grid grid-cols-2 gap-[12px]">
            <Field label={t.model.ownBase}>
              <TextInput
                value={baseUrl}
                onChange={(v) => {
                  setBaseEdit(v)
                  setTest(null)
                  setModels([])
                  setListMsg(null)
                }}
                mono
                placeholder={isCustomLike ? 'https://your-gateway.example.com/v1' : 'https://api.example.com/v1'}
              />
            </Field>
            <Field label={t.model.ownModel} hint={models.length > 0 ? t.model.pickFromList : undefined}>
              {models.length > 0 ? (
                <select
                  value={model}
                  onChange={(e) => {
                    setModelEdit(e.target.value)
                    setTest(null)
                  }}
                  data-testid="model-select"
                  className="h-[var(--hl-input-h)] w-full rounded-md border border-line bg-window px-3 text-md text-ink outline-none focus:border-amber/60"
                >
                  <option value="">{t.model.pickPlaceholder}</option>
                  {models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <TextInput
                  value={model}
                  onChange={(v) => {
                    setModelEdit(v)
                    setTest(null)
                  }}
                  mono
                  placeholder={t.model.modelPlaceholder}
                />
              )}
            </Field>
            <Field label={t.model.ownKey} hint={local ? t.model.localNoKey : undefined}>
              <TextInput
                value={apiKey}
                onChange={(v) => {
                  setApiKey(v)
                  setTest(null)
                }}
                mono
                password
                placeholder={local ? t.model.localKeyPlaceholder : 'sk-…'}
              />
            </Field>
            <div className="flex flex-col justify-end gap-[10px]">
              <div className="flex gap-[10px]">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={listBusy || !baseUrl.trim()}
                  leading={listBusy ? <Spinner size={14} /> : undefined}
                  onClick={() => void readModels()}
                  data-testid="model-read-list"
                >
                  {listBusy ? t.model.reading : t.model.readList}
                </Button>
                <Button
                  size="sm"
                  disabled={testBusy || !baseUrl.trim() || !model.trim()}
                  leading={testBusy ? <Spinner size={14} /> : undefined}
                  onClick={() => void detect()}
                  data-testid="model-detect"
                >
                  {testBusy ? t.model.testing : t.model.test}
                </Button>
              </div>
              {listMsg && <div className="text-xs leading-[1.5] text-muted">{listMsg}</div>}
            </div>
          </div>

          <div className="mt-[14px]">
            <Checkbox
              on={effectiveSanitize}
              onChange={(v) => {
                setSanitize(v)
                setSanitizeTouched(true)
              }}
            >
              <span className="text-sm">{t.model.ownSanitize}</span>
              <span className="ml-1.5 text-xs text-muted">
                {sanitizeTouched ? t.model.sanitizeManual : suggestedSanitize ? t.model.sanitizeSuggested : t.model.sanitizeOff}
              </span>
            </Checkbox>
          </div>

          {test && <DetectResult t={t} test={test} />}
        </div>
      )}

      {/* 网页管理勾选框：官方 / 自带 / 稍后都适用 */}
      <div className="mt-[20px] rounded-lg border border-line bg-card px-5 py-4">
        <Checkbox on={webManage} onChange={setWebEdit}>
          <span className="text-sm font-medium text-ink">{t.model.webManage}</span>
        </Checkbox>
        <div className="mt-[6px] text-xs leading-[1.6] text-muted">
          {webManage ? t.model.webManageOn : t.model.webManageOff}
        </div>
      </div>

      {/* P1 · 按用途指定模型（官方内置额度下隐藏：网关侧已经分好 hunter-chat / hunter-deep） */}
      {!isBuiltin && !isLater && (
        <div className="mt-[20px] rounded-lg border border-line bg-card px-5 py-4">
          <button
            type="button"
            className="flex w-full items-center justify-between text-left"
            onClick={() => setAdvanced((v) => !v)}
            data-testid="model-advanced-toggle"
          >
            <span className="text-sm font-medium text-ink">{t.model.advancedTitle}</span>
            <span className="text-xs text-muted">{advanced ? t.common.close : t.model.advancedOpen}</span>
          </button>
          {advanced && (
            <>
              <p className="mt-[8px] text-xs leading-[1.6] text-muted">{t.model.advancedHint}</p>
              <div className="mt-[12px] grid grid-cols-2 gap-[12px]">
                {ROLES.map((r) => (
                  <Field key={r.key} label={t.model.roles[r.id]}>
                    <TextInput
                      value={agents[r.key] ?? ''}
                      onChange={(v) => patchAgent(r.key, v)}
                      mono
                      placeholder={t.model.followMain}
                    />
                  </Field>
                ))}
              </div>
              <p className="mt-[10px] text-xs leading-[1.6] text-muted">{t.model.advancedDetectNote}</p>
            </>
          )}
        </div>
      )}
    </WizardLayout>
  )
}
