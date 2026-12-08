import { CheckCircle } from './Icons'
import type { ProviderPreset } from '../lib/types'

/**
 * 服务商 / 本机 / 自定义预设卡。
 *
 * 首次安装页与独立的模型设置向导共用同一张卡：名称、厂商、地址、注意事项，
 * 以及键盘可选的 radio 语义。两边不再各画一份，避免样式与可访问性慢慢走样。
 */
export function PresetCard({
  preset,
  selected,
  disabled = false,
  disabledText,
  notes,
  onSelect,
  testId,
  wide = false,
}: {
  preset: ProviderPreset
  selected: boolean
  disabled?: boolean
  disabledText?: string
  notes: string[]
  onSelect: () => void
  testId: string
  wide?: boolean
}) {
  return (
    <div
      role="radio"
      tabIndex={disabled ? -1 : 0}
      aria-checked={selected}
      aria-disabled={disabled}
      data-testid={testId}
      onClick={disabled ? undefined : onSelect}
      onKeyDown={(e) => {
        if (disabled) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      className={`rounded-lg border bg-card p-4 text-left transition-colors duration-150 ${
        disabled
          ? 'cursor-not-allowed border-line opacity-50'
          : selected
            ? 'cursor-pointer border-amber/60'
            : 'cursor-pointer border-line hover:border-line-strong'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-md font-medium text-ink">{preset.title}</div>
          <div className="mt-[3px] text-xs text-muted">{preset.vendor}</div>
        </div>
        {selected && !disabled && <CheckCircle size={15} className="mt-[2px] shrink-0 text-amber" />}
      </div>
      {preset.baseUrl && (
        <div
          className={`mt-[8px] break-all font-mono text-xs leading-[1.45] text-muted ${wide ? '' : 'line-clamp-2'}`}
        >
          {preset.baseUrl}
        </div>
      )}
      {notes.length > 0 && (
        <ul className={`mt-[8px] flex flex-col gap-[4px] ${wide ? '' : 'line-clamp-3'}`}>
          {notes.slice(0, wide ? 4 : 2).map((n) => (
            <li key={n} className="text-xs leading-[1.5] text-body">
              · {n}
            </li>
          ))}
        </ul>
      )}
      {disabled && disabledText && <div className="mt-[8px] text-xs text-amber-text">{disabledText}</div>}
    </div>
  )
}
