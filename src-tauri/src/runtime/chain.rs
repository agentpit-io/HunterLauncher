//! 「这台电脑上没有 Docker」的**兜底链**（I8 · 任务书一.3）。
//!
//! ## 之前是什么样
//!
//! I7 只有一条路：内置运行时（Colima）。它失败了就发一张「需要你」卡片：
//!
//! > 请在终端里执行：brew install --cask orbstack（或者去 orbstack.dev 下载）
//!
//! 0.1.7 在用户 Mac 上就停在这张卡片上。用户的原则很清楚：
//! **所有能替他做的事都不要让他自己做**。
//!
//! ## 0.1.29：分成两条链，不再塞进同一个动作
//!
//! | 链 | 路线 | 要密码吗 | 级别 |
//! |---|---|---|---|
//! | [`routes`]（`install_runtime`） | **内置运行时**（Colima + Lima + docker CLI + compose + 虚拟机镜像） | 不要 | `Safe` |
//! | [`system_routes`]（`install_runtime_system`） | **OrbStack 官方安装包** → **Homebrew** | 会（写系统目录） | `Elevated` |
//!
//! **内置失败就停**：`install_docker` 只跑第一条链，失败留下标记；
//! 提权那两条由 `install_runtime_system` 单独触发，必须用户授权到三级并通过复核。
//! 每一条路线开始前都在界面上说一句人话 + 预计下载量，要密码的那一步先说清楚为什么要。
//!
//! ## 什么算「这条路成功了」
//!
//! 只有一个判据：**`docker version` 真的连得上后台服务**。
//! 装好了、打开了、进程在跑 —— 都不算。这是 I5 起就定下的规矩（验证员不问模型
//! 「好了吗」，而是重跑那一步），这里同样适用。

use std::time::{Duration, Instant};

use crate::err::{AppError, AppResult, Code};

use super::builtin;

/// 一条路线。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Route {
    /// 内置运行时（默认，全程用户态）
    Builtin,
    /// OrbStack 官方 dmg
    OrbStack,
    /// Homebrew（没有就先装 brew）
    Homebrew,
    /// Windows 全自动静默安装 Docker Desktop（I23）
    WinDockerDesktop,
}

impl Route {
    pub fn as_str(self) -> &'static str {
        match self {
            Route::Builtin => "builtin",
            Route::OrbStack => "orbstack",
            Route::Homebrew => "homebrew",
            Route::WinDockerDesktop => "win-docker-desktop",
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Route::Builtin => "内置运行时",
            Route::OrbStack => "OrbStack 官方安装包",
            Route::Homebrew => "Homebrew",
            Route::WinDockerDesktop => "Windows 自动安装 Docker Desktop",
        }
    }
    /// 这条路线开始前，界面上那一句人话（**含预计下载量，数字来自清单**）。
    pub fn intro(self) -> String {
        match self {
            Route::Builtin => {
                let items = crate::runtime::manifest::for_host();
                let missing = builtin::missing_items();
                let bytes = crate::runtime::manifest::total_bytes(&missing);
                if items.is_empty() {
                    "正在装内置的容器运行时".to_string()
                } else if bytes == 0 {
                    "内置运行时要的文件都已经下好了，直接起虚拟机".to_string()
                } else {
                    format!(
                        "先试第 1 条路：装一套内置的容器运行时（要下 {}，装在 Hunter 自己的文件夹里，不用密码）",
                        crate::assist::probe::human_bytes(bytes)
                    )
                }
            }
            Route::OrbStack => "内置运行时这条路没走通，改试第 2 条：从官方地址下 OrbStack 安装包\
                 （约 200 MB，会先验苹果的签名与公证），装好之后由启动器替你打开"
                .to_string(),
            Route::Homebrew => "前两条路都没走通，改试第 3 条：用 Homebrew 装 OrbStack。\
                 这台电脑上没有 Homebrew 的话，启动器会先替你把它装上 —— \
                 那一步要往系统目录里写文件，macOS 会弹出它自己的密码框，\
                 输一次开机密码就行（密码交给系统，启动器看不到也不会保存）"
                .to_string(),
            Route::WinDockerDesktop => "正在为您自动安装 Windows 容器运行环境（约 500 MB）：\
                 自动限制虚拟化内存占用、跳过英文向导、默认安装到空间充裕的非系统盘，\
                 中途系统会弹出一次管理员确认框，点「是」即可（密码交给系统，启动器看不到也不会保存）"
                .to_string(),
        }
    }
}

