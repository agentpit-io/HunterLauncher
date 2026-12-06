//! 「替我把 Docker 装好」这一下（0.1.29）。
//!
//! 错误页第一屏上的主按钮走这里：**计划 + 执行的都是内置路线，
//! 全程不经过模型、不花任何 token**。点按钮就是用户确认。
//!
//! 三道门一道不少：动作表校验（[`actions::plan`]）、授权级别闸
//! （[`actions::ensure_granted`]）、审计。只是不经过诊断员 / 复核员那两层 ——
//! 那条内置路线全程用户态、只写启动器自己的运行时目录，没有必要先问模型。
//!
//! 过程流仍然推在 `assist://event` 上：界面一边装一边显示真实进度，
//! 装完由命令层调 `maybe_resume_install` 接着装 Hunter。

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Instant;

use crate::assist::actions::{self, Call};
use crate::assist::events::{Bus, EventDraft, Kind, Status};
use crate::assist::guard::{self, Proposer};
use crate::err::AppResult;

/// 执行「装内置运行时」。返回成功那一句人话（失败时错误里带着每条路线的原话）。
pub fn install_builtin_runtime(bus: &Arc<Bus>, cancel: Arc<AtomicBool>) -> AppResult<String> {
    install_builtin_runtime_with(
        bus,
        cancel,
        actions::plan,
        crate::runtime::chain::install_docker,
    )
}

