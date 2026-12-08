/** 中文（简体）文案 —— 本项目的文案基准，英文字典按这个结构翻译。 */
const zhCN = {
  app: {
    windowTitle: 'Hunter Launcher',
    versionLabel: (v: string) => `启动器 v${v}`,
    demoBadge: '演示数据',
    demoTip: '当前是演示数据模式（VITE_DEMO=1 的开发构建），界面上的数字都是假的，发布包里不会出现这个角标。',
    brand: 'Hunter 启动器',
    slogan: '自部署 · 一把 key',
    noData: '—',
    noDataReason: '拿不到真实数据',
  },
  common: {
    next: '下一步',
    back: '上一步',
    cancel: '取消',
    retry: '重试',
    recheck: '重新检测',
    close: '关闭',
    minimize: '最小化',
    maximize: '最大化',
    done: '完成',
    open: '打开',
    copy: '复制',
    copied: '已复制',
    // 剪贴板用不了的时候如实这么说，不能照样显示「已复制」（红线 1）
    copyFailed: '复制不了，请手动选中',
    save: '保存',
    saved: '已保存',
    loading: '读取中…',
    settings: '设置',
    logs: '日志',
    feedback: '反馈',
    stop: '停止',
    restart: '重启',
    start: '启动',
    unknown: '未知',
    yes: '开',
    no: '关',
    internal: '内部',
    working: '处理中…',
    refresh: '刷新',
    gotIt: '知道了',
    export: '导出',
    exported: '已导出',
    all: '全部',
    apply: '应用',
    on: '开',
    off: '关',
    reveal: '在文件管理器里打开',
    seconds: (n: number) => `${n} 秒`,
    minuteSecond: (m: number, s: number) => `${m} 分 ${s} 秒`,
    // I12：「这个数字是刚刚真的量出来的」那个角标，和错误页上的 nowBadge 是同一个词
    measured: '实测',
    evidence: '看逐条证据',
  },
  // I12 · R1：打开启动器的第一屏。**不超过 1 秒**，查完就跳
  booting: {
    title: '正在检查 Hunter 状态',
    body: '先看一眼这台电脑上 Hunter 现在到底在不在跑，再决定给你看哪一页。这一步只看不改。',
  },
  // I12 · R5：本项目的容器没了，但上一次的数据卷还在
  dataFound: {
    title: '检测到上次的数据',
    intro:
      '这台电脑上 Hunter 的容器已经不在了，但你上次的数据还留着。继续安装会直接沿用它们 —— 不重建数据库、不重新生成密钥，登录也不会失效。',
    summary: '结论',
    volumes: '留下来的数据',
    continue: '继续安装（沿用这些数据）',
    dig: '看看里面有什么',
    digging: '正在看…（十几秒）',
    noVolumes: '没有找到本项目的数据卷',
    jwt: '登录用的密钥（JWT_SECRET）',
    jwtKept: '还在，重装会原样沿用，你不会掉登录',
    jwtGone: '不在了，重装后需要重新登录',
    secrets: '密钥卷（加密配置靠它解开）',
    secretsGone: '不在了',
    pgVersion: '数据库版本',
    backups: (n: number) => `备份目录里还有 ${n} 份备份`,
    deepLine: (tables: number | null, write: string | null, mig: string | null) =>
      [
        tables === null ? null : `${tables} 张表`,
        write === null ? null : `最近更新于 ${write}`,
        mig === null ? null : `已应用到 ${mig}`,
      ]
        .filter(Boolean)
        .join(' · ') || '这一次没问出更细的内容',
  },
  // I12 · R2：运行面板上半部的三层资源
  monitor: {
    host: '这台电脑',
    hostSource: '系统接口',
    cpu: 'CPU',
    cores: (n: number) => `${n} 核`,
    mem: '内存',
    pressure: '内存压力',
    systemDisk: '系统盘',
    freeOf: (free: string, total: string) => `剩 ${free} / ${total}`,
    runtime: 'Hunter 运行环境',
    runtimeSource: '虚拟机内实测',
    runtimeNa: '这台电脑用的是你自己的 Docker，没有 Hunter 专用的虚拟机这一层。',
    vmSpec: '分配',
    vmSpecValue: (cpus: number, mem: string) => `${cpus} 核 · ${mem}`,
    vmMem: '内存已用',
    vmDisk: '磁盘已用',
    data: '数据',
    dataSource: 'docker 实测',
    db: '数据库',
    volumes: '数据卷合计',
    volumeCount: (n: number) => `（${n} 个）`,
    images: '镜像',
    imagesFound: (n: number) => `（查到 ${n} / 6）`,
    services: '服务',
    restartTip: (n: number, oom: boolean) =>
      oom ? `重启 ${n} 次 · 被系统按内存不足杀掉过` : `重启 ${n} 次`,
  },
  // I12 · R3：停止 / 启动 / 重启
  stackOp: {
    stopTitle: '停止 Hunter',
    stopBody: '六个服务会停下来。容器、数据库、你的全部数据都留着，随时可以再启动。',
    stopAlsoRuntime: (gb: number) => `顺便把 Hunter 的运行环境也停了（释放约 ${gb} GB 内存）`,
    stopAlsoRuntimeHint:
      'Hunter 跑在一台只服务它的虚拟机里。只停服务的话，那台虚拟机还占着内存。数据在虚拟机的磁盘里，停机不会丢。',
    stopConfirm: '停止',
    startTitle: '启动 Hunter',
    startBody: '运行环境没起的话会先把它起起来，再等六个服务变健康。',
    restartOne: '只重启一个服务',
    restartAll: '全部重启',
    pickService: '选一个服务',
    working: '正在处理…',
    steps: '刚才做了这些',
    doneIn: (ms: number) => `用时 ${(ms / 1000).toFixed(1)} 秒`,
  },
  steps: {
    welcome: { title: '欢迎', sub: '语言与协议' },
    key: { title: '能力来源', sub: '官方 key 或自带模型' },
    consent: { title: '一次授权', sub: '让 AI 替你把它装好' },
    model: { title: '选择模型', sub: '预设 / 自带 / 稍后配置' },
    install: { title: '自动安装', sub: 'AI 全程盯着，出问题自己修' },
  },
  consent: {
    title: '让 AI 帮你把 Hunter 装好',
    intro:
      '点下面那个按钮之后，剩下的全交给它：装、查、修，一步都不用你操心。出了问题它自己分析、自己按最好的办法解决，不会停下来问你。整个过程实时显示在屏幕上，做了什么、为什么这么做，一条都不会藏着。',
    willTitle: 'AI 会做的',
    will: [
      '检查你电脑上的 Docker、端口、磁盘、网络是否就绪',
      '为 Hunter 挑空闲端口、切换更快的下载源、重试失败的下载',
      '沿用你自己在系统里设好的网络代理（只读出来用，绝不修改）',
      '启动 Docker（如果它装了但没开）',
      '这台电脑上没有 Docker 的话，替你把一套装上（下面那一项写着装什么）',
      // I7：用户 2026-09-21 19:05 的决定 —— 免费版只允许本机访问
      '把 Hunter 的六个服务端口全部绑在这台电脑上（127.0.0.1），同一网络里的其他设备打不开',
      '只在 Hunter 自己的文件夹 ~/.hunter 里创建和修改文件',
      // I13 · R6：定时任务是启动器装到你账号下的东西，属于「这个程序会做什么」的一部分
      '在你自己的账号下装一个每天自动备份的定时任务（macOS 用 LaunchAgent、Linux 用 systemd --user、Windows 用任务计划），不需要管理员密码，删除应用时会一并移除、重新安装时会自动装回',
      '每天把数据库、密钥卷与配置备份到你指定的文件夹（默认在文稿里，不在 ~/.hunter 内，删除应用不会波及）',
    ],
    neverTitle: 'AI 绝不会做的（写在程序里，AI 想做也做不了）',
    never: [
      '删除你的任何文件（~/.hunter 之外的一概不碰）',
      '删除或停止你电脑上其他的容器、镜像、数据',
      '修改你的网络设置（代理、DNS、hosts、VPN、防火墙）',
      '修改系统安全设置（Gatekeeper、SIP）',
      '执行它自己编写的命令（只能从一张固定清单里挑）',
      '保存你的开机密码（要管理员权限时弹的是系统自带的密码框，密码交给 macOS，启动器看不到）',
    ],
    // I8：原来这里是「遇到这三种情况会先问你」。用户 2026-09-21 22:35 的决定是
    // 一种都不问，全部自己按最佳方案办 —— 所以这一栏改成「它自己会怎么拿主意」
    askTitle: '这几种情况它自己拿主意，不会来问你',
    ask: [
      '要装新软件 —— 先装只写 Hunter 自己文件夹的内置运行时；它没成时，只有你另外授权到三级，才会改用需要系统提权的安装方式',
      '你电脑上已经有另一套 Hunter —— 自动选「两套并存、换一组端口」，你原来那套一点都不动（想改成直接用已有那套，到设置里切换）',
      '这次的额度用完了 —— 不问你，改成只按固定规则继续装；真装不上就自动生成一份脱敏的诊断包',
    ],
    // I7 那一项默认勾选的勾；I8 把它覆盖的范围扩大到整条兜底链
    allowInstallTitle: '如果电脑上没有 Docker，允许启动器替你装一套',
    allowInstallBody:
      '优先装在 Hunter 自己的文件夹 ~/.hunter/runtime 里：只写这个目录、每个文件按清单里的 sha256/sha512 校验、不需要管理员密码，设置页里点一下就能卸干净。这条路没成时，需要系统提权的安装方式（OrbStack 官方安装包 / Homebrew）只有在你另外授权到三级、并且复核通过之后才会执行 —— 那一步会往系统目录里写文件，macOS 会弹出它自己的密码框，密码交给系统，启动器看不到也不会保存。',
    allowInstallOff: '不勾的话启动器不会装任何软件；这台电脑上没有 Docker 就装不了，它会如实告诉你卡在哪。',
    // I8：一次授权页上只剩这一个按钮。档位选择挪到了设置页
    startBtn: '开始安装',
    off: '不用 AI，只按固定规则装',
    ownModel: '我要用自己的模型 key',
    footnote:
      '点「开始安装」就是你的授权，它只对本次安装与之后的自动修复有效，随时可以在「设置 → AI 助手」里改（那里还有一档「每一步都问我」，给想自己盯着的人）。AI 每做一件事都会写进 ~/.hunter/logs/assist-audit.log，你可以自己查。',
  },
  // I7 · 接管态运行面板
  takeover: {
    title: '正在管理你原有的 Hunter',
    subline: (project: string, up: number, total: number) =>
      `${project} · ${up} / ${total} 个容器在运行`,
    banner:
      '这一套是你自己装的，不是启动器装的。启动器只负责帮你看状态、看日志、打开网页；停止 / 启动 / 重启每一次都会再问你一遍，任何情况下都不会删它的数据卷，也不会改它的配置。',
    open: '打开 Hunter',
    containers: '容器',
    noContainers: 'docker 里找不到属于它的容器。',
    project: 'compose 项目',
    workDir: '工作目录',
    noWorkDir: '读不到（所以停止 / 重启做不了，只能看）',
    since: '接管时间',
    actions: '能做的事',
    actionsHint: '下面三个都是改动类操作，点了之后还会再问你一次。',
    readOnlyHint:
      '读不到它的 compose 文件在哪（容器上没有 working_dir 标签），所以只能看状态与日志。要停 / 重启它，请回到你当初起它的那个目录去做。',
    viewLogs: '看日志',
    logsTitle: '它的日志（最近 200 行，已脱敏）',
    stop: '停止',
    start: '启动',
    restart: '重启',
    release: '不再管理它',
    confirmYes: '确定，就这么做',
  },
  auto: {
    // I11 · U2：点「重试」之后复查发现本来就在跑，这一次一个安装动作都没做
    reused:
      'Hunter 没有被重新安装：这一次没有重新下载任何镜像，健康的容器也一个都没被重建。',
    title: 'AI 正在帮你安装',
    intro: '下面每一行都是真的在发生的事。从现在到装好，你一次都不用点 —— 出了问题它自己分析、自己按最好的办法解决，并把「做了什么决定、为什么」写在下面。',
    reviewBadge: '复核',
    reviewNote: '第二个模型独立看了一遍这个计划，只判「会不会伤到你已有的东西」「说的话对不对得上证据」。它放行也不代表就能执行 —— 守卫那一道照样要过；它否决的话，方案会退回去重想一个。',
    starting: '正在启动安装流程…',
    workingPlain: 'AI 正在帮你安装',
    working: (phase: string) => `AI 正在帮你安装 · ${phase}`,
    solved: (n: number) => `已自动解决 ${n} 个问题`,
    tokens: (n: number) => `${n.toLocaleString('zh-CN')} token`,
    rounds: (n: number, max: number) => `修复回合 ${n}/${max}`,
    elapsed: (s: number) => `用时 ${s} 秒`,
    showTech: '详情',
    hideTech: '收起详情',
    // I8：全自动档下不会出现它。「每一步都问我」那一档还在用（设置页里可以切）
    needUser: '这一步等你点一下（你在设置里选的是「每一步都问我」）',
    // macOS 要管理员权限时弹的是系统自带的密码框 —— 这是整个过程里
    // 唯一可能出现的交互，而且不是启动器画的
    passwordPrompt: '接下来这一步要往系统目录里写文件，macOS 会弹出它自己的密码框',
    passwordHint: '输一次开机密码就行。密码交给 macOS，启动器看不到、不会保存、也不会写进日志。',
    stop: '停止安装',
    stopHint: '停下来之后已经下载的镜像会保留，下次接着装。',
  },
  welcome: {
    title: '欢迎使用 Hunter 启动器',
    intro:
      '这个程序替你完成 HunterCode 开源版的全部部署动作：检测 Docker、校验 key、拉镜像、写配置、起容器、开浏览器。它调的就是你手工部署会敲的那几条 docker compose 命令，出了问题可以照着日志自己复现。',
    languageLabel: '界面语言',
    languageZh: '简体中文',
    languageEn: 'English',
    termsLabel: '协议',
    termsText: '我已阅读并同意',
    termsLink: 'Apache-2.0 许可证与隐私说明',
    privacyTitle: '这个程序会做什么、不会做什么',
    privacyDo: [
      '把你的 hunter key 写进本机 ~/.hunter/app/.env（权限 600），只有 Docker 容器读得到',
      '访问 hunter.agentpit.io（网关）、镜像源（ghcr.io 与国内云服务，装的时候自动挑快的那个）',
      '访问下载与更新用的站：国内云服务与 www.agentpit.io',
      '只有在上面这些都不通时，才会去问 GitHub（api.github.com / raw.githubusercontent.com）',
      '在 ~/.hunter/logs/ 下写本地日志',
    ],
    privacyDont: [
      '不把 key 写进日志、诊断包或任何上报',
      '不收集对话内容、股票代码、模型输出',
      '匿名遥测默认关闭，且当前没有上报服务端',
    ],
    hwTitle: '这台电脑的配置检查',
    hwChecking: '正在检测电脑硬件配置…',
    hwGoodLine: (cores: string, totalMem: string, availMem: string, disk: string) =>
      `这台电脑配置充裕，可以流畅运行 Hunter（${cores} · 总内存 ${totalMem} · 空闲 ${availMem} · 磁盘 ${disk}）`,
    hwTightBadge: '配置偏紧 · 已开启小内存减负',
    hwInsufficientBadge: '资源不足 · 建议先释放内存或换台式机',
    start: '开始',
  },
  /** AI 诊断助手（I4 §三）。两层：确定性规则在前，AI 兜底在后。 */
  assist: {
    collecting: '正在收集现场信息…',
    collectFailed: (e: string) => `收集现场信息时出错了：${e}`,
    ruleBadge: '规则',
    autoRanTitle: '启动器已经替你做了这几步',
    aiBadge: 'AI 建议',
    roundLabel: (n: number, max: number) => `第 ${n} / ${max} 轮`,
    tokensThisRound: (n: number) => `本轮约 ${n} tokens`,
    tokensTotal: (n: number, rounds: number, max: number) => `这次诊断约 ${n} tokens · 已问 ${rounds}/${max} 轮`,
    autoRan: '下面这些是只读动作，启动器已经自动跑过了：',
    rejected: (name: string, reason: string) => `模型要调用「${name}」，被拒绝了：${reason}`,
    ask: '让 AI 帮我看看',
    askAgain: '带着新结果再问一轮',
    stillBroken: '按上面做了还是不行',
    run: '执行',
    confirmRun: '确认执行',
    copyReport: '复制诊断信息',
    showReport: '展开完整诊断',
    hideReport: '收起完整诊断',
    offHint: 'AI 诊断助手在设置里关着',
    noKeyHint: '还没填 key，AI 这一层用不了',
  },
  docker: {
    dockerPath: '实际用的 docker',
    dockerPathNone: (n: number) => `探了 ${n} 个位置都没找到`,
    title: '检测 Docker',
    intro: '启动器用 docker 与 docker compose 两条命令部署 Hunter。下面是本机的检测结果。',
    detecting: '正在检测…',
    runtime: '容器运行时',
    clientVersion: 'Docker 客户端',
    serverVersion: 'Docker 守护进程',
    composeVersion: 'Compose 插件',
    minVersion: '最低要求',
    minVersionValue: 'Docker Engine 24 · Compose v2.20',
    okTitle: 'Docker 就绪',
    okHint: '版本满足要求，可以继续。',
    missingTitle: '没有找到 Docker',
    // R5 · U-04：原来写的是「需要你先装好它……装完点『重新检测』」——
    // 与这一轮「不用你动手」的定位正面冲突，而且「需要你先…装」正是
    // check-wording 第 4 条要拦的句式。现在主按钮在上、手动步骤在下。
    missingHint: '这台电脑上没有装 Docker，而 Hunter 要靠它跑起来。下面的主按钮会让启动器自己装一套，不用你动手；想自己装的人，再往下的步骤也留着。',
    daemonDownTitle: 'Docker 已安装，但守护进程没在跑',
    // I18 · P0-1 / P0-2：这句原来把活儿推回给用户（「请启动 Docker Desktop / OrbStack」），
    // 还带着一条终端命令。现在**启动器自己拉**：Windows 上启动 Docker Desktop 的程序，
    // mac 上 open -a，Linux 走 systemctl —— 拉起来之后还会等它就绪（最长一分钟），
    // 等不到就如实说超时，不写成「已经好了」。
    daemonDownHint: '这台电脑上的 Docker 装着，只是引擎没在跑。点下面的「尝试启动 Docker」，启动器会替你把它拉起来（冷启动通常要半分钟到一分钟）。',
    daemonStarting: '正在替你把它拉起来，冷启动通常要半分钟到一分钟，请稍等…',
    installLinux: 'Linux：curl -fsSL https://get.docker.com | sh，装完把自己加进 docker 组并重新登录',
    installMac: 'macOS：推荐 OrbStack（更轻、对 Apple Silicon 友好），其次 Docker Desktop',
    // R5 · U-04：原来这条里带着 `wsl --install` 这条命令 —— **命令不该出现在界面文案里**
    // （红线：用户可见文案里不许出现终端命令）。现在说的是「会发生什么」，不是「你敲什么」
    installWindows: 'Windows：需要 WSL2。主按钮那条路会替你把它装好，中途会弹一次系统授权框，装完重启一次电脑接着往下走',
    licenseNote:
      'Docker Desktop 对 250 人以上或年收入超过 1000 万美元的企业是收费的。替代品：OrbStack（mac）、Docker Engine（Linux）、Podman（实验支持）。',
    openDownload: '打开下载页',
    openLink: '打开',
    tryStart: '尝试启动 Docker',
    // R5 · U-02：主按钮。**文案是结论不是问句** —— 不许写成「要不要我帮你装 Docker？」
    installBtn: '帮我装好 Docker（不用你动手）',
    installNote: '启动器会自动下载运行环境、自动配置内存上限并默认安装到空间充裕的非系统盘，需要系统权限时弹出一次系统自带的授权框，全程无需手动操作。',
  },
  // ── R5 · 装到哪块盘（U-03）─────────────────────────────────────────────
  //
  // 数字**一个都不在这里**：容量、剩余、要占多少、上限、实占全部来自
  // Rust 的 `runtime::disk::plan()`（真实探测或代码常量）。这一节只有句子。
  disk: {
    title: '装到哪块盘',
    intro: 'Hunter 的运行时会在盘上占十几 GB，所以先定下来装哪儿。启动器已经替你挑好一块，也可以换。',
    whereLabel: '默认位置',
    whyLabel: '为什么是它',
    sizeLabel: '会占多少',
    freeLabel: '现在还剩多少',
    freeValue: (gb: number) => `还剩 ${gb} GB`,
    freeUnknown: '量不到',
    firstInstall: (gb: number) => `第一次装大约 ${gb} GB`,
    partsNote: '（',
    partsJoin: ' + ',
    partsEnd: '）',
    part: {
      download: '下载运行时组件',
      images: '六个服务的镜像',
      vmBase: '运行时磁盘底',
    },
    partLine: (name: string, gb: string) => `${name} ${gb} GB`,
    // **上限与实占必须是两行**：I14·F2 曾把稀疏文件报成「86.1 GB」而实际 5.8 GB（15 倍）
    capTitle: '运行时磁盘上限',
    capValue: (gb: number) => `设成 ${gb} GB`,
    capUnknown: '量不到（运行时还没装起来）',
    usedTitle: '实际已占',
    usedValue: (gb: number) => `${gb} GB`,
    usedNone: '还没有装，所以是 0',
    usedUnknown: '量不到（要等运行时起来才能问它）',
    capVsUsed: '上限是「按需增长」的天花板，不是一上来就占满 —— 实际占多少，看「实际已占」那一行。',
    why: {
      system: (mount: string, gb: number) => `${mount} 是系统盘（还剩 ${gb} GB），不往它上面装；`,
      largest: (mount: string, gb: number) => `${mount} 是剩下几块里空间最多的，还剩 ${gb} GB。`,
      keeps: (mount: string) => `${mount} 上已经有 Hunter 的数据，沿用它省一次搬家。`,
    },
    noneTitle: '现在没有合适的盘',
    noneNoDisk: (minGb: number) =>
      `这台电脑上没有第二块能用的盘 —— 别的盘要么太小（不到 ${minGb} GB）、要么不可写。系统盘不放这些数据，所以需要一块够大的空盘。`,
    noneShort: (mount: string, freeGb: number, shortGb: number) =>
      `${mount} 只剩 ${freeGb} GB，离装得下还差 ${shortGb} GB。腾出这些空间，或者接一块空盘。`,
    change: '换一块盘',
    changeHint: '选中的盘会真的被用来放 Hunter 的运行时数据，写在配置文件的 [runtime] data_dir 里，改完立刻生效。',
    currentLabel: '现在装在这',
    useThis: '就装这块盘',
    useDefault: '改回默认位置',
    chosenTag: '已选',
    systemTag: '系统盘',
    hunterTag: '已有 Hunter',
    sizeOf: (mount: string, freeGb: number, totalGb: number) =>
      `${mount}：共 ${totalGb} GB，还剩 ${freeGb} GB`,
    // L2 / L3 动作在执行前的「说人话」。要求是实时说清楚会发生什么，
    // 而不是只留一行英文日志
    nextTitle: '接下来启动器会做的事',
    nextL2: '替你装运行时（二级授权）：只往 Hunter 自己的目录里写，不改系统、不要密码',
    nextL3: '如果必须往系统目录里写（三级授权），会弹系统自带的授权框 —— 密码交给系统，启动器看不到',
  },

  // ── R5 · 三级授权（F-02 的界面那一半）──────────────────────────────────
  //
  // 默认值不在这里：出厂档位由 Rust 的 `default_grants` 决定（一级 + 二级），
  // 界面照读 `settings.assistGrants`。两处默认值迟早会分家
  grants: {
    title: '授权到哪一档',
    hint: '默认给到二级。三级要你自己勾 —— 勾了三级，一二三级自然都在内。改完立刻生效。',
    l1: {
      short: '一级 · 只看不动',
      title: '一级：只看不动',
      body: '只读这台电脑上的信息 —— Docker 装没装、端口占没占、磁盘剩多少、网络通不通。一个字节都不写。',
    },
    l2: {
      short: '二级 · 本机安全操作',
      title: '二级：本机安全操作',
      body: '可以在 Hunter 自己的目录里动手，也能启动已经装好的 Docker、换更快的下载源、重试失败的下载。不碰系统目录，不要密码。',
    },
    l3: {
      short: '三级 · 系统级操作',
      title: '三级：系统级操作',
      body: '可以往系统目录里写文件、装系统级组件（比如 Windows 上的 WSL2）。每一步都会弹系统自带的授权框，密码交给系统，启动器看不到也不会保存。',
    },
    offNote: '一档都不勾：启动器只会看、不会动手，装不了的时候它会如实说卡在哪。',
    auditTitle: '授权变更记录',
    auditHint: '什么时候把授权改成过什么，都记在这里，改不了也删不掉。',
    auditEmpty: '还没有改过授权 —— 现在这一份就是第一次授权时定下的。',
    decidedAt: (at: string) => `当前授权是 ${at} 改的。`,
    decidedFresh: '当前授权是第一次授权时定下的。',
    by: { user: '你', rule: '固定规则', model: 'AI', orchestrator: '总指挥' },
    resultEmpty: '（这一条没有留下说明）',
    rawTitle: '认不出来的记录（原样显示）',
  },

  key: {
    title: '选择能力来源',
    intro:
      '官方 key 解锁行情数据与工具，模型可以用你自己的，也可以先跳过、装完在网页里配。凭证只保存在这台电脑上，不会上传。',
    officialTitle: '用官方 key',
    officialBadge: '推荐',
    officialDesc: '这把 key 同时管行情数据、工具调用、SKILL 市场、Kronos 走势预测与内置模型额度。',
    ownTitle: '用我自己的大模型',
    ownDesc: '接任意 OpenAI 兼容服务商，不需要官方 key；官方数据与工具可以以后再补。',
    ownDetail: '下一步选服务商、填模型 key，并当场检测连通、对话与工具调用。',
    ownCannot: [
      '官方行情数据、工具调用、SKILL 市场、Kronos 走势预测不会启用',
      '需要时随时可以在设置里补一把官方 key',
    ],
    keptOwnHint: (addr: string) => `上次用的是你自己的模型（${addr}）。`,
    keptOwnReuse: (addr: string, model: string) =>
      `可以直接沿用上次的地址与模型：${addr} · ${model || '—'}（key 留在 .env 里，不必重填）。`,
    laterTitle: '先跳过',
    laterDesc: '只把服务装起来，模型留到网页首启向导里配。',
    laterDetail: '六个服务会正常启动；在网页里完成模型配置之前不能对话。',
    laterCannot: ['完成网页首启配置前不能对话', '官方数据与工具需要另一把官方 key'],
    ownConfirmTitle: '确认用自己的模型',
    ownConfirmBody: '接下来进入模型选择页；没有官方 key 时，下面这些功能不会启用。',
    laterConfirmTitle: '确认先跳过模型配置',
    laterConfirmBody: '服务会照常装好，但要打开网页完成首启向导之后才能对话。',
    confirmContinue: '继续',
    label: 'hunter key',
    placeholder: 'hunt_tools_ 开头的 43 位字符串',
    validate: '校验',
    validating: '校验中…',
    validated: '已验证',
    invalid: '无效',
    formatError: 'key 格式不对，应该是 hunt_tools_ 开头的 43 位字符串',
    rejected: '这把 key 网关不认（可能填错了，或者已被吊销）',
    cardRemaining: '今日剩余',
    cardRemainingUnit: 'tokens',
    cardRemainingSub: (rpm: number, cc: number) => `每分钟 ${rpm} 次 · 并发 ${cc}`,
    cardQuota: '今日模型额度',
    cardQuotaUnit: 'tokens',
    cardQuotaSub: '每日 00:00（上海）重置',
    cardModels: '可用模型',
    cardModelsUnit: '个',
    advancedHint: '官方 key 负责数据与工具；模型可以用你自己的，装完也能在网页里改。',
    applyLink: '还没有 key？免费申请',
    // I14 · F3：「只删应用」那一档保留了 .env，这里就该直接沿用它
    keptChecking: '正在看上次保留的 key 还能不能用…',
    keptTitle: (masked: string) => `沿用上次保留的 key（${masked}）`,
    keptSub: (path: string) => `它一直留在 ${path} 里 —— 上次「只删除应用，保留数据」没有动它，刚才已经验过，可以直接用。`,
    keptChange: '换一把别的 key',
    keptBad: (why: string) => `上次保留的 key 现在用不了：${why}`,
    keptShape: (masked: string) => `${masked} 这一项留在配置里，但它不是一把 hunter key 的样子（应当是 hunt_tools_ 开头的 43 位），沿用不了。请在下面填一把。`,
  },
  model: {
    title: '选择模型来源',
    intro:
      '服务商地址来自启动器资源文件，模型名可以现场读取，也可以手填。检测会真发请求，不做假勾。',
    builtinGroup: '官方内置额度',
    builtinNeedsKey: '需要一把官方 key；也可以选下面的自带模型。',
    providerGroup: '常见服务商',
    cnGroup: '国内服务商',
    globalGroup: '海外服务商',
    localGroup: '本机模型（Ollama / vLLM）',
    aggregateGroup: '聚合网关 / 自定义 / 稍后配置',
    laterTitle: '稍后配置',
    laterDesc: '先把服务装好，装完打开网页首启向导时再选模型。',
    applyKey: '申请 key',
    pickFromList: '从「读取模型列表」的结果里选',
    pickPlaceholder: '选择模型',
    modelPlaceholder: '模型名，例如 deepseek-chat',
    localNoKey: '本机模型不需要 key。',
    localKeyPlaceholder: '本机模型可以留空',
    readList: '读取模型列表',
    reading: '读取中…',
    test: '检测三项',
    testing: '检测中…',
    ownSanitize: '这家服务的 JSON Schema 支持不完整，需要清洗工具参数',
    sanitizeSuggested: '按预设建议已打开（可改）',
    sanitizeOff: '预设建议关闭（可改）',
    sanitizeManual: '已按你的选择',
    webManage: '装完后允许在网页里更换模型',
    webManageOn: '不把模型写进 .env，装完打开网页首启向导配置；之后在网页里随时能改（推荐）。',
    webManageOff: '模型会写进 .env，网页里会被锁定；之后只能在启动器设置里改。',
    advancedTitle: '高级：按用途指定模型',
    advancedOpen: '展开',
    advancedHint:
      '全部留空 = 跟随主模型。只有同一个上游下的不同模型可以这样分工；想跨厂商请用「聚合网关」。',
    advancedDetectNote: '只对主模型做完整三项检测；其余模型未单独检测。',
    followMain: '跟随主模型',
    checkConnectivity: '连通',
    checkChat: '对话',
    checkTools: '工具调用',
    checkSkipped: '未检测',
    detectOk: '三项检测通过',
    detectFail: '检测没有全部通过',
    localDetectNote: '本机模型只检测连通与对话，不强制工具调用。',
    roles: {
      chat: '日常对话',
      route: '对话路由',
      compress: '压缩 / 摘要',
      router: '意图路由',
      routeLite: '轻量路由',
      subWl: '深度分析 · 世界观',
      subPort: '深度分析 · 组合',
      subEvent: '深度分析 · 事件',
      subResearch: '深度分析 · 研究',
      signal: '信号分析',
    },
    gatewayTitle: 'Hunter 网关',
    gatewayBadge: '推荐',
    gatewayDesc: '用上一步那把 key，每天有免费额度，开箱即用。',
    gatewayPoints: ['对话模型 hunter-chat', '深度分析 hunter-deep', '额度用尽会明确提示，不会静默降级'],
    ownTitle: '自带模型 key',
    ownDesc: '任何 OpenAI 兼容服务都行。key 只写进本机 .env，启动器不会上传。',
    ownBase: 'BASE_URL',
    ownModel: 'MODEL',
    ownKey: 'API_KEY',
    ownSanitizeHint: '按 BASE_URL 自动判断，不用手动勾',
    ownSanitizeAuto: '已自动开启 LLM_SCHEMA_SANITIZE=1（识别到 DeepSeek）',
    checking: '正在连…',
  },
  modelSettings: {
    title: '模型设置',
    intro: '三步换一个模型：选服务商、填地址与 key、做一次真实检测。检测通过才会写入配置并重建服务。',
    current: (mode: string, model: string) => `当前模型：${mode} · ${model}`,
    currentUnset: '当前模型：还没有配置。选好服务商后保存就会生效。',
    modeGateway: '官方内置额度',
    modeOwn: '自带 key',
    loadFailed: (reason: string) => `读不到当前模型设置：${reason}`,
    step1: '选择服务商',
    step1Sub: '国内 / 海外 / 本机 / 自定义',
    step2: '配置与检测',
    step2Sub: '地址、模型、key 与三项检测',
    step3: '保存并应用',
    step3Sub: '写入配置并重建服务',
    otherGroup: '第三方平台与自定义',
    changeProvider: '换一个',
    builtinNote: (base: string, model: string) =>
      `官方内置额度使用网关固定地址 ${base} 与模型 ${model}，不需要填写 key。`,
    keyReuseHint: '这个地址在 .env 里留着一把已保存的 key，不重填也可以直接检测与保存。',
    detectNeeded: '先做一次检测：三项通过后才能进入下一步。',
    // 0.1.34：第 2 步改成底部顺序下一步，页面里不再并排放两个按钮。
    step2Progress: { read: '① 读取列表', detect: '② 检测三项', confirm: '③ 确认保存' },
    step2Rule:
      '先读取模型列表，再检测三项；三项通过后才能保存。网络波动会自动重试，不用你反复点。',
    step2Actions: {
      read: '下一步：读取模型列表',
      detect: '下一步：检测三项',
      detecting: '正在检测三项…',
      retest: '重新检测三项',
      confirm: '下一步：确认并保存',
    },
    step2Manual: '没有模型列表？手动填写模型名',
    step2Reread: '重新读取模型列表',
    detectingHint: '网络波动会自动重试，这一步不用你操作。',
    manualModelHint: '可以直接输入模型名，也可以读取列表后从里面选。',
    finalFailure: '三次自动重试都没有通过，下面是最后一次的真实原因。',
    summaryTitle: '将要保存的内容',
    summaryProvider: '服务商',
    summaryBase: '地址',
    summaryModel: '模型',
    summaryKey: 'key',
    summarySchema: 'schema 清洗',
    summaryWeb: '网页里可更换',
    summaryAgents: '按用途模型',
    agentsNone: '跟随网关',
    agentsCount: (n: number) => (n > 0 ? `已指定 ${n} 项` : '全部跟随主模型'),
    keyStates: {
      filled: '本次已填',
      reused: '沿用已保存的 key',
      local: '本机模型，无需 key',
      missing: '未填写',
    },
    save: '保存并应用',
    saving: '正在保存…',
    progress: '正在写入配置并重建 api / opencode / llm-shim，约几十秒…',
    saveHint:
      '保存时会先真发请求检测；通过后写入 launcher.toml 与 .env，并重建 api / opencode / llm-shim 三个服务。',
    successTitle: '模型已经切换',
    failureTitle: '这次没有保存成功',
    editAgain: '返回修改',
  },
  pull: {
    title: '正在拉取镜像',
    intro: (registry: string) =>
      `镜像源：${registry}。这一步只在首次安装时需要，之后升级只拉变化的层。`,
    percentUnit: '%',
    sizeLine: (done: string, total: string) => `${done} / ${total}`,
    // I18 · U5：**总量还没算出来的时候不许写 0%**，就写这一句。
    // `totalBytes` 要等 manifest 读完才有，那之前任何百分比都是编的。
    sizeComputing: '正在算…',
    // I18 · U5：**「这次下载了多少」用的是 `netBytes`，不是 `downloadedBytes`。**
    // 后者把「本机已有的层」也算进去了（它是进度条的分子），拿它报数就是在骗人。
    downloaded: (v: string) => `本次已下载 ${v}`,
    // 本机全都有的时候：说清「没有下载」，不写「已下载 0 B」那种看着像失败的句子
    noDownload: '这些镜像本机都已有，没有下载',
    speedLine: (v: string) => `当前速度 ${v}/秒`,
    eta: (t: string) => `预计还需 ${t}`,
    etaUnknown: '剩余时间未知',
    stateDone: '完成',
    stateExtracting: '解压中',
    stateFailed: '失败',
    statePending: '等待',
    failHint: '拉取失败会自动重试 3 次并自动换源；仍然失败会停下来告诉你原因。',
    preparingIntro: '正在测速镜像源、取 compose 文件、写配置。这一步只在首次安装时需要。',
    preparing: '准备中…',
    stateDownloading: '下载中',
    detailsToggle: '按镜像看明细',
    retrying: (n: number) => `第 ${n} 次尝试（上一次失败后已自动换源）`,
    roles: {
      web: '界面',
      api: '数据与分析服务',
      atomcode: '对话引擎',
      daemon: '对话引擎',
      opencode: '对话引擎',
      'llm-shim': '模型代理',
      postgres: '数据库',
      redis: '缓存',
    },
  },
  start: {
    title: '正在启动 Hunter',
    intro: '已执行 docker compose up -d，现在轮询 6 个服务的健康状态，最长等 180 秒。',
    healthy: (ok: number, total: number) => `${ok} / ${total} 健康`,
    timeoutHint: '超过 180 秒仍有服务没就绪时会停下来，并指出是哪一个。',
    waiting: '等待容器出现…',
    elapsed: (n: number) => `已等 ${n} 秒`,
    stuck: (names: string) => `这些服务在 180 秒内没有就绪：${names}`,
    states: { healthy: '健康', starting: '启动中', unhealthy: '不健康', none: '无健康检查', pending: '未启动' },
  },
  done: {
    title: 'Hunter 已经跑起来了',
    intro: '浏览器会自动打开下面这个地址。以后从托盘或这个启动器都能再打开它。',
    openBrowser: '打开 Hunter',
    openSetup: '打开网页完成模型配置',
    setupPending: '模型还没有配置：打开的是网页首启向导，选完模型就能对话。',
    toPanel: '进入运行面板',
    tips: [
      '容器在后台跑，关掉启动器不会停掉它们',
      '升级、停止、看日志都在运行面板里',
      '配置在 ~/.hunter/，可以手改',
      // I7：六个服务的端口全部只绑本机（用户 2026-09-21 19:05 的决定）。
      // I1 实测过对外的后果 —— 同一网络里的人不需要任何凭证就能进来烧额度，
      // 现在这条路从覆盖文件那一层就堵掉了。
      '这个地址只绑在这台电脑上：同一网络里的其他设备打不开它',
    ],
    // 升级上来的老机器（升级前就对局域网开放，本轮有意没动）显示这一句 ——
    // 照着上面那条原样显示就成了假话（红线 1）
    tipLanExposed:
      '这台机器的网页端口在升级前就对局域网开放：同一网络里的人打开它就能直接用，用的是你的额度。运行面板上点「只允许本机访问」就能收紧（收紧后不能再放开）',
  },
  dashboard: {
    running: 'Hunter 运行中',
    // I17 · P0-1：网页打得开、但有的服务不正常（这一档以前被混进「运行中」里了）
    runningPartial: 'Hunter 运行中 · 有服务不正常',
    stopped: 'Hunter 已停止',
    // I17 · P0-1：`absent` / `incomplete` —— 这台机器上还没装好，说「已停止」不准确
    notInstalled: '还没有装好',
    starting: 'Hunter 启动中',
    // I16 · P0-4：还没拿到 docker ps 的结果之前，不许说「运行中」也不许说「已停止」
    checking: '正在检查 Hunter 状态…',
    /**
     * 副行（I17 · P0-1）。
     *
     * `uptime` 为 `null` 时**不显示时长那一截** —— 后端只在 web 探得通时才给时长，
     * 读不到就不说。写 `?? 0` 会显示成「已运行 0 秒」，那是编的（红线 1），
     * 0.1.17 那个假时长「已运行 1 小时 3 分」就是同一类问题的另一头。
     */
    subline: (tag: string, uptime: string | null, url: string) =>
      uptime === null ? `${tag} · ${url}` : `${tag} · 已运行 ${uptime} · ${url}`,
    sublineStopped: (tag: string) => `${tag} · 容器已停止`,
    openHunter: '打开 Hunter',
    // ── I17 · U1：起停服务是首页的一级大按钮 ────────────────────────────
    //
    // 用户 2026-09-29 的原话是「启动和关闭服务在首页有明显大按钮」——
    // 原来它们是卡片底部一排 `size="sm"` 小按钮里的两个，和日志/更新/备份/反馈
    // 挤在一起，要滚动才看得见。现在放在头部标题区，与「打开 Hunter」同一层高。
    //
    // **文案必须把两件事分开**（U2 的第 6 条）：
    //   「停止服务」= 把容器停下（Hunter 不再占内存，要用得重新启动）
    //   「退出启动器」= 只关这个窗口（Hunter 继续在后台跑）
    startService: '启动服务',
    stopService: '停止服务',
    // ── I17 · U2：退出启动器 ───────────────────────────────────────────
    quitLauncher: '退出启动器',
    // 按钮旁边那两行小字在 `t.quit` 里（它是 U2 那一节自己的命名空间）
    // ── I17 · U3：检查更新提到一级按钮 ─────────────────────────────────
    checkUpdate: '检查更新',
    /** 查到 Hunter 有新版本时按钮本身变强调态并带上版本号（U3） */
    checkUpdateNew: (tag: string) => `检查更新 · ${tag}`,
    cardQuota: '今日模型额度',
    // 额度用尽：运行面板上必须说出来。I3 回归实测撞到过一次 ——
    // 网关侧 remaining 已经是 0、Hunter 里的对话被挡住了，而面板上只摆着两个数字
    // （304,144 / 300,000），一个字都没提。这和输入 key 那一页写的
    // 「额度用尽会明确提示，不会静默降级」自相矛盾。
    // 卡片只有面板四分之一宽，副行写长了会被 truncate 截掉半句话；
    // 完整的一句（含重置时间）由上面那条横幅负责说（I3 回归截图上看出来的）
    quotaExhaustedCard: '已用完',
    quotaExhaustedTitle: '今日模型额度已经用完了',
    quotaExhaustedBody: (used: string, limit: string, reset: string | null) =>
      `已用 ${used} / ${limit}。Hunter 里的对话会被网关挡住${reset ? `，直到 ${reset}重置` : ''}。` +
      `想现在就继续用，可以在设置里把模型换成你自己的 key。`,
    cardConversations: '今日对话',
    cardConversationsSub: '深度分析',
    cardBrief: '晨报',
    cardSource: '数据源',
    cardSourceSub: (n: number) => `自有数据源 ${n} 个 · 可接入`,
    missingTitle: '这几个数字要上游 api 先加接口',
    missingHint: '运行面板上显示「—」的卡片，都是因为下面这几条接口在 hunter-community 1.2.0 里不存在（M3 逐条实测过，401 的那些要登录用户的 JWT，启动器没有也不该替用户造一个）。',
    trayNote: (m: string) => `托盘：${m}`,
    noSource: '上游暂无此接口',
    noSourceTip:
      'M0 实测：hunter-community 的 api 里没有 /api/system/metrics/daily 这类接口，启动器拿不到这两个数字。按红线 1 不编造，显示「—」。',
    services: '服务',
    env: '环境',
    envModel: '模型',
    envDocker: 'Docker',
    envRegistry: '镜像源',
    envAutostart: '自动启动',
    envInstalledAt: '安装于',
    envInstalledAtNone: '启动器里还没有安装记录',
    envLastHealthy: '上次正常运行',
    envLastHealthyNone: '还没有见过这一套 6/6 健康',
    envTelemetry: '匿名遥测',
    updateBadge: (tag: string) => `有新版本 ${tag}`,
    times: '次',
    ownModel: '自带模型',
    // v0.1.30：运行面板只留一张中性的「当前模型」卡片，不推销官方 key。
    currentModel: '当前模型',
    currentModelHint: '模型可以随时更换，点右侧按钮进入模型设置。',
    currentModelPending: '这个模型还没写进网页，点右侧按钮完成一次同步；也可以直接换一个。',
    changeModel: '修改模型设置',
    quotaNoOfficial: '官方额度未启用（当前使用你自己的模型）',
    // I7：升级上来的老机器才会看到这一条（新装的一律只绑本机，见 done.tips）
    lanTitle: '当前网页对局域网开放',
    lanBody:
      '同一网络里的其他设备打开这个地址就能直接用，不需要任何口令，用的是你的额度。新版本默认只允许本机访问 —— 升级时没有动你的配置，可以在这里收紧。',
    lanTighten: '只允许本机访问',
    lanTighteningNote: '正在重建 web 容器…',
    lanOneWay: '收紧之后不能再放开（局域网访问是付费版功能）。',
    // I11 · U1：错误页复查发现其实已经好了，自己切回了这一页
    recoveredTitle: 'Hunter 已经在正常运行',
    // R1：磁盘上装过、但运行时问不出来（内置虚拟机 / Docker 没在跑，
    // 或者另一处的 Hunter 正占着同一个项目名）。这一档**不是**「没装过」，
    // 所以它进的是运行面板，顶上这块说清「装过、不用重装」，
    // 主按钮是「启动运行时」——**不是**「重新安装」。
    blockedTitle: 'Hunter 装过，但启动器现在管不了它',
    runtimeDownStart: '启动运行时',
    recoveredBody:
      '刚才那个错误已经不成立了 —— 服务是在外部被修好的，也可能是启动器自己修好的。没有重新安装，也没有重复下载。',
    // I13 · R6 / R7
    envLastBackup: '最近备份',
    envLastBackupNone: '还没有做过备份',
    backupNever: '从来没有备份过',
    backupFailed: (why: string) => `上一次备份失败了：${why}`,
    openBackup: '备份与恢复',
    more: '更多',
    uninstall: '删除应用',
    alertsMore: (n: number) => `还有 ${n} 条`,
    alertDetails: '详情',
    alertFix: '一键处理',
    alertAsk: '让 AI 帮我看看',
    alertAsking: '正在问…',
    alertDismiss: '知道了',
    alertAdvice: '建议',
    alertCleanupDone: (s: string) => `清理完成：${s}`,
    missedBackup: '自动备份好像错过了一次',
    backupNow: '立即备份一次',
    backingUp: '正在备份…',
    // I16 · P0-3：定时任务没挂上。**比「某一次备份失败」还严重** ——
    // 那是「一次都不会跑」，而用户以为自己有每日备份。
    // 客户那台 Windows 上这件事从装机第一天起就是这样，日志里有、界面上一个字都没有。
    scheduleBroken: (why: string) =>
      `每日自动备份没有挂上，这台电脑上它一次都不会跑：${why}`,
    scheduleRetry: '再挂一次',
    scheduleRetrying: '正在挂…',
    // ── R2：不依赖任务库的那条兜底（方案 §4.3）────────────────────────────
    // 常驻状态行（U3）。**两种机制的能力不一样，必须分开说** ——
    // 一个「错过会补跑」、一个「错过了不补」，混成一句「已开启」就是在骗人。
    // 注意：界面上没有 Markdown 渲染器，所以这里一个星号都不能有。
    autoTitle: '本机自动备份',
    autoByFallback: (mins: number) =>
      `启动器启动满 ${mins} 分钟后补跑一次，运行中每 15 分钟看一眼（没赶上的那次不补）`,
    autoByScheduler: '系统定时任务（没赶上的那次会补跑）',
    autoOff: '关着，这台电脑上不会自动备份',
    // 两条上限，常驻说明，不是红了才说
    autoLimitNoRun: '电脑当天既没开机、启动器也没运行 —— 那天不会有备份。',
    autoLimitShortLived: (mins: number) =>
      `启动器没撑到 ${mins} 分钟就退出了 —— 这一次不会补跑，下次启动重新计时。`,
    autoTune: '这台电脑经常开不到这么久的话，把等待时间调小一点。',
  },
  // ── I13 · R6 备份与恢复 ────────────────────────────────────────────────
  backup: {
    title: '备份与恢复',
    intro:
      '备份里有数据库、密钥卷、你自建的技能与历史对话，还有那份含 key 的配置。整个目录只有你能读（700），别分享给别人。',
    dir: '备份目录',
    changeDir: '换个目录',
    openDir: '打开文件夹',
    diskFree: (s: string) => `这块盘还剩 ${s}`,
    count: (n: number, s: string) => `${n} 份 · 合计 ${s}`,
    create: '立即备份一次',
    creating: '正在备份…',
    empty: '这里还没有备份。点「立即备份一次」做第一份。',
    kindManual: '你手动做的',
    kindScheduled: '定时备份',
    kindMissed: '补跑的一次',
    kindPreUpgrade: '升级前自动备份',
    verified: '校验通过',
    notVerified: '没有校验记录',
    verifyFailed: '校验没过',
    tables: (n: number, rows: number) => `${n} 张表 · ${rows} 行`,
    tablesOnly: (n: number) => `${n} 张表（表太多，没有逐表数行）`,
    volumes: '数据卷',
    legacy: '老格式（0.1.12 及之前）',
    restore: '恢复到这一份',
    fromOther: '从别的目录选一份备份',
    fromOtherHint: '换电脑迁移：把整个备份目录拷到新机器上，在这里指给启动器看。',
    scheduleTitle: '定时备份',
    scheduleOn: (time: string) => `每天 ${time} 自动备份`,
    scheduleOff: '自动备份现在是关着的',
    scheduleNext: (s: string) => `下次：${s}`,
    scheduleMech: (s: string) => `用的是 ${s}`,
    scheduleWhy: (why: string) => `上一次挂它的时候系统说：${why}`,
    scheduleNotInstalled: '定时任务还没装上',
    scheduleUnsupported: '这台机器上没有可用的定时机制，启动器关着的时候备份不会自动跑',
    // 恢复
    restoreTitle: '恢复数据',
    restoreBody:
      '当前的数据会被这一份备份替换掉。恢复之前启动器会先把现在的数据备份一份，所以挑错了还能再恢复回来。',
    restoreSteps: '恢复会做这几件事：停下 api / atomcode / web → 把数据库灌回去 → 恢复密钥卷与 JWT_SECRET → 重新启动 → 等六个服务健康。',
    restoreType: (phrase: string) => `确认的话，请逐字输入「${phrase}」`,
    restoreGo: '开始恢复',
    restoring: '正在恢复…',
    restoreBlocked: '这一份现在恢复不了',
    restoreDone: '恢复完成',
    safetyBackup: (id: string) => `恢复之前的数据已经备份成 ${id}`,
    checksumBad: '有文件和记录对不上',
    needsUpgrade: '这份备份来自更新的 Hunter 版本，先升级再恢复',
  },
  // ── I13 · R4 删除应用 ──────────────────────────────────────────────────
  uninstall: {
    title: '删除应用',
    step1: '第一步：想删到什么程度',
    scopeAppOnly: '只删除应用，保留数据',
    scopeAppOnlyHint: '容器与启动器的配置会被删掉；数据库、密钥卷、历史对话、自建技能全都留着。以后重新安装会直接沿用，登录也不会失效。',
    scopeAll: '删除应用和全部数据',
    scopeAllHint: '上面那些加上全部数据卷与配置。备份目录里的备份不会被删。',
    recommended: '推荐',
    optImages: (s: string) => `顺便删掉 Hunter 的镜像（${s}）`,
    optImagesHint: '删了以后重新安装要再下载一次。',
    optRuntime: (s: string) => `顺便删掉 Hunter 的运行环境（${s}）`,
    optBackup: '删除前先备份一次',
    optBackupHint: '备份写到备份目录，删除不会波及它。',
    dataSummary: (tables: number, at: string) => `数据库里有 ${tables} 张表，最近一次写入是 ${at}`,
    dataSummaryUnknown: '数据库的表数没问出来（容器可能没在跑）',
    noBackup: '这台机器上还没有任何备份',
    willFree: (s: string) => `大约能腾出 ${s}`,
    keepBackupDir: (dir: string) => `备份目录 ${dir} 永远不会被删`,
    step2: '第二步：确认',
    typeHint: (phrase: string) => `请逐字输入「${phrase}」`,
    typePlaceholder: '在这里输入',
    go: '确认删除',
    working: '正在删除…',
    step3: '删完了',
    removed: '删掉了',
    kept: '留下了',
    failures: '没删成的',
    backToWelcome: '回到首页',
    reinstallHint: '检测到保留下来的数据，重新安装会直接沿用 —— key 与登录状态都在里面，不用重新填。',
    scheduleHint: '每天自动备份的定时任务会一并移除；重新安装完成后，会按你的备份设置自动装回。',
  },
  // ── I13 · R7 一键腾空间 ────────────────────────────────────────────────
  cleanup: {
    title: '腾空间',
    intro: '只清 Hunter 自己的东西：别的版本的镜像、没人用的数据卷、过期的备份。你电脑上别的项目一个都不碰。',
    oldImages: (n: number, s: string) => `旧镜像 ${n} 个 · ${s}`,
    orphanVolumes: (n: number, s: string) => `悬空数据卷 ${n} 个 · ${s}`,
    expiredBackups: (n: number, s: string) => `过期备份 ${n} 份 · ${s}`,
    total: (s: string) => `合计能腾出 ${s}`,
    nothing: '现在没有可以安全清掉的东西。',
    go: '清理',
    working: '正在清理…',
  },
  settings: {
    sectionAssist: 'AI 助手',
    assistMode: '授权档位',
    assistModeHint: '决定 AI 在安装出问题时能自己做到哪一步。默认是「全自动」，什么时候做的授权也记在下面。',
    assistModeAuto: '全自动（默认）',
    assistModeAutoHint:
      '装、查、修全部自己办，中途不问你。禁止项一条都不放松（不删你的文件、不改你的网络与安全设置、不动别的项目的容器、不执行它自己编的命令），涉及风险的计划还要另一个模型复核通过才执行。',
    assistModeConfirm: '每一步都问我',
    assistModeConfirmHint: '每一个会改动的操作都先弹出来给你看，你点了才做。给想自己盯着全程的人。',
    assistModeOff: '关闭',
    assistModeOffHint: '只用内置的确定性规则，不调模型，一个 token 也不花。',
    assistConsentedAt: (at: string) => `上次授权：${at}`,
    assistConsentedNever: '还没有做过授权',
    auditTitle: 'AI 都做过什么',
    auditHint: '每一次动作（包括被拒绝的）都记在 ~/.hunter/logs/assist-audit.log。',
    auditEmpty: '还没有记录。',
    auditShow: '看最近 20 条',
    auditHide: '收起',
    // R5 · U-03：授权那一张卡
    sectionGrants: '授权',
    grantsHint: '改完立刻生效。每一档允许启动器做什么，都写在下面。',
    auditRaw: '认不出来的记录（原样显示）',
    assist: 'AI 诊断助手',
    assistHint: '装不上的时候，把脱敏后的现场送去 Hunter 网关问一下。默认开。',
    assistNote:
      '关掉之后只用内置的确定性规则（多路径探测、装了没起来、端口占用、拉取失败），一个 token 也不花。' +
      '开着时也只有在规则认不出来、或者你点了「让 AI 帮我看看」之后才会真的发请求；' +
      '发出去的内容里不含 key，路径里的用户名会换成 <用户目录>。',
    dockerPath: '实际用的 docker',
    dockerPathNone: '所有已知位置都没找到',
    title: '设置',
    sectionGeneral: '通用',
    sectionDeploy: '部署',
    // I7 · 容器运行时
    sectionRuntime: '容器运行时',
    runtimeHint:
      'Hunter 的六个服务跑在容器里，所以这台电脑上得有一套容器运行时。已经装了 OrbStack / Docker Desktop / Colima 的话，启动器直接用它，下面这两条都用不上。',
    routeBuiltin: '内置运行时（推荐，全程不用你点）',
    routeBuiltinHint:
      '把 Colima + Lima + docker 客户端 + compose 装进 ~/.hunter/runtime，版本与校验和写死在程序里、下完逐个核对。只写这个目录、不需要管理员密码，不想要了下面点一下就能卸干净。',
    routeOrbstack: 'OrbStack 官方安装包（需要你点几下）',
    routeOrbstackHint:
      '从官方地址下 dmg、验苹果签名与公证之后装进「应用程序」。装得更快，但第一次打开 OrbStack 时，macOS 与它自己会弹欢迎页、可能还要你输一次管理员密码 —— 那是系统与 OrbStack 的交互，启动器不会替你点。另外：OrbStack 个人使用免费，商用需要另外授权。',
    allowInstallHint:
      '取消勾选之后，真碰上「这台电脑没有 Docker」时会先出一张卡片问你一句，而不是直接装。',
    builtinNotInstalled: (dir: string, size: string) =>
      `还没有装内置运行时。真需要的时候会装到 ${dir}，大约要下 ${size}。`,
    builtinInstalled: '内置运行时已安装',
    builtinRunning: '虚拟机正在运行',
    builtinStopped: '虚拟机没在运行',
    uninstallRuntime: '卸载内置运行时',
    uninstallConfirm: '会删掉它的虚拟机磁盘与 ~/.hunter/runtime 整个目录（Hunter 的数据卷不受影响）。确定吗？',
    uninstallYes: '确定，卸载',
    sectionPrivacy: '隐私',
    sectionAbout: '关于',
    language: '界面语言',
    autostart: '开机自启动',
    autostartHint: '默认关。开启后登录系统时自动启动启动器（不会自动起容器）。',
    checkUpdate: '自动检查更新',
    registry: '镜像源',
    registryHint: '两个候选源都做过真实探测：能拉到 manifest 的才会显示耗时，探不到的标「不可用」。耗时是从这台机器测的。',
    registryDown: '不可用',
    webAccess: '谁能打开 Hunter',
    webAccessValue: '只有这台电脑',
    // 免费版不提供切换 —— 这一行是说明，不是开关（用户 2026-09-21 19:05 的决定）
    webAccessPaid: '局域网访问（同一网络的其他设备打开）为付费版功能。',
    webAccessHint:
      'Hunter 的六个服务端口全部绑在 127.0.0.1 上：只有这台电脑的浏览器能打开它，同一网络里的其他人打不开，也烧不到你的额度。',
    // 升级上来的老机器才会看到下面这三条
    webAccessLegacy:
      '这台机器的网页端口在升级前就对局域网开放（同一网络里的设备能打开）。新版本默认只允许本机访问 —— 升级时没有动你的配置，要不要收紧由你决定。',
    webAccessTighten: '只允许本机访问',
    webAccessTightenNote: '收紧之后不能再放开（局域网访问是付费版功能）。会重建一次 web 容器，几秒钟。',
    webAccessTightening: '正在重建 web 容器…',
    saving: '正在保存…',
    hunterTag: 'Hunter 版本',
    workDir: '工作目录',
    telemetry: '匿名遥测',
    telemetryHint: '默认关闭，而且当前没有上报服务端。打开也只是把事件写进本地队列，可以在这里查看原文。',
    viewQueue: '查看本机将要发送的数据',
    outbound: '出站地址',
    outboundHint: '启动器只会连这几个地址：',
    resetKey: '重新输入 key',
    exportDiag: '导出诊断包',
    version: '启动器版本',
    system: '系统',
    licenses: '第三方许可证',
    sectionModel: '模型',
    modelMode: '模型模式',
    modelGateway: 'Hunter 网关',
    modelOwn: '自带 key',
    modelLater: '稍后配置',
    modelGatewayHint: '用你那把 hunter key 走 Hunter 网关，模型别名 hunter-chat / hunter-deep，有每日额度。',
    modelOwnHint: '用你自己的 OpenAI 兼容服务。切换前会真发一次请求验证连通性；通过之后重写 .env 并重建 api / atomcode / llm-shim 三个容器（要几十秒）。',
    modelBaseUrl: 'BASE_URL',
    modelName: '模型名',
    modelApiKey: 'API key',
    modelSwitch: '切换并重启相关服务',
    modelSwitching: '正在重写 .env 并重建容器…',
    modelCurrent: (mode: string, model: string) => `当前：${mode} · ${model}`,
    modelLocked: '当前模型由 .env 锁定：网页里的首启向导改不了它。',
    modelUnlocked: '当前模型由网页管理：可以在网页首启向导或设置里随时更换。',
    modelClearEnv: '改为网页管理',
    modelClearing: '正在清空并重建服务…',
    modelWebManage: '允许在网页里更换模型',
    modelWebManageOn: '切换后把模型写进网页数据库，之后在网页里随时能改（推荐）。',
    modelWebManageOff: '模型会写死进 .env，网页里会被锁定；之后只能在启动器设置里改。',
    modelSyncWeb: '把当前模型写入网页',
    modelSyncing: '正在写入网页…',
    openModelSettings: '打开模型设置',
    modelEntryHint: '模型可以随时更换，点下面进入向导。',
    unlockTitle: '解锁数据与工具',
    unlockBody: '当前没有官方 key：行情数据、工具调用、SKILL 市场与 Kronos 走势预测未启用。',
    unlockApply: '申请官方 key',
    registryPin: '手动固定',
    registryAuto: '自动（按测速选最快的）',
    registryCustom: '自定义前缀',
    registryCustomHint: '自建镜像仓库填这里，例如 registry.example.com/agentpit。填了就不再测速。',
    registryRetest: '重新测速',
    registryTesting: '正在测速…',
    telemetryEndpoint: '上报端点',
    telemetryNoEndpoint: '暂未开启上报',
    telemetryNoEndpointHint: '事件只写在本机 ~/.hunter/telemetry/queue.jsonl，启动器不会把它发给任何人。上报服务端还没有建（方案里写的 telemetry.agentpit.io 实测不存在）。',
    telemetryEvents: '会记录这些事件',
    telemetryQueueEmpty: '队列是空的（开关关着的时候一个字节都不写）。',
    telemetryQueuePath: (p: string) => `队列文件：${p}`,
    telemetryClear: '清空队列',
    telemetryOffClears: '关掉开关的那一刻队列会被删掉。',
    autostartReal: (on: boolean): string => (on ? '系统里已经有自启项' : '系统里没有自启项'),
    // ── I13 · R6 数据备份 ───────────────────────────────────────────
    sectionBackup: '数据备份',
    backupHint:
      '每天自动把数据库、密钥卷与配置备份到你指定的目录。系统定时任务能用就靠它；装不上的电脑（比如这台 Windows 上没有写任务库的权限）改由启动器自己补跑。',
    backupEnabled: '自动备份',
    backupTime: '每天几点',
    backupTimeHint: '24 小时制，例如 00:00 或 07:30。电脑当时关着或睡着的话，开机 / 唤醒后会补跑。',
    backupDir: '备份目录',
    backupDirHint: '放在 Hunter 的工作目录之外 —— 「删除应用」不会波及它。',
    backupDirPick: '选一个文件夹',
    backupDirSuggest: (d: string) => `建议：${d}`,
    backupDirExternal: (d: string) => `放到外接盘更保险：${d}`,
    backupKeepDays: '保留最近几天',
    backupKeepDaysHint: '按天保留，同一天做了多次只留最后一份。升级前的自动备份另外单独留最近 2 份，不占这个名额。',
    backupIncludes: '备份内容',
    backupIncludeDb: '数据库（必选）',
    backupIncludeSecrets: '密钥卷（必选，和数据库成对）',
    backupIncludeEnv: '配置 .env（必选，里面有你的 key）',
    backupIncludeSkills: '自建技能',
    backupIncludeSessions: '历史对话',
    backupSchedule: '定时任务',
    backupLastOk: '上次成功',
    backupNever: '还没有成功过',
    backupLastError: '上次失败',
    backupOpen: '打开「备份与恢复」',
    backupSaving: '正在保存并更新定时任务…',
    // ── R2 · B 层兜底（方案 §4.4 U6）────────────────────────────────────
    // 用户 2026-09-28 拍的板：等待时长**放开给用户改**。
    // 下面这段文案三句缺一不可（方案 §4.3 的校验语义 + §4.4 U6）。
    fallbackTitle: '没有定时任务时，让启动器自己补跑',
    // ① 为什么默认等 2 小时
    fallbackHint:
      '这台电脑挂不上系统定时任务的时候，备份改由启动器自己做：启动满一段时间之后补跑一次，运行中每 15 分钟看一眼。开机那阵子最忙，所以默认等 2 小时再动手，免得跟你在用的东西抢磁盘。',
    fallbackEnable: '让启动器自己补跑',
    fallbackWait: '启动后等多久才允许补跑',
    fallbackWaitUnit: '分钟',
    fallbackWaitRange: '5 到 720 之间。',
    // ② 改小多久生效
    fallbackWaitLive: '改小之后最多 15 分钟内生效 —— 判定每次都用当前这个值。',
    // ③ 填 0 为什么按 5 算
    fallbackWaitZero: '填 0 会按 5 算：0 等于「启动就允许补跑」，那正是要避免的事。',
    fallbackWaitLong: '这台电脑经常开不到这么久的话，把等待时间调小一点。',
    fallbackRestoreDefault: '恢复默认（120 分钟）',
    fallbackSaved: '已经存好了。',
    // ── I13 · R7 资源提醒 ───────────────────────────────────────────
    sectionMonitor: '资源提醒',
    monitorHint:
      '硬盘、内存、服务重启这几项超过阈值时，运行面板顶上会出现一条提醒。同一个问题 24 小时内只说一次。',
    monitorNotify: '严重时弹系统通知',
    monitorNotifyHint: '只有「严重」那一档才弹。提醒那一档只在面板上显示。',
    monitorHostDiskWarn: '系统盘剩余低于（GB）提醒',
    monitorHostDiskCrit: '低于（GB）算严重',
    monitorVmDiskWarn: '运行环境磁盘超过（%）提醒',
    monitorVmMemWarn: '运行环境内存超过（%）提醒',
    monitorAlerts: '现在有几条提醒',
    monitorNone: '没有发现异常',
    monitorCleanup: '看看能腾出多少',
  },
  update: {
    cancelUpgrade: '取消升级',
    cancelling: '正在取消…',
    cancelHint: '点了就停在当前这一步，并把配置写回升级前那一份 —— 正在跑的容器一个都不会动。',
    // ── I17 · §4.2②：升级前置体检 ────────────────────────────────────
    //
    // 0.1.17 是「先写新 .env → 再拉镜像」：配置先改了，才发现当前源没有这一版。
    // 现在点「升级」之后先探一次 manifest（只读），探不通就在**配置还没动**的时候问一句。
    // 国内源每 6 小时同步一次，发布之后可能确实要等 —— 这句话得让用户看见。
    preflightTitle: (tag: string) => `当前镜像源上还没有 v${tag}`,
    preflightChecking: '正在确认镜像源…',
    /** 换到哪个源继续（按钮上的字） */
    preflightSwitch: (label: string) => `换到「${label}」继续`,
    preflightOffer: (label: string, prefix: string) =>
      `「${label}」（${prefix}）上有这一版，换过去就能升。换源会改 launcher.toml 与 .env 里的镜像地址。`,
    /** 换源要下多少。**读不到就说读不到**，不编一个数字（红线 1） */
    preflightSize: (n: string) => `这次大约要下 ${n}（已有的层不会重复下载）。`,
    preflightSizeUnknown: '要下多少这次没读出来，拉取时会实时显示。',
    /** 两个源都没有时的实话 */
    preflightNoOffer: '另一个源上也没有这一版。国内源每 6 小时同步一次，发布之后可能得等下一个同步窗口。',
    preflightLater: '稍后再升',
    preflightNothingChanged: '你选之前，配置文件与正在跑的容器一个字节都不会动。',
    // ── 启动器自更新（方案 §10） ──
    /** 卡片标题：有新版本时用它 */
    launcherTitle: '启动器有新版本',
    /** 卡片标题：没有新版本 / 还没查出来时用它（I3：原来两种状态都写「有新版本」） */
    launcherCard: '启动器',
    launcherLine: (from: string, to: string) => `v${from} → v${to}`,
    launcherNow: '立即更新',
    launcherLater: '以后再说',
    launcherWorking: '正在下载并安装…',
    launcherNotes: '更新说明',
    launcherRelease: '打开下载页',
    launcherNone: '启动器已经是最新版',
    launcherFail: (why: string) => `查不到启动器的最新版本：${why}`,
    launcherRestart: '装好了，启动器这就重启。',
    // `.deb` 这类 Tauri updater 就地换不掉的格式（I8 起由启动器自己提权装）
    manualWhy:
      '这台机器上的启动器是用 .deb 装的，装在 /usr 下 —— 换包要管理员权限。点「现在更新」之后，系统会弹出它自己的授权框，通过之后由启动器把新版本装上。密码交给系统，启动器看不到也不会保存。',
    // ── Hunter 升级（方案 §5.6、§10） ──
    hunterTitle: 'Hunter 有新版本',
    hunterCard: 'Hunter',
    hunterCurrent: (v: string) => `当前 v${v}`,
    hunterLatest: (v: string) => `最新 v${v}`,
    hunterNone: (v: string) => `Hunter 已经是最新版 v${v}`,
    hunterFail: (why: string) => `查不到 Hunter 的最新版本：${why}`,
    hunterNotes: 'Release Notes 摘要',
    hunterNotesFull: '看完整的 Release Notes',
    hunterMajor:
      '这是一次跨大版本升级。大版本之间可能有不兼容的改动，升级前请先把上面的说明读完。',
    hunterUpgrade: '升级',
    hunterUpgrading: '正在升级…',
    hunterCheck: '检查更新',
    hunterChecking: '正在检查…',
    published: (t: string) => `发布于 ${t}`,
    // 升级过程
    stepsTitle: '升级进度',
    backupNote: (dir: string) =>
      `升级前会先把数据库 pg_dump 一份、把 .env 与两个 compose 文件抄一份，放在 ${dir}。数据库没备份成功就不会往下走。`,
    rollbackNote:
      '拉镜像或起容器失败时，启动器会把配置写回升级前那一整套并用旧镜像重新启动（错误码 E_UPDATE_FAILED）。数据库不会被自动覆盖。',
    succeeded: '升级完成',
    failed: '升级失败',
    /** I19：用户自己点了「取消」——与「失败」不是一回事，别混 */
    canceled: '已取消',
    backupAt: (p: string) => `备份：${p}`,
    // ── I19 · P0-B / P1-C：升级自己修 + 修不好 ────────────────────────
    //
    // 升级某一步失败之后，启动器先自己排查处理（整轮最多 5 个修复回合）。
    // 下面这几句是那一块过程流与「修不好」卡片的文案。
    /** 过程流那一块的标题（与 U5 的进度面板并列） */
    repairTitle: '升级遇到问题，正在排查',
    /** 「找到原因」那张卡是哪一层判的 —— 规则更快更准，也不花 token */
    repairRule: '规则判定',
    repairModel: '模型判定',
    repairReview: '复核',
    repairShowTech: '详情',
    repairHideTech: '收起详情',
    repairWaiting: '正在收集现场信息…',
    /** 「修不好」那一屏：**真实数字**，不是编的 */
    repairTried: (n: number) => `启动器自己排查处理了 ${n} 轮，还是没能修好。`,
    repairNoTry: '这一步启动器没能自己修好，也没有安全可行的修法。',
    repairExhausted: '排查处理次数已经用完',
    repairRolledBack: '配置已经写回升级前那一份',
    repairNotRolled: '配置没能完全写回升级前那一份',
    repairBackup: (id: string) => `升级前的备份：${id}`,
    /** 「把日志交给开发者」那一步的说明 */
    repairLogHint: '把这一屏的现场发给我们，我们照着追踪码查最快。',
    // ── 备份 ──
    backupsTitle: '备份',
    backupsHint: '每次升级前自动做一份；也可以随时手动做一份（换机器、动配置前都用得上）。',
    backupsEmpty: '还没有任何备份。',
    backupNow: '现在备份一份',
    backupWorking: '正在 pg_dump…',
    backupRestore: '从这份恢复数据库',
    backupRestoreConfirm:
      '这会把当前数据库里的表删掉再按这份转储重建。只有在确认数据被升级弄坏了的时候才这么做。',
    backupRow: (at: string, tag: string, size: string) => `${at} · v${tag} · 转储 ${size}`,
    backupNoDump: '这份没有数据库转储',
    backupTotal: (s: string) => `合计占用 ${s}`,
    // ── 离线包（方案 §9） ──
    offlineTitle: '从文件导入镜像',
    offlineHint:
      '内网机器拉不到镜像时：在一台有网的机器上跑 hunter-launcher --export-images hunter-images-<版本>.tar，把那个文件拷过来，从这里导入。导入后这一步不再联网。',
    offlinePick: '选择 .tar 文件',
    offlineImporting: '正在 docker load…',
    offlineOk: (n: number, tag: string) => `${n} 个镜像已导入，版本 v${tag}，接下来会跳过拉取。`,
    offlineIncomplete: (missing: string) => `这个包不完整，还缺：${missing}。缺的那几个仍然要联网拉。`,
    offlineReady: '镜像已在本机，跳过拉取',
  },
  // ── I17 · U2 / P0-4：退出 ─────────────────────────────────────────────
  //
  // 0.1.17 的那套「要退出启动器吗？／保持后台运行／一起停止」按用户
  // 2026-09-29 的要求**整个删掉了** —— 退出就是退出，默认不停容器、也不再问。
  // 只剩一个例外：升级进行中退出会留下中间态，那一次要问（P0-4）。
  quit: {
    /** U2：首页那个按钮旁边的一行小字 */
    hint: '退出后 Hunter 继续在后台运行，下次打开还在',
    /** U2：界面上必须让用户分得清「停止服务」与「退出启动器」 */
    stopHint: '想让它不再占内存，用旁边的「停止服务」，不是退出启动器。',
  },
  quitGuard: {
    title: '升级还在进行中',
    // 正文（现在退出会怎样、两条出路分别是什么）由后端给 —— 它知道正在升到哪一版，
    // 界面不另编一句（红线 1 的同一条道理）
    continueQuit: '继续退出',
    cancelAndQuit: '取消升级并回滚后再退出',
    cancelling: '正在把配置写回升级前那一份…',
    cancelHint: '取消会杀掉拉取、把 .env 与 compose 写回升级前那一份，正在跑的容器一个都不动；做完自动退出。',
  },
  logs: {
    title: '日志',
    sourceLauncher: '启动器',
    sourceCompose: 'compose',
    tail: (n: number) => `最近 ${n} 行`,
    copyAll: '复制全部',
    openDir: '打开日志目录',
    empty: '还没有日志',
    redactedNote: '复制和导出时会先做一次脱敏（去掉 key、Bearer、邮箱、手机号、IP 末段）。',
    serviceLabel: '服务',
    allServices: '全部服务',
    live: '实时滚动',
    liveOn: '实时滚动：开（每 2 秒）',
    liveOff: '实时滚动：关',
    exportFile: '导出为文件',
    exportedTo: (p: string) => `已导出到 ${p}`,
    lineCount: (n: number) => `${n} 行`,
  },
  feedback: {
    title: '反馈',
    intro:
      '当前没有反馈上报服务端，所以这里做两件事：把脱敏后的诊断包导出成文件，以及帮你打开一个预填好内容的 GitHub issue。都不会自动发送任何东西。',
    typeLabel: '类型',
    types: {
      deploy: '部署问题',
      result: '分析结果不对',
      feature: '想要的功能',
      other: '其他',
    },
    descLabel: '描述',
    descPlaceholder: '发生了什么？你期望的是什么？',
    contactLabel: '联系方式（可选）',
    attachLabel: '附带诊断信息',
    attachHint: '会附上：启动器与 Hunter 版本、系统与 Docker 版本、compose ps 结果、api 与 atomcode 最近 100 行日志（已脱敏）。不含 key、不含对话内容。',
    preview: '预览将要附带的内容',
    exportBundle: '导出诊断包（zip）',
    openIssue: '去 GitHub 提 issue',
    noUpload: '不会自动上传',
    sectionsTitle: '将要附带的内容（每一节都可以去掉）',
    sectionEmpty: '这一节没有内容',
    expand: '展开',
    collapse: '收起',
    exportOk: (p: string, n: string) => `已导出：${p}（${n}）`,
    exportFail: (m: string) => `导出失败：${m}`,
    issueHint: '会打开浏览器，issue 的标题与正文已经按你填的内容预填好。诊断包要不要贴上去由你决定 —— 它现在只在你自己的磁盘上。',
    descRequired: '先写一句描述，issue 的标题要用它。',
    redactNote: '这里显示的就是会写进 zip 的原文：key、Bearer、邮箱、手机号、IP 末段、.env 里白名单之外的值、容器日志里的 content/text 都已经抹掉了。导出前还会整包再扫一遍，扫出问题就不给导。',
  },
  // ── I16 · 一键上传日志 ──────────────────────────────────────────────────
  logship: {
    /** 三个入口（错误页 / 设置页 / 运行面板）用的是同一句话 */
    button: '上传日志给我们（不含 key 与口令）',
    /** I21：顶部标题栏一键上传日志并打开日志页 */
    topButton: '上传日志',
    topButtonTitle: '上传后台日志并查看日志',
    autoUploading: '正在上传后台日志（已脱敏，不含 key 与口令）…',
    bannerTraceLabel: '日志编码',
    bannerSuccessHint: '日志已上传，把这个日志编码发给我们即可排查问题。',
    bannerHistoryHint: '这是最近一次上传的日志编码，可发给我们排查，或随时上传最新后台日志。',
    bannerIdleHint: '可将当前后台日志（已脱敏，不含 key 与口令）一键上传并生成日志编码。',
    copyTraceShort: '复制日志编码',
    viewUploadedBody: '查看已传内容',
    reupload: '重新上传日志',
    uploadNow: '立即上传后台日志',
    retryUpload: '重试上传',
    title: '这些内容会传给我们，先看一眼',
    intro:
      '点「确认上传」之后，下面这份文字会发到 www.agentpit.io，我们的排障库里会多一条记录，你会拿到一个追踪码。key、口令、邮箱、手机号、IP 末段、用户名、主机名、对话内容都已经抹掉了 —— 你现在看到的就是会发出去的原文，一字不差。',
    endpoint: '发到哪里',
    machineId: '这台机器的标识',
    machineIdHint: '第一次用时随机生成的一串 UUID，存在 launcher.toml 里。它不含任何硬件信息（网卡地址、序列号、主机名一律没读），删掉 launcher.toml 就会换一个。',
    stage: '阶段',
    errorCode: '错误码',
    summary: '一句话说明',
    bodyLabel: '正文',
    bodyBytes: (n: number) => `${n} 字节`,
    truncated: '正文太长，已经从头部截掉一部分 —— 线索通常在末尾，所以留的是后半截。',
    metaLabel: '还会附带这几项',
    confirm: '确认上传',
    uploading: '正在上传…',
    scanHit: (what: string) =>
      `出口闸在要传出去的文字里扫到了敏感内容，已经挡住：${what}。这一份不会上传 —— 请改用「导出诊断包」，自己看过再发给我们。`,
    /** 传完那一屏 */
    doneTitle: '传好了',
    traceLabel: '追踪码',
    traceHint: '把这个码发给我们，我们就能查到这份日志。它也已经写进了本机日志，关掉这个窗口也找得回来。',
    copyTrace: '复制追踪码',
    failTitle: '没能传上去',
    localLog: '本机日志',
    bundleSaved: (p: string) => `已经给你把诊断包导到 ${p}，把这个文件发给我们也一样管用。`,
    lastTrace: (code: string, at: string) => `上一次上传：${code}（${at}）`,
    lastTraceNever: '还没有上传过',
    /** 设置页那个开关 */
    autoLabel: '出错时自动上传日志',
    autoHint: '默认关。打开之后也只在出错时传，正常安装、正常运行一个字节都不会出门；传的内容和你手动点那一次完全一样（同一套脱敏）。',
  },
  // ── I16 · 上一次升级没做完 ──────────────────────────────────────────────
  interrupted: {
    title: '上一次升级没做完',
    badge: '实测',
    // I17 · P0-3：`running` 现在可能是 `null` —— 判据不再要求「必须有容器在跑」，
    // 客户 2026-09-29 那台 HL-GFV764 正是「六个容器全停」的那一格。
    // 两种现场要两句话：有正在跑的就说正在跑的是哪一版，全停就**直说全停**
    // （不说「正在跑的版本」，因为根本没有）。
    detail: (config: string, running: string | null) =>
      running
        ? `配置里写的是 v${config}，正在跑的容器还是 v${running}，而 v${config} 的镜像在这台机器上还不齐 —— 上一次多半是拉镜像时被打断的（强退 / 断电 / 关机）。`
        : `配置里写的是 v${config}，六个容器现在都停着，而 v${config} 的镜像在这台机器上还不齐 —— 上一次多半是拉镜像时被打断的（强退 / 断电 / 关机）。`,
    hint: '在你选之前，启动器不会按新配置去起容器：那会去拉一个还没下完的镜像，你又要看一次「卡住」。',
    continueUpgrade: (tag: string) => `继续升到 v${tag}`,
    /** 有容器在跑时：回退目标就是它们跑着的那一版 */
    revertRunning: (tag: string) => `回退到正在跑的 v${tag}`,
    /** 全停时：回退目标改成「上一次真正成功的版本」。**不能再说「正在跑的」** —— 没有 */
    revertStopped: (tag: string) => `回退到上一次成功的 v${tag}`,
    /** 全停时补一句「上一次成功的是哪一版」—— 回退按钮指的就是它 */
    lastGood: (tag: string) => `启动器上一次成功跑起来的是 v${tag}，回退就是回到它。`,
    revertHint: '只把配置写回去，不动正在跑的容器、不动数据、不拉任何镜像。',
    revertHintStopped: '只把配置写回去，容器一个都没在跑，也不拉任何镜像、不动数据。',
    reverting: '正在写回…',
    evidence: '看依据',
    hideEvidence: '收起',
  },
  error: {
    title: '出错了',
    codeLabel: '错误码',
    detailLabel: '详细信息',
    sendToDev: '发送诊断给开发者',
    sendToDevTitle: '这些内容会被发出去，先看一眼',
    sendToDevIntro:
      '诊断包已经生成在你自己的机器上，启动器没有把它发给任何人。下面是要预填进 GitHub issue 的标题与正文 —— 点「打开 GitHub」之后你还可以再改，提交与否完全由你决定。',
    issueTitleLabel: '标题',
    issueBodyLabel: '正文',
    revealBundle: '打开诊断包所在文件夹',
    openIssue: '打开 GitHub 提 issue',
    scanHit: (what: string) =>
      `出口闸在要发出去的文字里扫到了敏感内容，已经挡住：${what}。这条路先不给「打开 GitHub」的按钮 —— 请把上面的诊断包手动整理后再贴。`,
    oneClickFeedback: '一键反馈',
    viewLogs: '查看日志',
    // 0.1.29：错误页第一屏。主按钮就在第一张卡里，详情默认收起。
    primaryInstall: '替我把 Docker 装好',
    primaryInstalling: '正在装 Docker…',
    primaryInstallRetry: '再试一次',
    primaryRetry: '重试',
    installHint: (components: number, missing: number, size: string) =>
      `内置运行时 ${components} 个组件，还缺 ${missing} 个、合计 ${size} · 不用管理员密码 · 只写 Hunter 自己的文件夹`,
    installAllReady: '内置运行时的组件都下好了，直接起虚拟机 · 不用管理员密码',
    installHintNoNumbers: '装一套只放在 Hunter 自己文件夹里的运行时 · 不用管理员密码',
    installNeedsPassword: '会弹一次系统授权框',
    installUnsupported: '这个平台上启动器还不能替你装内置运行时',
    installFailed: '没装上，原因看详情。',
    installDone: '装好了，正在接着装 Hunter。',
    installSublineIdle: '装的是内置运行时：不写系统目录，设置里可以一键卸载',
    retrySubline: '再走一遍刚才失败的那一步',
    detailsShow: '展开详情与诊断',
    detailsHide: '收起详情与诊断',
    detailsChecking: '正在检查现状…',
    detailsSummary: (ready: number, total: number) => `${ready}/${total} 个服务就绪`,
    // I11 · U3：回托盘，不退出、不停容器
    close: '关闭',
    // I11 · U1：现状复查卡片
    nowTitle: '现在是什么情况',
    nowBadge: '实测',
    nowChecking: '正在看这台机器上 Hunter 的现状…',
    nowFailed: (why: string) => `这一次没问出来：${why}。下面那些按钮照常可用。`,
    nowStat: (ready: number, total: number, status: number | null) =>
      `服务 ${ready} / ${total} 就绪 · 网页${status === null ? '这一次没应答' : ` HTTP ${status}`}`,
    nowRefresh: '重新查一次',
    nowShow: '看逐条证据',
    nowHide: '收起证据',
    nowAutoHint: '这一块每 20 秒自己重查一次；查到一切正常会直接带你去运行面板',
    codes: {
      E_DOCKER_MISSING: { title: '没有找到 Docker', hint: '装好 Docker 才能部署 Hunter，启动器可以替你来装。' },
      // I9：这两条原来写的是「请执行 sudo systemctl start docker」「执行 wsl --install」——
      // 正是 2026-09-21 22:10 那条原则要消灭的话。启动器自己会去启动它
      // （mac 上 open -a、Linux 上先直接试、不行走系统授权框），做不到才落到这一页，
      // 所以这里说的是「启动器试过了、没成」，不是支使用户去敲命令。
      E_DAEMON_DOWN: { title: 'Docker 守护进程没在跑', hint: '启动器已经试过替你把它启动起来，没有成功。下面写了它试了什么、卡在哪一步。' },
      // R5 · U-04：原来写的是「装它需要管理员权限并重启电脑 —— 这一步启动器替不了你」。
      // Windows 上那条路已经打通了：启动器自己会去装（走系统自带的授权框），
      // 所以不该再这么说。这里说的是「它会怎么做、接下来会发生什么」。
      E_WSL_MISSING: {
        title: 'Windows 缺少 WSL2',
        hint: '这台 Windows 上没有 WSL2，Docker 要靠它跑。启动器会替你把它装上 —— 中途会弹一次系统自带的授权框，密码交给系统；装完需要重启一次电脑，重启之后重新打开启动器就接着往下走。',
      },
      // R5 · U-03：选中的那块盘不能用了（盘拔了、被占满了、权限没了）。
      // 与「写配置失败」分开：那一个重试还是同一处，这一个要换一块盘
      E_DISK_NOT_USABLE: {
        title: '选中的那块盘不能用了',
        hint: '装运行时的位置现在写不进去 —— 盘可能被拔掉了、被别的程序占满了，或者权限变了。回到选盘那一页换一块，剩下的启动器接着做。',
      },
      E_BUILTIN_DOWN: {
        title: 'Hunter 自己那台虚拟机没起来',
        hint: '这不是你电脑上的 Docker：上一次安装在 ~/.hunter/runtime 里装了一套只服务 Hunter 的运行时，它的虚拟机现在没在跑。启动器会自己把它起起来，起不来就清掉残骸重建一次 —— 整个过程只动 ~/.hunter/runtime，你的 ~/.colima、别的容器和数据卷一个字节都不会碰。',
      },
      E_KEY_INVALID: { title: 'key 无效', hint: '这把 key 网关不认（可能填错了，或者已被吊销）。' },
      E_QUOTA_EXHAUSTED: { title: '今日额度已用完', hint: '明天 00:00（上海）恢复，或者现在切换成自带模型 key。' },
      E_PULL_FAILED: { title: '镜像拉取失败', hint: '已重试 3 次仍然失败。可以换一个镜像源，或者从离线包导入。' },
      E_PULL_STALLED: {
        title: '镜像拉着拉着不动了',
        hint: '不是「连不上」—— 镜像列表都读到了，拉层的时候一个字节都不来。这种连接不会报错，只会一直等下去，所以启动器数到 90 秒没有新数据就主动把它掐了，并换另一个镜像源重试。两个源都这样的话，多半是这台机器到镜像仓库的路被掐在半路上了（运营商、公司网关、代理）—— 换个网络（手机热点最快验证）或者用离线包装。',
      },
      E_PORT_IN_USE: { title: '端口被占用', hint: '启动器已经自动改用别的端口，不需要你操作。' },
      E_PORT_CONFLICT: { title: 'Docker 说端口已经被占了', hint: '启动器已经重新探过端口并换了一组空闲的。要是还撞上，多半是这台机器上另有程序在抢同一个端口，下面写了它是谁。' },
      E_CRED_HELPER: { title: 'Docker 找不到它自己的凭据助手', hint: '你的 ~/.docker/config.json 里配了 credsStore，而那个 docker-credential-* 程序不在启动器看得到的 PATH 上。拉 Hunter 的公开镜像本来就不需要登录 —— 启动器会给自己另起一份不带凭据助手的配置，你的 ~/.docker/config.json 一个字节都不会被改动。' },
      E_START_TIMEOUT: { title: '启动超时', hint: '180 秒内没有等到全部服务健康。下面写明了是哪个服务没就绪。' },
      E_RUNTIME_NO_DNS: {
        title: 'Hunter 自己那台虚拟机没有可用的 DNS',
        hint: '这台虚拟机是启动器自己下载、自己创建的（只服务 Hunter）。它自带的系统镜像里没有 systemd-resolved，/etc/resolv.conf 出厂就是一条断链 —— 虚拟机和它里面所有容器都解析不了域名，健康检查过不去、也连不上 Hunter 的模型网关。启动器会自己在这台虚拟机里把它写好，并装一个开机重写它的服务。你这台电脑的 DNS、hosts、代理、防火墙一个字节都不会被改动。',
      },
      E_CONTAINER_OFFLINE: {
        title: '容器连不上 Hunter 的模型网关',
        hint: '启动器起了一个一次性容器去连 hunter.agentpit.io，没连上 —— 这种情况下就算六个服务全绿，也问不出任何一句话，所以它被当成安装没完成。常见原因：代理只放行了本机、没放行容器网段；或者网络挡了 443。启动器不会去改你电脑的 DNS、hosts、代理或防火墙设置。',
      },
      E_PROXY_BLOCK: { title: '容器连不上网', hint: '代理的 TUN 模式经常导致这个问题。给 Docker 配上 NO_PROXY，或者临时关掉代理。' },
      E_UPDATE_FAILED: { title: '升级失败', hint: '已经回滚到升级前的版本。把诊断包发给我们能更快定位。' },
      E_COMPOSE_FETCH: { title: '取不到 Hunter 的 compose 文件', hint: '已经改用启动器内置的同版本副本，通常不影响安装。如果连内置副本都不可用，检查一下 ~/.hunter/app 的写权限。' },
      E_CONFIG_WRITE: { title: '写配置失败', hint: '检查 ~/.hunter 目录的写权限与磁盘剩余空间。' },
      E_RATE_LIMITED: {
        title: '请求太频繁，网关暂时挡了一下',
        hint: '每分钟最多 20 次。这不是 key 的问题 —— 等一分钟再点一次「重试」就好。',
      },
      E_PROJECT_CONFLICT: {
        title: '另一个工作目录正占着 hunter 这个项目名',
        hint: '这台机器上已经有一套 Hunter 在跑。继续下去会把它的配置和端口顶掉，所以停在这里。下面写明了那一套在哪个目录，以及怎么切回去或者把它停掉。',
      },
      E_DATA_DOWNGRADE: {
        title: '你的数据比要装的这一版新',
        hint: '这台电脑上留着的 Hunter 数据，是用比现在要装的这一版更新的 Hunter 写出来的。硬装下去会把它弄坏，而且没法撤销，所以停在这里 —— 一个字节都还没动。两条路：把要装的版本换回当时那一版；或者从备份恢复。下面写明了两边分别是什么版本。',
      },
      // R2：**已经有一份备份在跑**。这不是失败 —— 定时备份、启动器补跑、
      // 你自己点的那一次，同一时刻只让一份在跑（方案 §4.3：不排队、不重试）。
      E_BACKUP_BUSY: {
        title: '已经有一份备份在跑',
        hint: '同一时刻只做一份备份 —— 可能是定时任务，也可能是启动器替你补跑的那一次。这一次就跳过了，不会再排队。等它做完再点一次就行。',
      },
      E_NOT_IMPLEMENTED: { title: '这一部分还没实现', hint: '这个功能在后面的里程碑里补。' },
      E_UNKNOWN: { title: '未知错误', hint: '这是个没有被分类的错误，请把诊断包一起发过来。' },
    },
  },
}

export default zhCN
export type Dict = typeof zhCN