/// `install_runtime` 要跑的那条链：**只有内置路线**（0.1.29 起）。
///
/// 需要管理员权限的 OrbStack / Homebrew 不在这个列表里 —— 它们是
/// [`system_routes`]，由单独的 `install_runtime_system` 动作触发。
/// 这样切开的理由：把三条路塞进一个 `Sensitive` 动作，文案却承认后两条要提权，
/// 复核员每轮都能据此正当地否决；而内置路线本身全程用户态，
/// 应该降到 `Safe`，点一下就能走。
pub fn routes() -> Vec<Route> {
    if cfg!(windows) {
        // Windows 的内置路线就是系统自带的静默安装（UAC 由系统弹）。
        return vec![Route::WinDockerDesktop];
    }
    if !cfg!(target_os = "macos") {
        // Linux 上装 Docker 要管理员权限装系统级服务，
        // 这一轮没有做那条链路 —— **如实返回空**，不假装有办法
        return Vec::new();
    }
    vec![Route::Builtin]
}

/// `install_runtime_system` 要跑的那条链：**只有需要系统提权的两条**。
///
/// 用户把 `install_route` 选成 `orbstack` 时把 OrbStack 提到前面；
/// 但这两条本来就会依次试，顺序只影响谁先弹授权框。
pub fn system_routes() -> Vec<Route> {
    if !cfg!(target_os = "macos") {
        return Vec::new();
    }
    // 这里只有两条，`install_route` 的偏好不影响先后（OrbStack 官方包更短、
    // 弹框更少，永远先试它；Homebrew 是最后那条）。
    vec![Route::OrbStack, Route::Homebrew]
}

/// 内置运行时的安装事实。**所有数字都从这份清单与磁盘现状算出来**，
/// 计划、界面小字、侦察证据三处引用的都是同一份。
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallFacts {
    /// 这个平台能不能装内置路线
    pub available: bool,
    /// 不能装时的一句话原因
    pub reason: Option<String>,
    /// 当前平台清单里的组件数
    pub components: usize,
    /// 还缺的组件标签（缺几个就是几个）
    pub missing_components: Vec<String>,
    /// 还缺的字节数（清单里的真实 size 之和）
    pub missing_bytes: u64,
    /// 整份平台清单的字节数
    pub total_bytes: u64,
    /// 落地目录（未脱敏；展示前调 `redact::mask_home`）
    pub runtime_dir: String,
    /// 这条路线会不会弹系统授权框
    pub needs_password: bool,
}

/// 算一份 [`InstallFacts`]。没有副作用。
pub fn builtin_install_facts() -> InstallFacts {
    let list = routes();
    let supported = if cfg!(windows) {
        Ok(()) // Windows 由 WinDockerDesktop 自己处理 UAC
    } else {
        builtin::supported()
    };
    let missing = builtin::missing_items();
    let items = crate::runtime::manifest::for_host();
    let reason = if list.is_empty() {
        Some(platform_cannot_install(&super::docker::detect()))
    } else {
        supported.err()
    };
    InstallFacts {
        available: reason.is_none() && !list.is_empty(),
        reason,
        components: items.len(),
        missing_components: missing.iter().map(|i| i.label()).collect(),
        missing_bytes: crate::runtime::manifest::total_bytes(&missing),
        total_bytes: crate::runtime::manifest::total_bytes(&items),
        runtime_dir: crate::paths::runtime_dir().to_string_lossy().into_owned(),
        needs_password: cfg!(windows),
    }
}

/// 给计划、界面小字与证据共用的一句人话。**数字只来自传入的事实。**
pub fn describe_builtin_install(f: &InstallFacts) -> String {
    if !f.available {
        return f
            .reason
            .clone()
            .unwrap_or_else(|| "这个平台上暂时不能替你装内置运行时。".to_string());
    }
    if cfg!(windows) {
        return "自动下载并静默安装 Docker Desktop：自动限制虚拟化内存占用、跳过英文欢迎向导、\
                默认安装到空间充裕的非系统盘；需要管理员权限时会弹一次 Windows 系统授权框。"
            .to_string();
    }
    let dir = crate::redact::mask_home(&f.runtime_dir);
    if f.components == 0 {
        return format!(
            "装一套只放在 {dir} 里的内置运行时；需要管理员权限的那一步会弹系统自己的授权框，\
             密码由系统收、启动器看不存。"
        );
    }
    if f.missing_components.is_empty() {
        return format!(
            "内置运行时的 {} 个组件都已经下好并按清单校验过，直接起虚拟机就行；\
             不写系统目录、不弹管理员密码框。",
            f.components
        );
    }
    format!(
        "装一套只放在 {dir} 里的内置运行时：清单里这台机器共 {} 个组件，现在还缺 {} 个、合计 {}，\
         每个文件按清单里的 sha256/sha512 校验；不写系统目录、不弹管理员密码框，设置里可以一键卸载。",
        f.components,
        f.missing_components.len(),
        crate::assist::probe::human_bytes(f.missing_bytes)
    )
}

