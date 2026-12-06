import type { ReactNode } from 'react'
import { Button } from './Button'
import { Card } from './Card'
import { AlertTriangle } from './Icons'

/**
 * 错误页第一屏（0.1.29）。
 *
 * 只放四样东西：标题、一句人话、一个主按钮、一行小字、折叠栏。
 * **长说明 / 错误码 / 诊断 / AI 建议全部在 `children` 里，默认不渲染** ——
 * 用户打开这一页就该知道下一步按哪个按钮，而不是先滚到底部再等两轮模型。
 *
 * 这个组件是纯展示的：状态与 IPC 都在 `ErrorPage` 里，测试可以单独渲染它，
 * 断言「收起时不渲染详情内容」。
 */
export function ErrorFirstScreen({
  title,
  hint,
  primaryLabel,
  primaryTestId = 'error-primary',
  primaryBusy = false,
  primaryDisabled = false,
  onPrimary,
  subline,
  detailsOpen,
  onToggleDetails,
  detailsLabel,
  detailsSummary,
  children,
}: {
  title: string
  hint: string
  primaryLabel: string
  primaryTestId?: string
  primaryBusy?: boolean
  primaryDisabled?: boolean
  onPrimary: () => void
  subline: string
  detailsOpen: boolean
  onToggleDetails: () => void
  detailsLabel: string
  detailsSummary: string
  /** 展开后才渲染的详情与诊断 */
  children?: ReactNode
}) {
  return (
    <Card className="max-w-[820px]" data-testid="error-first-screen">
      <div className="flex items-start gap-3">
        <AlertTriangle size={20} className="mt-[3px] shrink-0 text-danger" />
        <div className="min-w-0">
          <div className="text-2xl font-medium leading-tight text-ink">{title}</div>
          <p className="mt-[10px] text-md leading-[1.55] text-body">{hint}</p>
        </div>
      </div>

      <div className="mt-[16px] flex flex-wrap items-center gap-x-[14px] gap-y-2">
        <Button
          variant="primary"
          data-testid={primaryTestId}
          disabled={primaryBusy || primaryDisabled}
          onClick={onPrimary}
        >
          {primaryLabel}
        </Button>
        <span className="text-xs leading-[1.5] text-muted">{subline}</span>
      </div>

      <div className="mt-[16px] border-t border-line pt-[10px]">
        <button
          type="button"
          data-testid="error-details-toggle"
          aria-expanded={detailsOpen}
          className="flex w-full items-center gap-2 text-left transition-colors duration-150 hover:text-ink"
          onClick={onToggleDetails}
        >
          <span className="shrink-0 text-muted">{detailsOpen ? '▾' : '▸'}</span>
          <span className="text-sm font-medium text-body">{detailsLabel}</span>
          <span className="ml-auto truncate text-xs text-muted">{detailsSummary}</span>
        </button>
        {detailsOpen && (
          <div className="mt-[14px]" data-testid="error-details">
            {children}
          </div>
        )}
      </div>
    </Card>
  )
}
