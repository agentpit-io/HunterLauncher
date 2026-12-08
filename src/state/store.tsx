import { useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import { INITIAL_STATE, transition, type State } from './machine'
import { StoreCtx, type Overlay, type Store } from './context'
import { dictOf, guessLocale, type Locale } from '../i18n'
import type { BootState } from '../lib/types'
import * as ipc from '../lib/ipc'
import { DEMO, demoPage, demoSeed } from '../lib/ipc'

/** 演示模式下用 __HUNTER_DEMO_PAGE__ 直接打开某一页，给截图脚本用。 */
const DEMO_STATES: Record<string, State> = {
  welcome: { name: 'Welcome' },
  // I12：开机那一页（不超过 1 秒，但截图要留档）与「检测到上次的数据」那一页
  booting: { name: 'Booting' },
  'data-found': { name: 'DataFound' },
  docker: { name: 'CheckDaemon' },
  'docker-missing': { name: 'InstallDockerGuide' },
  // R5 · U-03：装到哪块盘。disk = 有得选；disk-none = 一块合格的盘都没有
  // （S-01 返回 None 那一格，看的是界面**有没有话说**）
  disk: { name: 'ChooseRuntimeDisk' },
  'disk-none': { name: 'ChooseRuntimeDisk' },
  key: { name: 'NeedKey' },
  // I14 · F3：「只删除应用，保留数据」之后重装时的 key 页 ——
  // 上面是「沿用上次保留的 key」那张卡片，输入框收起来
  'key-kept': { name: 'NeedKey' },
  // 同上那一档旁边：留着的那一项不是一把 key 的样子，沿用不了，但界面上要说明为什么
  'key-shape': { name: 'NeedKey' },
  model: { name: 'ChooseModel' },
  // v0.1.26：三条来源在模型页的默认落点（截图脚本用）
  'model-own': { name: 'ChooseModel', source: 'own' },
  'model-later': { name: 'ChooseModel', source: 'none' },
  'model-no-key': { name: 'ChooseModel', source: 'own' },
  consent: { name: 'Consent' },
  auto: { name: 'AutoInstalling' },
  'auto-need-user': { name: 'AutoInstalling' },
  start: { name: 'Starting' },
  done: { name: 'Done' },
  dashboard: { name: 'Ready' },
  'dashboard-quota-exhausted': { name: 'Ready' },
  // I13 · R7：运行面板顶上那条异常提醒（磁盘 / 反复重启）
  'dashboard-alert': { name: 'Ready' },
  // I13 · R6：备份与恢复那一页，以及它上面的「恢复数据」确认弹窗
  backup: { name: 'Ready' },
  'backup-restore': { name: 'Ready' },
  // I13 · R4：删除应用（三步里的前两步：选范围 + 逐字输入）
  uninstall: { name: 'Ready' },
  'uninstall-all': { name: 'Ready' },
  // I7：升级上来的老机器（网页端口还对局域网开着）看到的那条横幅
  'dashboard-lan': { name: 'Ready' },
  // I16 · P0-4：六个容器全 exited。看的是顶上那行大字与副标题**不再打架**
  'dashboard-stopped': { name: 'Ready' },
  // v0.1.30：运行面板「当前模型」卡片的另外两档（自带云模型 / 还没选）
  'dashboard-model-own': { name: 'Ready' },
  'dashboard-model-later': { name: 'Ready' },
  // R1：装过但运行时问不出来 —— 顶上那块说清「装过、不用重装」，
  // 主按钮是「启动运行时」（**不是**「重新安装」）
  'dashboard-runtime-down': { name: 'Ready' },
  // I16 · P0-3：定时备份根本没挂上的那条红横幅
  'dashboard-schedule-broken': { name: 'Ready' },
  settings: { name: 'Ready' },
  // I7：同一件事在设置页里的样子（只读说明 + 一键收紧）
  'settings-lan': { name: 'Ready' },
  logs: { name: 'Ready' },
  'logs-uploaded': { name: 'Ready' },
  feedback: { name: 'Ready' },
  update: { name: 'Ready' },
  // I7：接管态的运行面板（App.tsx 里按 takeoverState().active 决定渲染哪一个）
  takeover: { name: 'Ready' },
  'auto-review': { name: 'AutoInstalling' },
  'auto-takeover-offer': { name: 'AutoInstalling' },
  error: {
    name: 'Error',
    code: 'E_START_TIMEOUT',
    from: 'Starting',
    detail: 'opencode 在 180 秒内没有变成 healthy（docker compose ps 的 Health 字段一直是 starting）',
  },
  // I11：错误页复查发现「其实已经好了」。这一页会**自己跳到运行面板** ——
  // 截出来的图正是那一跳之后的样子（顶上那条绿色横幅），也就是 U1 要的证据
  'error-recovered': {
    name: 'Error',
    code: 'E_START_TIMEOUT',
    from: 'AutoInstalling',
    detail: 'opencode 在 180 秒内没有变成 healthy（docker compose ps 的 Health 字段一直是 starting）',
  },
  // I16：**拉着拉着不动了**（客户 Mac 上 0.1.15 那次的现场）。
  // 和 error（E_START_TIMEOUT）分开截一张：这一档的说法完全不同 ——
  // 不是「源不通」，是「连上了不给数据」，而且错误页上多一个「上传日志给我们」
  'error-stalled': {
    name: 'Error',
    code: 'E_PULL_STALLED',
    from: 'AutoInstalling',
    detail:
      '从「中国国内云服务」拉了 1 分 30 秒，已下载 12.4 MB / 共 748 MB。这个源试过了 —— 连得上、就是不给数据。',
  },
  // I16：一键上传日志的两屏（预览 / 传完拿到追踪码），从运行面板的诊断区点开
  'upload-preview': { name: 'Ready' },
  'upload-done': { name: 'Ready' },
  // I16：强退之后留下的中间态 —— 运行面板顶上那张「上一次升级没做完」
  'dashboard-interrupted': { name: 'Ready' },
  // I17 · P0-3：同上一张卡片，但**六个容器全停**（客户 HL-GFV764 的现场，
  // 0.1.17 恰好判不出来的那一格）。卡片本身在运行面板上，所以状态仍是 Ready
  'dashboard-interrupted-stopped': { name: 'Ready' },
  // I17 · P0-4：升级进行中点退出被拦下的那一句。它盖在运行面板上，
  // 所以底色也得是运行面板（这一条原来漏登记，截出来是开机屏 + 一个弹窗）
  'quit-guard': { name: 'Ready' },
  // I17 · §4.2②：升级前置体检发现「当前源还没有这一版」。页面本身是更新页
  // （见下面 `initialOverlay` 里那一条）。
  //
  // **只登记页面，不自动弹那一问**：试过两种写法（依赖本页数据的 effect、
  // 挂载时自己问一次版本），在演示构建里都没能让弹窗出来，而 `checkHunterUpdate`
  // 与 `upgradePreflight` 的演示分支本身是对的。没有查出根因之前不硬凑 ——
  // 截图里那一屏改成**真点两下**（运行面板上没有这一版时点「升级」→ 确认框里再点
  // 「升级」）。详见 I17 迭代报告「截图」一节。
  'update-no-tag': { name: 'Ready' },
  // I18 · U5：**升级进行中**那一屏（含字节进度、网速、预计剩余）。
  //
  // 这一页与 `update-no-tag` 不一样：它要的「正在升级」那一块**只由 `st.running`
  // 决定**，而 `st` 在真机上是点出来的。演示模式下由 `ipc.upgradeStatus()` 的
  // 演示分支直接给（见 `ipc.ts`），页面自己不需要点任何东西 —— 截图脚本因此点得稳。
  'update-running': { name: 'Ready' },
  // 换源重试那一档（`attempt=2`）：ETA 已作废重算，显示的是「剩余时间未知」，
  // 同时明细展开（A5-3 / A5-4）
  'update-retry': { name: 'Ready' },
  // I19 · P1-C：**「修不好」那一屏**（5 轮自愈用满仍失败）：过程流四张卡 +
  // 「自己试了几次 / 回滚了没有 / 备份在哪」+ 「把日志交给开发者」按钮。
  'update-repair-failed': { name: 'Ready' },
  // A6 那两屏（点「把日志交给开发者」之后的预览 / 完成）——同样落在更新页上
  'upgrade-upload-preview': { name: 'Ready' },
  'upgrade-upload-done': { name: 'Ready' },
  // I9：上一次没装成功留下的内置运行时残骸（用户 Mac 上 0.1.8 那次的现场）。
  // 这一页同时也是「启动器已经替你做了这几步」那一块的样子
  'error-builtin': {
    name: 'Error',
    code: 'E_BUILTIN_DOWN',
    from: 'CheckDocker',
    detail:
      'Hunter 自己那套运行时装好了，虚拟机没起来。这不是你装的 Docker —— 它是上一次安装下到 ~/.hunter/runtime 里的，该走内置那条路把它起起来。',
  },
}

function initialState(): State {
  const page = demoPage()
  if (page && DEMO_STATES[page]) return DEMO_STATES[page]
  return transition(INITIAL_STATE, { type: 'BOOT' })
}

function initialOverlay(): Overlay {
  const page = demoPage()
  if (page === 'settings-lan' || page === 'settings-backup') return 'settings'
  // I13：「备份与恢复」是一张新的抽屉页
  if (page === 'backup' || page === 'backup-restore') return 'backup'
  // I17：前置体检那一屏是**更新页**上的一问，不是独立一页
  if (page === 'update-no-tag') return 'update'
  // I18 · U5：升级进行中那两屏也是更新页
  if (page === 'update-running' || page === 'update-retry') return 'update'
  // I19 · P1-C：「修不好」那一屏同样是更新页。
  // A6 要点的「把日志交给开发者」按钮就长在这一屏上 —— 它的预览/完成两态
  // 用**另外两个页面名**（`upgrade-upload-*`），不与 I16 那两张 dashboard 上的图冲突。
  if (
    page === 'update-repair-failed' ||
    page === 'upgrade-upload-preview' ||
    page === 'upgrade-upload-done'
  ) {
    return 'update'
  }
  if (page === 'logs-uploaded') return 'logs'
  // 0.1.33：独立模型设置向导。演示页面用 `model-settings` / `model-settings-2` /
  // `model-settings-3` 直接打开它（截图脚本用），真实环境由两个入口按钮打开。
  if (page === 'model-settings' || page?.startsWith('model-settings-')) return 'modelSettings'
  return page === 'settings' || page === 'logs' || page === 'feedback' || page === 'update'
    ? page
    : null
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, send] = useReducer(transition, undefined, initialState)
  // 演示模式固定中文，截图才对得上视觉稿；正常模式按系统语言猜一个初值
  const [locale, setLocale] = useState<Locale>(() => (DEMO ? 'zh-CN' : guessLocale()))
  const [overlay, setOverlay] = useState<Overlay>(initialOverlay)
  // 0.1.33：模型设置向导从哪一页打开 —— 关闭时回那一页，不是一律回运行面板。
  const [modelSettingsFrom, setModelSettingsFrom] = useState<'settings' | 'dashboard' | null>(() =>
    demoPage()?.startsWith('model-settings') ? 'dashboard' : null,
  )
  // 模型保存成功后自增；运行面板据此重新读一次真实状态。
  const [modelRevision, setModelRevision] = useState(0)
  // 「刚才其实已经好了」那句话，跨页带一下（I11 · U1）
  const [notice, setNotice] = useState<string | null>(null)
  // 开机那一次复查的结果（I12 · R1）。「正在检查」页与「检测到上次的数据」页都读它
  const [boot, setBoot] = useState<BootState | null>(null)
  // I21：顶部栏点击「上传日志」触发计数；演示页面 logs-uploaded 初始置 1 以直接展示上传完成状态
  const [logUploadTrigger, setLogUploadTrigger] = useState<number>(() =>
    demoPage() === 'logs-uploaded' ? 1 : 0,
  )

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  /**
   * **打开启动器先查一次现状，查完再决定进哪一页**（I12 · R1）。
   *
   * 0.1.11 及之前这里只看 `install.done`，而且界面在等结果的那一小会儿
   * 已经把欢迎页画出来了 —— 用户 Mac 上 6/6 健康跑着，重开启动器看到的
   * 却是「欢迎使用 Hunter 启动器」。现在改成：
   *
   *   Idle →（BOOT）→ Booting「正在检查 Hunter 状态」→ 按后端给的 route 跳
   *
   * 三条路对应后端 `BootRoute` 的三个值，判据在 Rust 侧（现状优先，见 `boot_state`）。
   *
   * 演示模式**不跳转**（截图脚本要能定到任意一页），但那份判定还是要拿：
   * 运行面板要读它的 `posture` 与 `headline`（R1 那一屏就是这么来的）。
   */
  useEffect(() => {
    let alive = true
    if (DEMO || demoPage()) {
      void ipc.bootState().then((b) => {
        if (alive) setBoot(b)
      })
      return () => {
        alive = false
      }
    }
    void ipc
      .bootState()
      .then((b) => {
        if (!alive) return
        setLocale(b.locale === 'en' ? 'en' : 'zh-CN')
        setBoot(b)
        if (b.route === 'dashboard') {
          // 这一次替用户补写了安装标记 → 面板上要说一句刚才发生了什么
          if (b.adopted) setNotice(b.headline)
          send({ type: 'RESUME_READY' })
        } else if (b.route === 'data-found') {
          send({ type: 'BOOT_DATA_FOUND' })
        } else {
          send({ type: 'BOOT_FRESH' })
        }
      })
      .catch(() => {
        // 查不出来就老老实实走向导 —— 但**不能卡在「正在检查」那一页上**
        if (alive) send({ type: 'BOOT_FRESH' })
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    // 演示数据模式在 <html> 上留一个标记。它有两个用处：
    //   1) 排查时一眼能看出当前是不是演示模式；
    //   2) CI 靠 grep 这个字符串确认「发布产物里没有演示数据」—— 发布构建里 demoSeed 是
    //      编译期常量 null，整个分支连同字符串一起被摇掉，grep 必然搜不到（总控规则红线 1）。
    if (demoSeed) document.documentElement.dataset.hunterDemo = demoSeed.marker
  }, [])

  const value = useMemo<Store>(
    () => ({
      state,
      send,
      locale,
      setLocale,
      t: dictOf(locale),
      overlay,
      setOverlay,
      openModelSettings: (from) => {
        setModelSettingsFrom(from)
        setOverlay('modelSettings')
      },
      closeModelSettings: () => {
        // 回到来源页；来源没记下来时回运行面板（状态机决定的页面）。
        setOverlay(modelSettingsFrom === 'settings' ? 'settings' : null)
        setModelSettingsFrom(null)
      },
      modelSettingsFrom,
      modelRevision,
      markModelChanged: () => setModelRevision((n) => n + 1),
      demo: DEMO,
      notice,
      setNotice,
      boot,
      logUploadTrigger,
      triggerLogUpload: () => {
        setOverlay('logs')
        setLogUploadTrigger((n) => n + 1)
      },
    }),
    [state, locale, overlay, modelSettingsFrom, modelRevision, notice, boot, logUploadTrigger],
  )

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}