/// 内置路线失败过的标记文件。**只在启动器自己的运行时目录里**。
fn builtin_failed_marker() -> std::path::PathBuf {
    crate::paths::runtime_dir().join(".install-failed")
}

/// 内置路线这次失败了，留个标记：`install_runtime_system` 只有看到它才允许规划。
pub fn mark_builtin_failed(reason: &str) {
    let p = builtin_failed_marker();
    if let Some(d) = p.parent() {
        let _ = std::fs::create_dir_all(d);
    }
    let _ = std::fs::write(&p, reason);
}

/// 内置路线成功（或用户重新选了内置路线）之后清掉标记。
pub fn clear_builtin_failed() {
    let _ = std::fs::remove_file(builtin_failed_marker());
}

/// 内置路线在这台机器上失败过吗。**提权路线的前置条件。**
pub fn builtin_failed_before() -> bool {
    builtin_failed_marker().is_file()
}

/// 等 docker 后台服务真的起来。**这是每条路线唯一的成功判据。**
pub fn wait_daemon(max: Duration, say: &mut dyn FnMut(&str)) -> bool {
    let t0 = Instant::now();
    let mut said = false;
    loop {
        super::which::invalidate();
        super::env::invalidate();
        if super::docker::detect().daemon_running {
            return true;
        }
        if t0.elapsed() >= max {
            return false;
        }
        if !said && t0.elapsed() > Duration::from_secs(10) {
            said = true;
            say("已经装好了，正在等 Docker 后台服务就绪（通常十几秒到一分钟）");
        }
        std::thread::sleep(Duration::from_secs(2));
    }
}

/// 跑完一条路线（装 + 起 + 等就绪）。
fn run_route(route: Route, p: &mut builtin::Progress) -> AppResult<String> {
    match route {
        Route::Builtin => {
            // ① **先核一遍已经躺在本机的那几个文件**（I9 的 P0-1）。
            //    用户 Mac 上就是这种机器：0.1.7 装过一半，文件都在，
            //    但谁也没问过它们内容对不对。对不上的删掉，下一句就会重下
            for line in builtin::drop_broken_items() {
                (p.say)(&line);
            }
            if builtin::needs_download() {
                builtin::install(p)?;
            }
            // ② 起。起不来而且看得出有残骸 —— **清掉那台虚拟机再起一次**，
            //    清的范围只在 `~/.hunter/runtime` 里（`builtin::repair` 里逐个过守卫）
            let started = match builtin::start(p) {
                Ok(s) => s,
                Err(first) if builtin::has_residue() => {
                    (p.say)(&format!(
                        "虚拟机没起来（{}）。看样子上次装到一半留下了残骸，清掉重建一次",
                        first.msg
                    ));
                    builtin::repair(p)?;
                    if builtin::needs_download() {
                        builtin::install(p)?;
                    }
                    builtin::start(p).map_err(|second| {
                        AppError::new(
                            second.code,
                            format!(
                                "清掉残骸重建之后还是起不来。第一次：{}；重建后：{}",
                                first.msg, second.msg
                            ),
                        )
                    })?
                }
                Err(e) => return Err(e),
            };
            // 装好之后把 docker 路径钉进设置：下次开启动器不用再探一遍
            pin_docker_path();
            if !wait_daemon(Duration::from_secs(180), p.say) {
                return Err(AppError::new(
                    Code::DaemonDown,
                    "虚拟机起来了，但 180 秒内 docker 还是连不上它的后台服务。".to_string(),
                ));
            }
            Ok(started)
        }
        Route::OrbStack => {
            let msg = super::orbstack::install(p.say, p.cancel)?;
            (p.say)(&msg);
            // I8：**装完由启动器自己打开它**，不再把这一步丢给用户
            (p.say)(super::orbstack::FIRST_RUN_NOTE);
            super::orbstack::open_app(p.say)?;
            pin_docker_path();
            if !wait_daemon(Duration::from_secs(300), p.say) {
                return Err(AppError::new(
                    Code::DaemonDown,
                    "OrbStack 已经装好并打开了，但 5 分钟内 docker 还是连不上后台服务\
                     （它自己的窗口可能还等着你点一下默认选项）。"
                        .to_string(),
                ));
            }
            Ok("OrbStack 已经装好、打开，docker 可以用了".to_string())
        }
        Route::Homebrew => {
            let brewed = super::brew::install_homebrew(p.say, p.cancel)?;
            (p.say)(&brewed);
            let msg = super::brew::install_orbstack_cask(p.say)?;
            (p.say)(&msg);
            (p.say)(super::orbstack::FIRST_RUN_NOTE);
            super::orbstack::open_app(p.say)?;
            pin_docker_path();
            if !wait_daemon(Duration::from_secs(300), p.say) {
                return Err(AppError::new(
                    Code::DaemonDown,
                    "OrbStack 已经用 Homebrew 装好并打开了，但 5 分钟内 docker 还是连不上后台服务。"
                        .to_string(),
                ));
            }
            Ok("已经用 Homebrew 装好 OrbStack，docker 可以用了".to_string())
        }
        Route::WinDockerDesktop => {
            let msg = super::win_install::install(p)?;
            pin_docker_path();
            Ok(msg)
        }
    }
}

