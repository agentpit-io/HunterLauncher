import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, ChevronRight, LinkButton } from '../components/Button'
import { Card } from '../components/Card'
import { DetectResult } from '../components/DetectResult'
import { Checkbox, Field, TextInput } from '../components/Field'
import { Spinner } from '../components/Icons'
import { PresetCard } from '../components/ModelPresetCard'
import { WizardLayout } from '../components/WizardLayout'
import { useStore } from '../state/context'
import { useAsync } from '../lib/useAsync'
import * as ipc from '../lib/ipc'
import { PROVIDER_BY_ID, notesOf } from '../lib/presets'
import {
  BUILTIN_ID,
  ROLES,
  buildModelChoice,
  canReuseKey as canReuseSavedKey,
  canRunDetect,
  initialFields,
  keyStatus,
  localOf,
  providersOf,
  selectionFromSettings,
  step1Ready,
  step2Ready,
  suggestedSanitize as suggestedSanitizeFor,
} from '../lib/model-choice'
import type { OwnKeyCheck, ProviderPreset } from '../lib/types'
import type { StepperItem } from '../components/Stepper'

const EMPTY_AGENTS: Record<string, string> = {}

/**
 * 独立模型设置向导（0.1.33）。
 *
 * 三步：选服务商 → 配置与检测 → 保存并应用。与首次安装页共用
 * `PresetCard` / `DetectResult` / `model-choice` 里的分组、预填与请求体构造，
 * 这里只负责「向导本身的状态」。
 *
 * key 只在第 2 步的输入框里短暂存在；点保存时先构造请求体，再立刻从 React state
 * 抹掉。界面、日志、错误信息里都不回显明文。
 */
