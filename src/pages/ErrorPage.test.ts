import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ErrorFirstScreen } from '../components/ErrorFirstScreen'
import zhCN from '../i18n/zh-CN'
import { errorPrimary, runInstallOnce } from '../lib/errorInstall'
import type { RuntimeInstallInfo } from '../lib/types'

const info: RuntimeInstallInfo = {
  available: true,
  reason: null,
  components: 5,
  missing: 5,
  missingBytes: 453_243_466,
  missingHuman: '432.2 MB',
  totalBytes: 453_243_466,
  runtimeDir: '~/.hunter/runtime',
  needsPassword: false,
}

function renderFirstScreen(opts: {
  code: string
  detailsOpen?: boolean
  installState?: 'idle' | 'running' | 'failed' | 'done'
  details?: string
}) {
  const t = zhCN
  const codeInfo = t.error.codes[opts.code as keyof typeof t.error.codes] ?? t.error.codes.E_UNKNOWN
  const primary = errorPrimary(opts.code, t, info, opts.installState ?? 'idle')
  return renderToStaticMarkup(
    createElement(
      ErrorFirstScreen,
      {
        title: codeInfo.title,
        hint: primary.hint ?? codeInfo.hint,
        primaryLabel: primary.label,
        primaryTestId: primary.testId,
        primaryBusy: opts.installState === 'running',
        primaryDisabled: primary.disabled,
        onPrimary: () => {},
        subline: primary.subline,
        detailsOpen: !!opts.detailsOpen,
        onToggleDetails: () => {},
        detailsLabel: opts.detailsOpen ? t.error.detailsHide : t.error.detailsShow,
        detailsSummary: t.error.detailsSummary(0, 6),
      },
      opts.details ? createElement('div', null, opts.details) : null,
    ),
  )
}

describe('0.1.29 · 错误页第一屏', () => {
  it('E_DOCKER_MISSING 第一屏就渲染「替我把 Docker 装好」，默认不渲染详情内容', () => {
    const html = renderFirstScreen({ code: 'E_DOCKER_MISSING', details: 'DETAIL_MARKER' })
    expect(html).toContain(zhCN.error.primaryInstall)
    expect(html).toContain('error-install-docker')
    expect(html).toContain(zhCN.error.detailsShow)
    expect(html).toContain('0/6')
    // **没有展开就不该出现详情里的任何东西** —— 错误码 / 详细信息 / AI 面板
    expect(html).not.toContain('DETAIL_MARKER')
    expect(html).not.toContain('data-testid="error-details"')
    expect(html).not.toContain(zhCN.error.codeLabel)
    expect(html).not.toContain(zhCN.error.detailLabel)
  })

  it('展开后才渲染详情区', () => {
    const html = renderFirstScreen({
      code: 'E_DOCKER_MISSING',
      detailsOpen: true,
      details: 'DETAIL_MARKER',
    })
    expect(html).toContain('DETAIL_MARKER')
    expect(html).toContain(zhCN.error.detailsHide)
  })

  it('进行中时按钮禁用并显示「正在装 Docker…」', () => {
    const html = renderFirstScreen({ code: 'E_DOCKER_MISSING', installState: 'running' })
    expect(html).toContain(zhCN.error.primaryInstalling)
    expect(html).toMatch(/disabled/)
  })

  it('其他错误码（E_PULL_FAILED）不会被误改成 Docker 文案', () => {
    const p = errorPrimary('E_PULL_FAILED', zhCN, info, 'idle')
    expect(p.kind).toBe('retry')
    expect(p.label).toBe(zhCN.error.primaryRetry)
    expect(p.testId).toBe('error-retry')
    expect(p.subline).toBe(zhCN.error.retrySubline)
    const html = renderFirstScreen({ code: 'E_PULL_FAILED' })
    expect(html).toContain(zhCN.error.codes.E_PULL_FAILED.title)
    expect(html).not.toContain(zhCN.error.primaryInstall)
  })
})

describe('0.1.29 · 一键装 Docker 只调一次 IPC', () => {
  it('进行中再点一次不会再发 IPC；开始时就进入进行中状态', async () => {
    let calls = 0
    let release!: (v: string) => void
    const pending = new Promise<string>((r) => {
      release = r
    })
    const busy = { current: false }
    const seen: string[] = []
    const deps = {
      install: () => {
        calls += 1
        return pending
      },
      onStart: () => seen.push('start'),
      onDone: (m: string) => seen.push(`done:${m}`),
      onError: (e: unknown) => seen.push(`error:${String(e)}`),
    }
    const first = runInstallOnce(busy, deps)
    // onStart 在 await 之前就发生了 —— 按钮此刻是「进行中」
    expect(seen).toEqual(['start'])
    const second = await runInstallOnce(busy, deps)
    expect(second).toBe(false)
    expect(calls).toBe(1)
    release('装好了')
    expect(await first).toBe(true)
    expect(seen).toEqual(['start', 'done:装好了'])
    expect(busy.current).toBe(false)
  })
})