/// 把探到的 docker 路径写进设置（成功之后做，失败了不写）。
fn pin_docker_path() {
    super::which::invalidate();
    super::env::invalidate();
    let found = builtin::docker_bin()
        .map(|p| p.to_string_lossy().into_owned())
        .or_else(|| super::which::docker_probe().resolved);
    let Some(path) = found else { return };
    let mut cfg = crate::config::LauncherConfig::load();
    if cfg.runtime.docker_path == path {
        return;
    }
    cfg.runtime.docker_path = path;
    if let Err(e) = cfg.save() {
        crate::lwarn!("把 docker 路径写进设置失败：{}", e.msg);
    }
    super::which::invalidate();
    super::env::invalidate();
}

/// 一次兜底链的结果。
#[derive(Debug)]
pub struct Outcome {
    /// 最后是哪条路成的
    pub route: Route,
    /// 给人看的那一句
    pub message: String,
    /// 前面失败过的路线与原话（**如实留着**，报告与诊断包要用）
    pub failed: Vec<(Route, String)>,
}

/// 装内置运行时并起来。**只跑内置路线；失败就停**，提权路线不在这里偷偷接着跑。
pub fn install_docker(p: &mut builtin::Progress) -> AppResult<Outcome> {
    // ① 先问本机已有的：有在跑的就一个字节都不下
    match builtin::decide() {
        builtin::Decision::AlreadyRunning(who) => {
            clear_builtin_failed();
            return Ok(Outcome {
                route: Route::Builtin,
                message: format!("{who} 正在运行，一个字节都不用下。"),
                failed: Vec::new(),
            });
        }
        builtin::Decision::StartExisting(app) => {
            // 装了没起：先把它点起来，这比再装一套快得多
            (p.say)(&format!(
                "这台电脑上已经装了 {}，只是没启动 —— 先替你把它打开",
                crate::assist::actions::runtime_label(&app)
            ));
            match crate::assist::actions::execute_as(
                &crate::assist::actions::Call::with("start_runtime", "app", &app),
                crate::assist::guard::Mode::Auto,
                true,
                crate::assist::guard::Proposer::Orchestrator,
            ) {
                Ok(_) => {
                    if wait_daemon(Duration::from_secs(180), p.say) {
                        clear_builtin_failed();
                        return Ok(Outcome {
                            route: Route::Builtin,
                            message: format!(
                                "{} 已经打开，docker 可以用了",
                                crate::assist::actions::runtime_label(&app)
                            ),
                            failed: Vec::new(),
                        });
                    }
                    (p.say)("它没能在 3 分钟内就绪，改走装一套新的那条路");
                }
                Err(e) => (p.say)(&format!("打开它没成功（{}），改走装一套新的那条路", e.msg)),
            }
        }
        _ => {}
    }

    let list = routes();
    if list.is_empty() {
        // I18 · P0-2：这句话现在跟着「装没装」走 —— 走到这里的不一定都是「没装」
        // （Windows 上装了没在跑也会落到这，因为那边 routes() 是有意留空的）
        return Err(AppError::new(
            Code::NotImplemented,
            platform_cannot_install(&super::docker::detect()),
        ));
    }
    match run_chain(list, p) {
        Ok(out) => {
            clear_builtin_failed();
            Ok(out)
        }
        Err(ChainEnd::Cancelled) => Err(AppError::new(Code::Unknown, "安装被取消了。".to_string())),
        Err(ChainEnd::AllFailed(failed)) => {
            let detail = failure_detail(&failed);
            // **内置路线失败就停**：提权路线不在这里偷偷接着跑，
            // 它要不要走由 `install_runtime_system` 单独决定。
            mark_builtin_failed(&detail);
            Err(AppError::new(
                Code::DockerMissing,
                format!("内置的容器运行时没能装起来：\n{detail}"),
            ))
        }
    }
}