export function ModelSettings() {
  const { t, locale, closeModelSettings, markModelChanged } = useStore()
  const settings = useAsync(() => ipc.readSettings(), [])
  const d = settings.data

  const [step, setStep] = useState<1 | 2 | 3>(1)
  // undefined = 用户还没自己选过，跟着「上次配置」走；null = 明确不选。
  const [selectedEdit, setSelectedEdit] = useState<string | null | undefined>(undefined)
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
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  // 保存时 key 会从 state 里抹掉；摘要因此改记一份**不含 key 的状态**，
  // 保存结果出来后仍然能如实说「本次已填」。
  const [keyStateAtSave, setKeyStateAtSave] = useState<ReturnType<typeof keyStatus> | null>(null)
  // 换一步就回到顶部：第 1 步可能已经滚到很下面，直接进第 2 步会看不到标题。
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [step])

  const prefilled = selectionFromSettings(d)
  const selected = selectedEdit === undefined ? prefilled : selectedEdit
  const preset = selected ? PROVIDER_BY_ID[selected] : undefined
  const isBuiltin = selected === BUILTIN_ID

  const initial = initialFields(d, selected, preset)
  const baseUrl = baseEdit ?? initial.baseUrl
  const model = modelEdit ?? initial.model
  const local = localOf(preset, baseUrl)
  const reuseKey = canReuseSavedKey(d, baseUrl)
  const suggestedSanitize = suggestedSanitizeFor(preset, model)
  const effectiveSanitize = sanitizeTouched ? sanitize : suggestedSanitize
  const webManage = webEdit ?? d?.modelWebManage ?? true
  const agents = agentsEdit ?? d?.modelAgentModels ?? EMPTY_AGENTS
  const keyState = keyStatus({ apiKey, local, reuseKey })
  const shownKeyState = keyStateAtSave ?? keyState

  const step1Ok = step1Ready(selected, d?.hasHunterKey)
  const step2Ok = step2Ready({ selected, tested: !!test?.ok })
  const detectReady = canRunDetect({ baseUrl, model, apiKey, local, reuseKey })

  const cnProviders = useMemo(() => providersOf('cn'), [])
  const globalProviders = useMemo(() => providersOf('global'), [])
  const locals = useMemo(
    () => ['ollama', 'vllm'].map((id) => PROVIDER_BY_ID[id]).filter((p): p is ProviderPreset => !!p),
    [],
  )
  const aggregator = PROVIDER_BY_ID['aggregator']!
  const custom = PROVIDER_BY_ID['custom']!

  /** 当前模型一句话；没配置时如实说没配置，不假装已经选过。 */
  const currentLine =
    d && d.modelMode !== 'later' && d.modelName
      ? t.modelSettings.current(
          d.modelMode === 'own' ? t.modelSettings.modeOwn : t.modelSettings.modeGateway,
          d.modelName,
        )
      : t.modelSettings.currentUnset

  const steps: StepperItem[] = [
    {
      id: 'provider',
      title: t.modelSettings.step1,
      sub: t.modelSettings.step1Sub,
      status: step === 1 ? 'current' : 'done',
    },
    {
      id: 'config',
      title: t.modelSettings.step2,
      sub: t.modelSettings.step2Sub,
      status: step === 2 ? 'current' : step > 2 ? 'done' : 'todo',
    },
    {
      id: 'apply',
      title: t.modelSettings.step3,
      sub: t.modelSettings.step3Sub,
      status: step === 3 ? 'current' : 'todo',
    },
  ]

  function choose(id: string) {
    setSelectedEdit(id)
    // 换一家就回到那家的默认地址 / 模型；同上次那一张卡时，初始值仍从设置里带。
    setBaseEdit(null)
    setModelEdit(null)
    setApiKey('')
    setTest(null)
    setErr(null)
    setResult(null)
    setKeyStateAtSave(null)
    setModels([])
    setListMsg(null)
    setSanitizeTouched(false)
    // 回到上次那张卡时沿用按用途配置；换一家就清空（模型名多半不存在）。
    const same = d?.modelPresetId ? id === d.modelPresetId : id === prefilled
    setAgentsEdit(same ? null : {})
  }

  function patchAgent(key: string, value: string) {
    const next = { ...agents }
    if (value.trim()) next[key] = value
    else delete next[key]
    setAgentsEdit(next)
  }

  /** 检测与保存共用这一份请求体。 */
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
      setTest(null)
    } finally {
      setTestBusy(false)
    }
  }

  async function save() {
    // 先构造请求体，再立刻把 key 从 React state 里抹掉（红线 2）。
    const payload = choice()
    setKeyStateAtSave(keyStatus({ apiKey, local, reuseKey }))
    setApiKey('')
    setTest(null)
    setErr(null)
    setResult(null)
    setBusy(true)
    try {
      const message = await ipc.switchModel(payload)
      setResult({ ok: true, message })
      markModelChanged()
    } catch (e) {
      setResult({ ok: false, message: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <WizardLayout
      title={t.modelSettings.title}
      intro={t.modelSettings.intro}
      steps={steps}
      contentRef={scrollRef}
      footerLeft={
        <>
          <Button variant="ghost" disabled={busy} onClick={closeModelSettings}>
            {t.common.close}
          </Button>
          {step > 1 && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setResult(null)
                setKeyStateAtSave(null)
                setStep((s) => (s === 3 ? 2 : 1))
              }}
              data-testid="model-settings-back"
            >
              {t.common.back}
            </Button>
          )}
        </>
      }
      footerRight={
        <>
          {step === 3 && busy && (
            <span className="max-w-[360px] text-right text-xs leading-[1.5] text-muted">
              {t.modelSettings.progress}
            </span>
          )}
          {step === 1 && (
            <Button
              variant="primary"
              trailing={<ChevronRight />}
              disabled={!step1Ok}
              onClick={() => setStep(2)}
              data-testid="model-settings-next"
            >
              {t.common.next}
            </Button>
          )}
          {step === 2 && (
            <Button
              variant="primary"
              trailing={<ChevronRight />}
              disabled={!step2Ok || testBusy}
              onClick={() => setStep(3)}
              data-testid="model-settings-next"
            >
              {t.common.next}
            </Button>
          )}
          {step === 3 && !result && (
            <Button
              variant="primary"
              leading={busy ? <Spinner size={14} /> : undefined}
              disabled={busy || !step2Ok}
              onClick={() => void save()}
              data-testid="model-settings-save"
            >
              {busy ? t.modelSettings.saving : t.modelSettings.save}
            </Button>
          )}
          {step === 3 && result?.ok && (
            <Button variant="primary" onClick={closeModelSettings} data-testid="model-settings-done">
              {t.common.done}
            </Button>
          )}
          {step === 3 && result && !result.ok && (
            <Button
              variant="primary"
              onClick={() => {
                setResult(null)
                setKeyStateAtSave(null)
                setStep(2)
              }}
              data-testid="model-settings-edit-again"
            >
              {t.modelSettings.editAgain}
            </Button>
          )}
        </>
      }
    >
      <div
        className="mt-[18px] rounded-md border border-line bg-card px-4 py-3 text-sm leading-[1.5] text-body"
        data-testid="model-settings-current"
      >
        {currentLine}
      </div>

      {settings.error && (
        <div className="mt-[10px] text-xs leading-[1.5] text-danger">
          {t.modelSettings.loadFailed(`${settings.error.code} · ${settings.error.message}`)}
        </div>
      )}

      {step === 1 && (
        <div data-testid="model-settings-step1">
          <Group title={t.model.builtinGroup}>
            <PresetCard
              preset={PROVIDER_BY_ID[BUILTIN_ID]!}
              selected={selected === BUILTIN_ID}
              disabled={!d?.hasHunterKey}
              disabledText={t.model.builtinNeedsKey}
              notes={notesOf(PROVIDER_BY_ID[BUILTIN_ID]!, locale)}
              onSelect={() => choose(BUILTIN_ID)}
              testId={`model-settings-preset-${BUILTIN_ID}`}
              wide
            />
          </Group>

          <Group title={t.model.cnGroup}>
            <div className="grid grid-cols-2 gap-[10px] lg:grid-cols-3">
              {cnProviders.map((p) => (
                <PresetCard
                  key={p.id}
                  preset={p}
                  selected={selected === p.id}
                  notes={notesOf(p, locale)}
                  onSelect={() => choose(p.id)}
                  testId={`model-settings-preset-${p.id}`}
                />
              ))}
            </div>
          </Group>

          <Group title={t.model.globalGroup}>
            <div className="grid grid-cols-2 gap-[10px] lg:grid-cols-3">
              {globalProviders.map((p) => (
                <PresetCard
                  key={p.id}
                  preset={p}
                  selected={selected === p.id}
                  notes={notesOf(p, locale)}
                  onSelect={() => choose(p.id)}
                  testId={`model-settings-preset-${p.id}`}
                />
              ))}
            </div>
          </Group>

          <Group title={t.model.localGroup}>
            <div className="grid grid-cols-2 gap-[10px]">
              {locals.map((p) => (
                <PresetCard
                  key={p.id}
                  preset={p}
                  selected={selected === p.id}
                  notes={notesOf(p, locale)}
                  onSelect={() => choose(p.id)}
                  testId={`model-settings-preset-${p.id}`}
                />
              ))}
            </div>
          </Group>

          <Group title={t.modelSettings.otherGroup}>
            <div className="grid grid-cols-2 gap-[10px]">
              {[aggregator, custom].map((p) => (
                <PresetCard
                  key={p.id}
                  preset={p}
                  selected={selected === p.id}
                  notes={notesOf(p, locale)}
                  onSelect={() => choose(p.id)}
                  testId={`model-settings-preset-${p.id}`}
                />
              ))}
            </div>
          </Group>
        </div>
      )}

      {step === 2 && preset && (
        <div className="mt-[18px]" data-testid="model-settings-step2">
          <div className="rounded-lg border border-line bg-card px-5 py-4">
            <div className="flex items-start justify-between gap-[16px]">
              <div className="min-w-0">
                <div className="text-md font-medium text-ink">{preset.title}</div>
                <div className="mt-[4px] text-xs text-muted">{preset.vendor}</div>
              </div>
              <LinkButton onClick={() => setStep(1)} data-testid="model-settings-change-provider">
                {t.modelSettings.changeProvider}
              </LinkButton>
            </div>

            {isBuiltin ? (
              <div className="mt-[14px] text-sm leading-[1.6] text-body">
                {t.modelSettings.builtinNote(preset.baseUrl, preset.modelHint)}
              </div>
            ) : (
              <>
                <div className="mt-[14px] grid grid-cols-2 gap-[12px]">
                  <Field label={t.model.ownBase}>
                    <TextInput
                      value={baseUrl}
                      onChange={(v) => {
                        setBaseEdit(v)
                        setKeyStateAtSave(null)
                        setTest(null)
                        setModels([])
                        setListMsg(null)
                      }}
                      mono
                      testId="model-settings-base"
                      placeholder={
                        preset.kind === 'aggregator' || preset.kind === 'custom'
                          ? 'https://your-gateway.example.com/v1'
                          : 'https://api.example.com/v1'
                      }
                    />
                  </Field>
                  <Field label={t.model.ownModel} hint={models.length > 0 ? t.model.pickFromList : undefined}>
                    {models.length > 0 ? (
                      <select
                        value={model}
                        onChange={(e) => {
                          setModelEdit(e.target.value)
                          setKeyStateAtSave(null)
                          setTest(null)
                        }}
                        data-testid="model-settings-select"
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
                          setKeyStateAtSave(null)
                          setTest(null)
                        }}
                        mono
                        testId="model-settings-model"
                        placeholder={t.model.modelPlaceholder}
                      />
                    )}
                  </Field>
                  <Field label={t.model.ownKey} hint={local ? t.model.localNoKey : undefined}>
                    <TextInput
                      value={apiKey}
                      onChange={(v) => {
                        setApiKey(v)
                        setKeyStateAtSave(null)
                        setTest(null)
                      }}
                      mono
                      password
                      testId="model-settings-key"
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
                        data-testid="model-settings-read-list"
                      >
                        {listBusy ? t.model.reading : t.model.readList}
                      </Button>
                      <Button
                        size="sm"
                        disabled={testBusy || !detectReady}
                        leading={testBusy ? <Spinner size={14} /> : undefined}
                        onClick={() => void detect()}
                        data-testid="model-settings-detect"
                      >
                        {testBusy ? t.model.testing : t.model.test}
                      </Button>
                    </div>
                    {listMsg && <div className="text-xs leading-[1.5] text-muted">{listMsg}</div>}
                    {reuseKey && keyState === 'reused' && (
                      <div className="text-xs leading-[1.5] text-muted">{t.modelSettings.keyReuseHint}</div>
                    )}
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
                      {sanitizeTouched
                        ? t.model.sanitizeManual
                        : suggestedSanitize
                          ? t.model.sanitizeSuggested
                          : t.model.sanitizeOff}
                    </span>
                  </Checkbox>
                </div>

                {err && (
                  <div className="mt-[12px] text-sm leading-[1.5] text-danger" data-testid="model-settings-error">
                    {err}
                  </div>
                )}
                {test && <DetectResult t={t} test={test} />}
                {!test && !testBusy && (
                  <div className="mt-[12px] text-xs leading-[1.5] text-muted">{t.modelSettings.detectNeeded}</div>
                )}
              </>
            )}
          </div>

          <div className="mt-[16px] rounded-lg border border-line bg-card px-5 py-4">
            <Checkbox on={webManage} onChange={setWebEdit}>
              <span className="text-sm font-medium text-ink">{t.model.webManage}</span>
            </Checkbox>
            <div className="mt-[6px] text-xs leading-[1.6] text-muted">
              {webManage ? t.model.webManageOn : t.model.webManageOff}
            </div>
          </div>

          {!isBuiltin && (
            <div className="mt-[16px] rounded-lg border border-line bg-card px-5 py-4">
              <button
                type="button"
                className="flex w-full items-center justify-between text-left"
                onClick={() => setAdvanced((v) => !v)}
                data-testid="model-settings-advanced-toggle"
              >
                <span className="text-sm font-medium text-ink">{t.model.advancedTitle}</span>
                <span className="text-xs text-muted">
                  {advanced ? t.common.close : t.model.advancedOpen}
                </span>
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
        </div>
      )}

      {step === 3 && preset && (
        <div className="mt-[18px]" data-testid="model-settings-step3">
          <Card padded={false} className="px-5 py-4" data-testid="model-settings-summary">
            <div className="text-sm font-medium text-ink">{t.modelSettings.summaryTitle}</div>
            <dl className="mt-[12px] grid grid-cols-2 gap-x-[24px] gap-y-[10px]">
              <SummaryRow label={t.modelSettings.summaryProvider} value={preset.title} />
              <SummaryRow label={t.modelSettings.summaryBase} value={isBuiltin ? preset.baseUrl : baseUrl} mono />
              <SummaryRow
                label={t.modelSettings.summaryModel}
                value={isBuiltin ? preset.modelHint : model || t.app.noData}
                mono
              />
              <SummaryRow
                label={t.modelSettings.summaryKey}
                value={t.modelSettings.keyStates[shownKeyState]}
              />
              <SummaryRow
                label={t.modelSettings.summarySchema}
                value={isBuiltin || !effectiveSanitize ? t.common.off : t.common.on}
              />
              <SummaryRow
                label={t.modelSettings.summaryWeb}
                value={webManage ? t.common.on : t.common.off}
              />
              <SummaryRow
                label={t.modelSettings.summaryAgents}
                value={
                  isBuiltin
                    ? t.modelSettings.agentsNone
                    : t.modelSettings.agentsCount(Object.keys(agents).length)
                }
              />
            </dl>
          </Card>

          <div className="mt-[14px] text-xs leading-[1.6] text-muted">{t.modelSettings.saveHint}</div>

          {result && (
            <div
              data-testid="model-settings-result"
              className={`mt-[16px] rounded-lg border px-5 py-4 ${
                result.ok ? 'border-success/40 bg-success-soft' : 'border-danger/40 bg-danger-soft'
              }`}
            >
              <div className={`text-sm font-medium ${result.ok ? 'text-success' : 'text-danger'}`}>
                {result.ok ? t.modelSettings.successTitle : t.modelSettings.failureTitle}
              </div>
              <div className="selectable mt-[8px] break-all text-sm leading-[1.6] text-body">
                {result.message}
              </div>
            </div>
          )}
        </div>
      )}
    </WizardLayout>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-[24px] first:mt-[16px]">
      <div className="mb-[10px] text-sm font-medium text-ink">{title}</div>
      {children}
    </div>
  )
}

function SummaryRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs leading-[1.4] text-muted">{label}</dt>
      <dd className={`mt-[3px] break-all text-sm leading-[1.5] text-ink-2 ${mono ? 'tnum font-mono' : ''}`}>
        {value}
      </dd>
    </div>
  )
}
