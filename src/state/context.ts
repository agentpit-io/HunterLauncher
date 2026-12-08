import { createContext, useContext } from 'react'
import type { Event, State } from './machine'
import type { Dict, Locale } from '../i18n'
import type { BootState } from '../lib/types'

/**
 * 叠在状态机之上的「抽屉页」：设置 / 日志 / 反馈 / 更新 / 备份与恢复 / 模型设置。
 * 关掉就回到状态机决定的页面。
 */
export type Overlay = 'settings' | 'logs' | 'feedback' | 'update' | 'backup' | 'modelSettings' | null

export interface Store {
  state: State
  send: (e: Event) => void
  locale: Locale
  setLocale: (l: Locale) => void
  t: Dict
  overlay: Overlay
  setOverlay: (o: Overlay) => void
  /**
   * 打开独立的模型设置向导（0.1.33）。
   *
   * `from` 记录用户是从哪一页进来的：关闭向导时回到那一页，
   * 不一律回运行面板（从设置页进来的人会觉得自己被赶走了）。
   */
  openModelSettings: (from: 'settings' | 'dashboard') => void
  /** 按 `modelSettingsFrom` 回到来源页；成功保存后也用它。 */
  closeModelSettings: () => void
  /** 本次向导的来源页；只在向导打开期间有意义。 */
  modelSettingsFrom: 'settings' | 'dashboard' | null
  /**
   * 模型成功保存后自增。运行面板把它放进 `useAsync` 的依赖里，
   * 回到面板时重新读一次真实状态，而不是继续显示旧的模型名。
   */
  modelRevision: number
  markModelChanged: () => void
  demo: boolean
  /**
   * 一句要带到下一页去的话（I11 · U1）。
   *
   * 目前唯一的来源：错误页复查发现「其实已经好了」，界面自己切到运行面板 ——
   * 切过去之后得有人告诉用户刚才发生了什么，否则那一下会像是界面自己乱跳。
   */
  notice: string | null
  setNotice: (n: string | null) => void
  /**
   * 开机那一次复查的结果（I12 · R1）。
   *
   * 「正在检查 Hunter 状态」那一页与运行面板都读它 —— 判定在 Rust 侧做完了，
   * 前端不重新判一遍（两处各判一次必然会出现两个不一样的结论）。
   * 演示模式下是 null。
   */
  boot: BootState | null
  /**
   * 顶部栏点击「上传日志」按钮时触发的计数信号（I21）。
   * 每次点击自增 1 并同时切到 `logs` 抽屉页，`Logs.tsx` 监听此值自动上传后台日志并展示日志编码。
   */
  logUploadTrigger: number
  triggerLogUpload: () => void
}

export const StoreCtx = createContext<Store | null>(null)

export function useStore(): Store {
  const v = useContext(StoreCtx)
  if (!v) throw new Error('useStore 必须在 StoreProvider 内部使用')
  return v
}

/** 只要文案的地方用这个，少写一次解构。 */
export function useT(): Dict {
  return useStore().t
}