/// 走需要管理员权限的那两条路（OrbStack / Homebrew）。
///
/// **只有内置路线失败过才允许进来**；成功之后清掉失败标记。
pub fn install_system_docker(p: &mut builtin::Progress) -> AppResult<Outcome> {
    if !builtin_failed_before() {
        return Err(AppError::new(
            Code::NotImplemented,
            "内置运行时那条路还没试过、或者已经装好了 —— 需要系统提权的安装方式不先跑。"
                .to_string(),
        ));
    }
    let list = system_routes();
    if list.is_empty() {
        return Err(AppError::new(
            Code::NotImplemented,
            "这个平台上没有可用的系统级安装路线。".to_string(),
        ));
    }
    match run_chain(list, p) {
        Ok(out) => {
            clear_builtin_failed();
            Ok(out)
        }
        Err(ChainEnd::Cancelled) => Err(AppError::new(Code::Unknown, "安装被取消了。".to_string())),
        Err(ChainEnd::AllFailed(failed)) => {
            let detail = failure_detail(&failed);
            Err(AppError::new(
                Code::DockerMissing,
                format!("需要系统提权的安装方式也没能装起来：\n{detail}"),
            ))
        }
    }
}

/// 一条链跑完的两种失败。取消不算「这条路失败」，所以不写标记。
enum ChainEnd {
    Cancelled,
    AllFailed(Vec<(Route, String)>),
}

/// 依次跑一条链，**前一条失败才走下一条**。成功立即返回。
fn run_chain(list: Vec<Route>, p: &mut builtin::Progress) -> Result<Outcome, ChainEnd> {
    let mut failed: Vec<(Route, String)> = Vec::new();
    let total = list.len();
    for (i, route) in list.into_iter().enumerate() {
        if (p.cancel)() {
            return Err(ChainEnd::Cancelled);
        }
        // 每条路线的**开始**都要在日志与事件流里留一条（0.1.28）：
        // 0.1.27 的失败现场里，三条路一条都没跑，用户只看到一句
        // 「三条路都没能装起来」—— 事后连「到底跑没跑」都查不出来。
        crate::linfo!(
            "装容器运行时：第 {}/{} 条路「{}」开始",
            i + 1,
            total,
            route.label()
        );
        (p.say)(&route.intro());
        let level = route_level(route);
        crate::assist::guard::audit(
            "install_runtime_route",
            &std::collections::BTreeMap::from([("route".to_string(), route.as_str().to_string())]),
            crate::assist::guard::Proposer::Orchestrator,
            Some(level),
            "开始这条路线",
        );
        let t0 = Instant::now();
        match run_route(route, p) {
            Ok(message) => {
                // 结束也要有一条 —— 成功的那条路线同样要能事后复盘
                crate::linfo!(
                    "装容器运行时：第 {}/{} 条路「{}」成功（{} 秒）：{}",
                    i + 1,
                    total,
                    route.label(),
                    t0.elapsed().as_secs(),
                    message
                );
                (p.say)(&format!(
                    "第 {}/{} 条路「{}」成功了：{}",
                    i + 1,
                    total,
                    route.label(),
                    message
                ));
                crate::assist::guard::audit(
                    "install_runtime_route",
                    &std::collections::BTreeMap::from([(
                        "route".to_string(),
                        route.as_str().to_string(),
                    )]),
                    crate::assist::guard::Proposer::Orchestrator,
                    Some(level),
                    &format!("成功：{message}"),
                );
                return Ok(Outcome {
                    route,
                    message,
                    failed,
                });
            }
            Err(e) => {
                crate::lwarn!(
                    "装容器运行时：第 {}/{} 条路「{}」失败（{} 秒）：{}",
                    i + 1,
                    total,
                    route.label(),
                    t0.elapsed().as_secs(),
                    e.msg
                );
                (p.say)(&format!(
                    "第 {}/{} 条路「{}」没走通（{} 秒）：{}",
                    i + 1,
                    total,
                    route.label(),
                    t0.elapsed().as_secs(),
                    e.msg
                ));
                crate::assist::guard::audit(
                    "install_runtime_route",
                    &std::collections::BTreeMap::from([(
                        "route".to_string(),
                        route.as_str().to_string(),
                    )]),
                    crate::assist::guard::Proposer::Orchestrator,
                    Some(level),
                    &format!("失败：{}", e.msg),
                );
                failed.push((route, e.msg));
            }
        }
    }
    Err(ChainEnd::AllFailed(failed))
}

