import type { Dict } from '../i18n'
import type { RuntimeInstallInfo } from './types'

/**
 * 错误页第一屏的主按钮该是什么（0.1.29）。
 *
 * 只有 `E_DOCKER_MISSING` 换成「替我把 Docker 装好」；其他错误码**不许**
 * 被误改成 Docker 文案 —— 它们最该做的仍然是「重试」。
 */
export type InstallState = 'idle' | 'running' | 'failed' | 'done'

export interface ErrorPrimary {
  kind: 'install' | 'retry'
  label: string
  testId: string
  disabled: boolean
  /** 覆盖错误码自带的那句 hint（装失败 / 装好了时用） */
  hint: string | null
  subline: string
}

export function errorPrimary(
  code: string,
  t: Dict,
  info: RuntimeInstallInfo | null,
  state: InstallState,
): ErrorPrimary {
  const isDocker = code === 'E_DOCKER_MISSING'
  // 平台装不了时不假装能装：主按钮退回「重试」，小字说明为什么
  const installable = isDocker && (!info || info.available)

  if (installable) {
    const label =
      state === 'running'
        ? t.error.primaryInstalling
        : state === 'failed'
          ? t.error.primaryInstallRetry
          : t.error.primaryInstall
    return {
      kind: 'install',
      label,
      testId: 'error-install-docker',
      disabled: state === 'running',
      hint:
        state === 'failed'
          ? t.error.installFailed
          : state === 'done'
            ? t.error.installDone
            : null,
      subline: sublineFor(t, info, state),
    }
  }

  return {
    kind: 'retry',
    label: t.error.primaryRetry,
    testId: 'error-retry',
    disabled: false,
    hint: isDocker && info && !info.available ? t.error.installUnsupported : null,
    subline:
      isDocker && info && !info.available
        ? (info.reason ?? t.error.installUnsupported)
        : t.error.retrySubline,
  }
}

function sublineFor(t: Dict, info: RuntimeInstallInfo | null, state: InstallState): string {
  if (state === 'failed') return ''
  if (!info) return t.error.installSublineIdle
  if (info.components === 0) return t.error.installHintNoNumbers
  if (info.missing === 0) return t.error.installAllReady
  const base = t.error.installHint(info.components, info.missing, info.missingHuman)
  return info.needsPassword ? `${base} · ${t.error.installNeedsPassword}` : base
}

/**
 * 点一下只跑一次。`busy` 用 ref 而不是 state —— state 要等下一次渲染才生效，
 * 双击的第二个事件会在那之前进来。
 *
 * 返回 `true` 表示这一次真的发起了 IPC，`false` 表示已经有一次在跑、被挡掉了。
 */
export async function runInstallOnce(
  busy: { current: boolean },
  deps: {
    install: () => Promise<string>
    onStart: () => void
    onDone: (message: string) => void
    onError: (error: unknown) => void
  },
): Promise<boolean> {
  if (busy.current) return false
  busy.current = true
  deps.onStart()
  try {
    deps.onDone(await deps.install())
    return true
  } catch (e) {
    deps.onError(e)
    return true
  } finally {
    busy.current = false
  }
}

/** 错误对象 → 一句能放进详情里的原话。 */
export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
