import type { ReactNode, RefObject } from 'react'
import { Stepper, type StepperItem } from './Stepper'
import type { StepId } from '../state/machine'

/**
 * 向导页骨架（视觉稿第 1、2 张）：左侧步骤条 250px + 右侧内容区。
 * 内容区左右内边距 48px（实测 96px@2x），底部一条分隔线 + 按钮行。
 */
export function WizardLayout({
  title,
  intro,
  children,
  footerLeft,
  footerRight,
  /** 0.1.34：底部按钮行上方的一行固定说明（模型设置第 2 步用）。 */
  footerNote,
  stepSubtitles = {},
  steps,
  contentRef,
}: {
  title: ReactNode
  intro?: ReactNode
  children?: ReactNode
  footerLeft?: ReactNode
  footerRight?: ReactNode
  footerNote?: ReactNode
  stepSubtitles?: Partial<Record<StepId, string>>
  /** 自定义步骤条（模型设置向导用）；不传时仍是首次安装的状态机步骤。 */
  steps?: StepperItem[]
  /** 需要自己控制滚动位置时传进来（模型向导换步后回到顶部）。 */
  contentRef?: RefObject<HTMLDivElement | null>
}) {
  return (
    <div className="flex min-h-0 flex-1">
      <Stepper subtitles={stepSubtitles} steps={steps} />
      <section className="flex min-w-0 flex-1 flex-col bg-window px-wizard">
        <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto pt-[34px]">
          <h1 className="text-4xl font-semibold leading-[1.25] text-ink">{title}</h1>
          {intro && <p className="mt-[16px] max-w-[700px] text-md leading-[1.55] text-body">{intro}</p>}
          {children}
          <div className="h-6" />
        </div>
        {(footerLeft || footerRight || footerNote) && (
          <footer
            className={`shrink-0 border-t border-line pb-[40px] ${
              footerNote ? 'pt-[14px]' : 'pt-[26px]'
            }`}
          >
            {footerNote && (
              <div
                className="mb-[10px] text-xs leading-[1.5] text-muted"
                data-testid="wizard-footer-note"
              >
                {footerNote}
              </div>
            )}
            {/* 960×640 下第 2 步左侧两个按钮 + 右侧“手动填写/主按钮”可能放不下一行：
                允许换行，宁可 footer 高一点，也不要横向截断。 */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">{footerLeft}</div>
              <div className="flex flex-wrap items-center justify-end gap-3">{footerRight}</div>
            </div>
          </footer>
        )}
      </section>
    </div>
  )
}

/** 没有步骤条的整页（设置 / 日志 / 反馈 / 错误页）。 */
export function PlainLayout({
  title,
  right,
  children,
  footer,
}: {
  title?: ReactNode
  right?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col bg-window px-panel">
      {title && (
        <header className="flex shrink-0 items-center justify-between pb-[20px] pt-[30px]">
          <h1 className="text-3xl font-semibold leading-tight text-ink">{title}</h1>
          <div className="flex items-center gap-3">{right}</div>
        </header>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto pb-6">{children}</div>
      {footer && (
        <footer className="flex shrink-0 items-center justify-between border-t border-line pb-[32px] pt-[22px]">
          {footer}
        </footer>
      )}
    </section>
  )
}
