import type { Dict } from '../i18n'
import type { OwnKeyCheck, ProbeItem } from '../lib/types'

/**
 * 三项真实检测结果：连通 / 对话 / 工具调用。
 *
 * 首次安装页与模型设置向导共用。失败的项原样显示 Rust 给的原因，
 * 跳过的项标「未检测」，**不许出现假勾**。
 */
export function DetectResult({ t, test }: { t: Dict; test: OwnKeyCheck }) {
  const rows: { label: string; item: ProbeItem }[] = [
    { label: t.model.checkConnectivity, item: test.connectivity },
    { label: t.model.checkChat, item: test.chat },
    { label: t.model.checkTools, item: test.tools },
  ]
  return (
    <div className="mt-[14px] rounded-md border border-line bg-window px-4 py-3" data-testid="model-detect-result">
      <div className={`text-sm font-medium ${test.ok ? 'text-success' : 'text-danger'}`}>
        {test.ok ? t.model.detectOk : t.model.detectFail}
      </div>
      <ul className="mt-[8px] flex flex-col gap-[6px]">
        {rows.map(({ label, item }) => (
          <li key={label} className="flex items-start gap-2 text-xs leading-[1.5]">
            <span
              className={`mt-[2px] inline-flex size-[14px] shrink-0 items-center justify-center rounded-full ${
                item.skipped
                  ? 'border border-line text-muted'
                  : item.ok
                    ? 'bg-success-soft text-success'
                    : 'bg-danger-soft text-danger'
              }`}
            >
              {item.skipped ? '–' : item.ok ? '✓' : '✕'}
            </span>
            <span className="min-w-0">
              <span className="text-body">{label}</span>
              <span className="ml-2 text-muted">
                {item.skipped ? t.model.checkSkipped : item.message}
              </span>
              {!item.skipped && item.elapsedMs > 0 && (
                <span className="ml-2 tnum text-muted">{item.elapsedMs} ms</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {test.local && <div className="mt-[8px] text-xs text-muted">{t.model.localDetectNote}</div>}
    </div>
  )
}