/// 可注入「计划器 + 执行体」的版本 —— 单测用假的二者证明这条路
/// **不需要模型 / 不需要 key**，也不受测试机平台限制。
pub fn install_builtin_runtime_with<P, F>(
    bus: &Arc<Bus>,
    cancel: Arc<AtomicBool>,
    plan_fn: P,
    run: F,
) -> AppResult<String>
where
    P: FnOnce(&Call) -> AppResult<actions::Plan>,
    F: FnOnce(&mut crate::runtime::builtin::Progress) -> AppResult<crate::runtime::chain::Outcome>,
{
    let call = Call::new("install_runtime");
    let plan = match plan_fn(&call) {
        Ok(p) => p,
        Err(e) => {
            guard::audit(
                &call.id,
                &call.args,
                Proposer::User,
                None,
                &format!("拒绝：{}", e.msg),
            );
            return Err(e);
        }
    };
    if let Err(e) = actions::ensure_granted(&call) {
        guard::audit(
            &call.id,
            &call.args,
            Proposer::User,
            Some(plan.level),
            &format!("拒绝：{}", e.msg),
        );
        return Err(e);
    }
    guard::audit(
        &call.id,
        &call.args,
        Proposer::User,
        Some(plan.level),
        "开始执行（用户点了「替我把 Docker 装好」）",
    );

    let head = bus.emit(
        EventDraft::new(Kind::Action, "正在替你把 Docker 装好")
            .status(Status::Running)
            .detail("装的是内置运行时：不要管理员密码，只写启动器自己的运行时目录"),
    );
    let t0 = Instant::now();

    let b2 = bus.clone();
    let mut say = |line: &str| {
        b2.emit(
            EventDraft::new(Kind::Action, line)
                .under(head)
                .status(Status::Ok),
        );
    };
    let b3 = bus.clone();
    let mut last = 0u64;
    let mut bytes = move |got: u64, total: u64| {
        // 每 4 MB 更新一行，避免一秒刷几十条
        if got < last + 4 * 1024 * 1024 && got < total {
            return;
        }
        last = got;
        let pct = got
            .checked_mul(100)
            .and_then(|x| x.checked_div(total))
            .unwrap_or(0);
        b3.finish(
            head,
            Status::Running,
            &format!(
                "{pct}% · 已下载 {} / {}",
                crate::assist::probe::human_bytes(got),
                crate::assist::probe::human_bytes(total)
            ),
            None,
        );
    };
    let cancel = {
        let c = cancel.clone();
        move || c.load(Ordering::Relaxed)
    };
    let mut pr = crate::runtime::builtin::Progress {
        say: &mut say,
        bytes: &mut bytes,
        cancel: &cancel,
    };

    let r = run(&mut pr);
    match &r {
        Ok(out) => {
            let msg = format!("{}（走的是「{}」）", out.message, out.route.label());
            bus.finish(
                head,
                Status::Ok,
                &msg,
                Some(t0.elapsed().as_millis() as u64),
            );
            guard::audit(
                &call.id,
                &call.args,
                Proposer::User,
                Some(plan.level),
                &format!("成功：{}", out.message.lines().next().unwrap_or("")),
            );
            Ok(out.message.clone())
        }
        Err(e) => {
            bus.finish(head, Status::Failed, &e.msg, None);
            guard::audit(
                &call.id,
                &call.args,
                Proposer::User,
                Some(plan.level),
                &format!("失败：{}", e.msg.lines().next().unwrap_or("")),
            );
            Err(e.clone())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::runtime::chain::{Outcome, Route};

    fn fake_ok(_: &mut crate::runtime::builtin::Progress) -> AppResult<Outcome> {
        Ok(Outcome {
            route: Route::Builtin,
            message: "内置运行时已经装好，docker 可以用了".to_string(),
            failed: Vec::new(),
        })
    }

    /// 测试机可能根本没有内置路线（Linux），所以计划这一步也注入。
    fn fake_plan(_: &Call) -> AppResult<actions::Plan> {
        Ok(actions::Plan {
            id: "install_runtime".into(),
            kind: actions::Kind::Mutating,
            level: guard::Level::Safe,
            title: "装一套内置的容器运行时".into(),
            why: "测试".into(),
            argv: Vec::new(),
            summary: Some("测试：只写启动器自己的运行时目录".into()),
            user_only: false,
        })
    }

    /// **只填自带模型、没 hunter key 时，一键安装也不需要模型。**
    ///
    /// 这条路的函数签名里根本没有 key / own model 参数；执行体是注入的假 runner，
    /// 它能跑通就说明中间没有去问模型。授权到出厂默认的二级即可执行。
    #[test]
    fn 没有_hunter_key_时一键装内置运行时也不走模型() {
        let _h = crate::paths::test_home("direct-install-no-key");
        let cfg = crate::config::LauncherConfig::load();
        assert!(cfg.assist.grant_set().at_least(guard::Grant::Local));
        let bus = Arc::new(Bus::new(Box::new(crate::assist::events::Null), false));
        let cancel = Arc::new(AtomicBool::new(false));
        let text = install_builtin_runtime_with(&bus, cancel, fake_plan, fake_ok)
            .expect("没有模型、没有 key 也应该能一键装内置运行时");
        assert!(text.contains("内置运行时"), "{text}");
        let evs = bus.snapshot();
        assert!(
            evs.iter()
                .any(|e| e.title.contains("正在替你把 Docker 装好")),
            "{evs:?}"
        );
        assert!(
            evs.iter().any(|e| e.status == Status::Ok),
            "过程流里要有成功收尾：{evs:?}"
        );
    }

    /// 失败时事件里留着**原话**，界面第一屏只说一句「没装上」。
    #[test]
    fn 失败时事件里留着每条路线的原话() {
        let _h = crate::paths::test_home("direct-install-fail");
        let bus = Arc::new(Bus::new(Box::new(crate::assist::events::Null), false));
        let cancel = Arc::new(AtomicBool::new(false));
        let e = install_builtin_runtime_with(&bus, cancel, fake_plan, |_| {
            Err(crate::err::AppError::new(
                crate::err::Code::DockerMissing,
                "内置的容器运行时没能装起来：\n内置运行时：下载超时".to_string(),
            ))
        })
        .expect_err("runner 失败，这里也应当失败");
        assert!(e.msg.contains("下载超时"), "{}", e.msg);
        let evs = bus.snapshot();
        assert!(
            evs.iter()
                .any(|e| e.status == Status::Failed && e.detail.contains("下载超时")),
            "{evs:?}"
        );
    }
}
