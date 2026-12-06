import { createContext, useContext } from 'react'
import type { Event, State } from './machine'
import type { Dict, Locale } from '../i18n'
import type { BootState } from '../lib/types'

/** 叠在状态机之上的「抽屉页」：设置 / 日志 / 反馈 / 更新 / 备份与恢复。关掉就回到状态机决定的页面。 */
export type Overlay = 'settings' | 'logs' | 'feedback' | 'update' | 'backup' | null

export interface Store {
  state: State
  send: (e: Event) => void
  locale: Locale
  setLocale: (l: Locale) => void
  t: Dict
  overlay: Overlay
  setOverlay: (o: Overlay) => void
  /**
   * 打开设置页并定位到某一区域（v0.1.30）。
   *
   * 运行面板「修改模型设置」按钮用它 —— 点下去必须直接到模型那一块，
   * 而不是让用户自己在设置页里再找一遍。
   */
  openSettings: (focus?: 'model') => void
  /** 本次打开设置页要定位的区域；Settings 消费一次后置空。 */
  settingsFocus: 'model' | null
  clearSettingsFocus: () => void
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
