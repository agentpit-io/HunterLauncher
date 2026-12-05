#!/usr/bin/env python3
"""预设数据一致性校验（v0.1.26 · 自带第三方大模型）。

两件事：

1. `src/assets/llm-presets.json` 必须与 hunter-community 的
   `data/llm-presets.json` **逐字节一致**。上游是唯一来源，启动器不另写一份
   ——「页面说 A、镜像里是 B」是这类数据最容易出的错。
   上游仓库不在本机时（例如只 checkout 了启动器仓库的 CI），默认打印一句
   「跳过比对」并以 0 退出；加 `--strict` 时视为失败。开发机 / 发布前用
   `HUNTER_COMMUNITY_DIR=/path/to/hunter-community pnpm check:presets` 做严格校验。

2. `src/assets/llm-providers.json` 的结构与必填字段合法；内置额度那张卡的
   地址/模型与上游 `hunter-builtin` 对得上；P0 要求的 8 家服务商都在。

不联网。所有失败都打印人话，方便直接修。
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSET_PRESETS = ROOT / "src" / "assets" / "llm-presets.json"
ASSET_PROVIDERS = ROOT / "src" / "assets" / "llm-providers.json"
ASSET_SHA = ROOT / "src" / "assets" / "llm-presets.sha256"

REQUIRED_PROVIDERS = [
    "deepseek",
    "zhipu",
    "kimi",
    "bailian",
    "volcano",
    "siliconflow",
    "openrouter",
    "aihubmix",
]
ALLOWED_KINDS = {"builtin", "provider", "local", "aggregator", "custom"}
REQUIRED_FIELDS = ("id", "kind", "title", "vendor", "base_url", "requires_api_key")


def fail(msg: str) -> None:
    print(f"✗ {msg}")
    raise SystemExit(1)


def find_upstream() -> Path | None:
    env = os.environ.get("HUNTER_COMMUNITY_DIR", "").strip()
    candidates = [Path(env)] if env else []
    candidates += [ROOT.parent / "hunter-community", ROOT.parent.parent / "hunter-community"]
    for c in candidates:
        if (c / "data" / "llm-presets.json").is_file():
            return c / "data" / "llm-presets.json"
    return None


def check_integrity() -> None:
    """即使本机没有 hunter-community，也要能发现资源文件被悄悄改过。"""
    import hashlib

    if not ASSET_SHA.is_file():
        fail(f"缺 {ASSET_SHA.relative_to(ROOT)}（记录上游文件的 sha256）")
    want = ASSET_SHA.read_text(encoding="utf-8").strip().split()[0]
    got = hashlib.sha256(ASSET_PRESETS.read_bytes()).hexdigest()
    if want != got:
        fail(
            f"{ASSET_PRESETS.relative_to(ROOT)} 的 sha256 与 llm-presets.sha256 不一致。\n"
            f"  记录 {want}\n  实际 {got}\n"
            "  如果确实同步了新上游文件，用 sha256sum 更新 llm-presets.sha256。"
        )
    print("✓ 预设资源 sha256 与记录一致")


def check_upstream(strict: bool) -> None:
    src = find_upstream()
    if src is None:
        msg = (
            "找不到 hunter-community/data/llm-presets.json（可用 HUNTER_COMMUNITY_DIR 指定）。"
            "本次跳过逐字节比对。"
        )
        if strict:
            fail(msg + "（--strict）")
        print(f"⚠ {msg}")
        return
    a = ASSET_PRESETS.read_bytes()
    b = src.read_bytes()
    if a != b:
        fail(
            f"{ASSET_PRESETS.relative_to(ROOT)} 与上游 {src} 不一致。\n"
            f"  启动器资源 {len(a)} 字节 · 上游 {len(b)} 字节。\n"
            "  同步方式：cp <hunter-community>/data/llm-presets.json "
            "src/assets/llm-presets.json"
        )
    print(f"✓ 上游预设逐字节一致（{src}）")


def check_providers() -> None:
    try:
        data = json.loads(ASSET_PROVIDERS.read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        fail(f"{ASSET_PROVIDERS.relative_to(ROOT)} 不是合法 JSON：{e}")
    providers = data.get("providers")
    if not isinstance(providers, list) or not providers:
        fail("llm-providers.json 缺 providers 数组")

    seen: set[str] = set()
    by_id: dict[str, dict] = {}
    for i, p in enumerate(providers):
        if not isinstance(p, dict):
            fail(f"providers[{i}] 不是对象")
        for f in REQUIRED_FIELDS:
            if f not in p:
                fail(f"providers[{i}] 缺字段 {f}")
        pid = p["id"]
        if not isinstance(pid, str) or not pid.strip():
            fail(f"providers[{i}].id 为空")
        if pid in seen:
            fail(f"providers 里 id 重复：{pid}")
        seen.add(pid)
        by_id[pid] = p
        if p["kind"] not in ALLOWED_KINDS:
            fail(f"{pid}.kind={p['kind']!r} 不在 {sorted(ALLOWED_KINDS)} 里")
        base = p["base_url"]
        if p["kind"] in ("aggregator", "custom"):
            if base != "":
                fail(f"{pid} 是 {p['kind']}，base_url 应为空、由用户填")
        elif p["kind"] == "builtin":
            if not base.startswith("https://"):
                fail(f"{pid}.base_url 必须是 https://")
        else:
            if not base.startswith(("https://", "http://")):
                fail(f"{pid}.base_url 必须以 http(s):// 开头")
        if p["kind"] == "local" and p["requires_api_key"]:
            fail(f"{pid} 是本机模型，requires_api_key 应为 false")
        notes = p.get("notes")
        if not isinstance(notes, dict) or not notes.get("zh") or not notes.get("en"):
            fail(f"{pid}.notes 必须同时有 zh 与 en")
        probe = p.get("probe")
        if not isinstance(probe, dict):
            fail(f"{pid}.probe 必须是对象（记录实测状态，不写没测过的数）")

    missing = [x for x in REQUIRED_PROVIDERS if x not in seen]
    if missing:
        fail(f"P0 要求的服务商缺了：{', '.join(missing)}")
    for must in ("hunter-builtin", "ollama", "aggregator", "custom"):
        if must not in by_id:
            fail(f"缺少必备预设卡：{must}")

    # 内置额度那张卡必须与上游 llm-presets.json 的 hunter-builtin 对齐
    upstream = json.loads(ASSET_PRESETS.read_text(encoding="utf-8"))
    builtin = next((x for x in upstream.get("presets", []) if x.get("id") == "hunter-builtin"), None)
    if builtin is None:
        fail("上游 llm-presets.json 里没有 hunter-builtin")
    ours = by_id["hunter-builtin"]
    if ours["base_url"].rstrip("/") != str(builtin.get("base_url", "")).rstrip("/"):
        fail("内置额度的 base_url 与上游 hunter-builtin 不一致")
    if ours.get("model_hint") != builtin.get("model"):
        fail("内置额度的 model_hint 与上游 hunter-builtin 的 model 不一致")
    if ours.get("deep_model") != builtin.get("deep_model"):
        fail("内置额度的 deep_model 与上游 hunter-builtin 不一致")
    print(f"✓ 服务商目录合法（{len(providers)} 张卡，P0 八家齐全，内置额度与上游对齐）")


def main() -> None:
    strict = "--strict" in sys.argv
    if not ASSET_PRESETS.is_file():
        fail(f"缺 {ASSET_PRESETS.relative_to(ROOT)}")
    check_integrity()
    check_upstream(strict)
    check_providers()
    print("✓ 预设校验通过")


if __name__ == "__main__":
    main()