/// 审计里这条路线按哪一级记：内置是 `Safe`，提权两条是 `Elevated`。
fn route_level(route: Route) -> crate::assist::guard::Level {
    match route {
        Route::Builtin | Route::WinDockerDesktop => crate::assist::guard::Level::Safe,
        Route::OrbStack | Route::Homebrew => crate::assist::guard::Level::Elevated,
    }
}

/// 失败路线的原话，一条一行。**这份文字会进诊断包。**
fn failure_detail(failed: &[(Route, String)]) -> String {
    failed
        .iter()
        .map(|(r, e)| format!("{}：{e}", r.label()))
        .collect::<Vec<_>>()
        .join("\n")
}

/// 这个平台上，启动器还不能替用户**装** Docker 时，那一句**如实**的说明。
///
/// ## I18 · P0-2：按「装没装」两态分开说
///
/// 原来 Windows 那一条无论什么情况都写「**装好 Docker Desktop 之后**回来点一次
/// 『重新检测』」。对一个**早就装好、只是引擎没在跑**的人是错的 ——
/// 客户 2026-09-29 那台机器（`installed=true daemon=false`）正是这一档，
/// 照这句话做他会去重装一遍，装完发现还是起不来。
///
/// 所以先看 [`crate::runtime::docker::DockerInfo`] 的两态（它的 `error_code()`
/// 早就在分 `DockerMissing` 与 `DaemonDown` 了，这里只是把它往出口透）：
///
/// | 状态 | 说的是什么 |
/// |---|---|
/// | 装了、没在跑 | 点「启动运行时」把**已经装好的**那一份拉起来（P0-1 起它真的拉得动） |
/// | 装了、在跑 | 那是版本不满足，不是「装没装」的问题，别叫人家去装 |
/// | 没装 | 这个平台能不能替你装、要走什么路 |
///
/// **「装」与「拉起」是两件事**：这个函数只讲这个平台能不能替你装 ——
/// 那条链路要管理员、要重启，本轮明确不做；能拉起的那一格走 P0-1。
pub fn platform_cannot_install(d: &super::docker::DockerInfo) -> String {
    platform_cannot_install_on(crate::runtime::OS, d.installed, d.daemon_running)
}

/// [`platform_cannot_install`] 的**纯函数**实现 —— 平台与状态都是参数，三平台都测得到。
fn platform_cannot_install_on(
    os: crate::runtime::Os,
    installed: bool,
    daemon_running: bool,
) -> String {
    if installed && !daemon_running {
        return if os == crate::runtime::Os::Windows {
            "这台电脑上的 Docker Desktop 装着，只是引擎没在跑 —— 点「启动运行时」，\
             启动器会替你把它拉起来（冷启动通常要半分钟到一分钟）。"
                .to_string()
        } else {
            "Docker 装着，只是后台服务没在跑 —— 点「启动运行时」，启动器会替你把它拉起来。"
                .to_string()
        };
    }
    if installed {
        // 装了、也在跑，那不满足的只可能是版本或 WSL。**别把话说成「去装一个」**
        return "Docker 装着、也在跑，只是版本不满足要求 —— 上面那一行的原话说明了差在哪。"
            .to_string();
    }
    match os {
        crate::runtime::Os::Linux => "这台机器是 Linux：装 Docker 要改系统服务、要管理员权限，\
             启动器这一版还没有做这条链路。你可以先用系统自带的包管理器装好 Docker，\
             再回来点一次「重新检测」；启动器会自己接着往下装。"
            .to_string(),
        crate::runtime::Os::Windows => {
            "这台电脑上还没有装 Docker Desktop。装它要 WSL2 与管理员权限、\
             装完要重启一次电脑，启动器这一版还没有做这条链路。\
             装好之后回来点一次「重新检测」，启动器会自己接着往下装。"
                .to_string()
        }
        crate::runtime::Os::Mac => "这个平台上启动器还不能替你装 Docker。".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 0.1.29：内置链与提权链分开，`install_runtime` 只跑内置那一条。
    #[test]
    fn 内置链与提权链分开了() {
        if cfg!(target_os = "macos") {
            assert_eq!(routes(), vec![Route::Builtin]);
            assert_eq!(system_routes(), vec![Route::OrbStack, Route::Homebrew]);
        } else if cfg!(windows) {
            assert_eq!(routes(), vec![Route::WinDockerDesktop]);
            assert!(system_routes().is_empty());
        } else {
            assert!(routes().is_empty(), "Linux 平台上如实返回空");
            assert!(system_routes().is_empty());
        }
    }

    /// 清单事实的组件数与体积必须等于 manifest 的真实计算（不是另算一套）。
    #[test]
    fn 安装事实的数字来自清单() {
        // 和 probe 里同一条断言：两次读磁盘之间不能被并行测试换掉 `HUNTER_HOME`。
        let _h = crate::paths::test_home("chain-install-facts");
        let f = builtin_install_facts();
        let items = crate::runtime::manifest::for_host();
        let missing = builtin::missing_items();
        assert_eq!(f.components, items.len());
        assert_eq!(f.missing_components.len(), missing.len());
        assert_eq!(
            f.missing_bytes,
            crate::runtime::manifest::total_bytes(&missing)
        );
        assert_eq!(f.total_bytes, crate::runtime::manifest::total_bytes(&items));
        let text = describe_builtin_install(&f);
        if f.components > 0 && !f.missing_components.is_empty() {
            assert!(
                text.contains(&f.components.to_string()),
                "计划文案里的组件数要和清单一致：{text}"
            );
            assert!(
                text.contains(&crate::assist::probe::human_bytes(f.missing_bytes)),
                "计划文案里的下载量要和清单一致：{text}"
            );
        }
        // 绝对化措辞不许再出现
        for bad in ["OrbStack", "Homebrew", "不改系统任何地方"] {
            assert!(!text.contains(bad), "内置路线文案里出现了「{bad}」：{text}");
        }
    }

    /// 内置路线没失败过时，提权路线一步都不许跑。
    #[test]
    fn 内置没失败时不许跑提权路线() {
        let _h = crate::paths::test_home("chain-no-system-before-builtin");
        clear_builtin_failed();
        assert!(!builtin_failed_before());
        let mut say = |_: &str| {};
        let mut nb = |_: u64, _: u64| {};
        let no_cancel = || false;
        let mut pr = builtin::Progress {
            say: &mut say,
            bytes: &mut nb,
            cancel: &no_cancel,
        };
        let e = install_system_docker(&mut pr).expect_err("没试过内置路线就不该走提权");
        assert!(e.msg.contains("内置运行时"), "{}", e.msg);
    }

    /// 失败标记只写在启动器自己的运行时目录里，可清掉。
    #[test]
    fn 失败标记可写可清() {
        let _h = crate::paths::test_home("chain-marker");
        mark_builtin_failed("内置运行时：下载超时");
        assert!(builtin_failed_before());
        clear_builtin_failed();
        assert!(!builtin_failed_before());
    }

    /// 每条路线开始前那句话里**必须有「要下多少」或者「要不要密码」**，
    /// 不能只说「正在安装」。
    #[test]
    fn 每条路线都先说人话() {
        for r in [
            Route::Builtin,
            Route::OrbStack,
            Route::Homebrew,
            Route::WinDockerDesktop,
        ] {
            let s = r.intro();
            assert!(!s.is_empty());
            assert!(
                s.contains("MB")
                    || s.contains("下好了")
                    || s.contains("密码")
                    || s.contains("正在装"),
                "{}：{s}",
                r.label()
            );
        }
        // 要密码那条必须**先说清楚为什么**
        let h = Route::Homebrew.intro();
        assert!(h.contains("密码框"), "{h}");
        assert!(h.contains("启动器看不到也不会保存"), "{h}");
        let w = Route::WinDockerDesktop.intro();
        assert!(w.contains("启动器看不到也不会保存"), "{w}");
    }

    /// I18 · P0-2：`platform_cannot_install` 的三种状态 × 三个平台**都要过这一条**。
    ///
    /// 原来它只有两种取值（按平台分），所以「装了没在跑」那一档根本测不到 ——
    /// 而那一档恰恰是把话说错的那一档。
    fn 三平台() -> [crate::runtime::Os; 3] {
        [
            crate::runtime::Os::Mac,
            crate::runtime::Os::Windows,
            crate::runtime::Os::Linux,
        ]
    }

    /// 平台不支持时那句话里**不许**出现「请你在终端里执行」这类引导
    /// （I8 第〇节：界面上永远不出现这种话），也不许再把活儿推回给用户。
    #[test]
    fn 平台不支持时不叫用户去敲命令() {
        for os in 三平台() {
            for (installed, daemon) in [(false, false), (true, false), (true, true)] {
                let s = platform_cannot_install_on(os, installed, daemon);
                for bad in [
                    "终端",
                    "命令行",
                    "复制",
                    "sudo",
                    "apt-get",
                    "curl",
                    "请手动启动",
                ] {
                    assert!(
                        !s.contains(bad),
                        "{os:?} installed={installed} daemon={daemon} 里不该出现「{bad}」：{s}"
                    );
                }
            }
        }
    }

    /// **A2-1**：`installed=false` 时**不许**出现「装着」这类措辞 ——
    /// 那会让一个真没装的人以为自己装过（0.1.16 的日志里就有这种自相矛盾）。
    #[test]
    fn 没装时不说装着() {
        for os in 三平台() {
            let s = platform_cannot_install_on(os, false, false);
            assert!(!s.contains("装着"), "{os:?}：{s}");
        }
    }

    /// **A2-2**：`installed=true, daemon=false` 时**不许**再把「装好…之后」这套话摆出来。
    ///
    /// 客户 2026-09-29 那台（HL-853ZUM，`installed=true daemon=false`）就是这一档：
    /// 照原来那句「装好 Docker Desktop 之后回来点一次『重新检测』」做，
    /// 他会去重装一遍，装完发现还是起不来。
    #[test]
    fn 装了没在跑时不说去装() {
        for os in [crate::runtime::Os::Windows, crate::runtime::Os::Linux] {
            let s = platform_cannot_install_on(os, true, false);
            assert!(!s.contains("装好"), "{os:?}：{s}");
            assert!(!s.contains("还没有装"), "{os:?}：{s}");
            // 出路得说出来：那个按钮是真的能把已经装好的那份拉起来的（P0-1）
            assert!(s.contains("启动运行时"), "{os:?} 该指向那个按钮：{s}");
        }
        // Windows 那一条还要说到点子上：是 Docker Desktop、是「引擎」没在跑
        let w = platform_cannot_install_on(crate::runtime::Os::Windows, true, false);
        assert!(w.contains("Docker Desktop") && w.contains("引擎"), "{w}");
        // Linux 那一条不点名 Docker Desktop（那边根本没有这个东西）
        let l = platform_cannot_install_on(crate::runtime::Os::Linux, true, false);
        assert!(!l.contains("Docker Desktop"), "{l}");
    }

    /// 装了、也在跑 —— 那不满足的只可能是版本，**别叫人家去装一遍**。
    #[test]
    fn 装着也在跑时不叫去装() {
        let s = platform_cannot_install_on(crate::runtime::Os::Windows, true, true);
        assert!(!s.contains("还没有装"), "{s}");
        assert!(!s.contains("启动运行时"), "{s}");
        assert!(s.contains("版本"), "{s}");
    }

    /// 检测结果里的两态怎么映射到文案上（`error_code()` 早就在分 `DockerMissing`
    /// 与 `DaemonDown`，这里只是把它往出口透）。
    #[test]
    fn 检测结果决定说的是哪一态() {
        let mk = |i: bool, d: bool| {
            let mut info = crate::runtime::docker::DockerInfo::empty();
            info.installed = i;
            info.daemon_running = d;
            info
        };
        // 两态说的话**必须不一样** —— 合成一句就是把用户往错的方向引
        assert_ne!(
            platform_cannot_install(&mk(false, false)),
            platform_cannot_install(&mk(true, false))
        );
        // 装了没在跑那一档，出路是那个按钮；没装那一档不提它（按不到）
        assert!(platform_cannot_install(&mk(true, false)).contains("启动运行时"));
        assert!(!platform_cannot_install(&mk(false, false)).contains("启动运行时"));
    }
}
