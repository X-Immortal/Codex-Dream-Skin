# 橘花书房自用版

本仓库的默认分支 `atelier-local` 包含通用修复和橘花书房专属样式。壁纸、配色和可导入的主题 ZIP 在[主题包仓库](https://github.com/X-Immortal/claude-atelier-theme)维护。README 的安装包链接指向[上游发行版](https://github.com/Fei-Away/Codex-Dream-Skin/releases)。

## 样式与构建

| 修改范围 | 源文件 |
| --- | --- |
| 橘花书房深浅主题的花边、侧栏、消息与输入框 | [runtime/atelier.css](../runtime/atelier.css) |
| 主题样式插入位置与消息间距 | [tools/atelier-css.mjs](../tools/atelier-css.mjs) 与 [共享样式](../runtime/dream-skin.css) 中的占位符 |
| 通用表格、工具栏和首页布局 | [runtime/dream-skin.css](../runtime/dream-skin.css) |
| Windows 侧栏拖动、问题卡布局 | [tools/windows-shell.css](../tools/windows-shell.css) |

消息透明度和壁纸遮罩由主题管理器设置。构建时先组合样式，再按平台展开选择器并生成渲染脚本。修改源文件后在仓库根目录运行默认构建并检查两端资源。

```sh
node tools/sync-runtime-assets.mjs
node tools/sync-runtime-assets.mjs --check
node --test tools/atelier-css.test.mjs windows/tests/renderer-inject.test.mjs macos/tests/renderer-inject.test.mjs
node windows/scripts/injector.mjs --check-payload
node macos/scripts/injector.mjs --check-payload
```

对照通用修复时，给生成和检查命令都加上 `--without-atelier`。该选项移除主题装饰并恢复通用消息间距，保留首页原生宽度和其他通用改动。两种构建写入相同的资产目录，提交前重新生成默认版。构建命令只更新仓库文件。

## 同步上游

- `upstream/main` 是 [Fei-Away 的开发主线](https://github.com/Fei-Away/Codex-Dream-Skin)。Fork 的 `main` 只保留上游代码。推送 `main` 前检查[自动发布工作流](../.github/workflows/release.yml)，版本变动可能触发发布。
- 在 `atelier-local` 合入上游更新。对照实际实现和回归用例检查已有补丁，优先采用已覆盖相同场景的上游实现。若生成文件冲突，先解决共享源码和构建工具的冲突，再生成双端资源。
- 提交上游的修复从最新 `upstream/main` 单独开分支。保留开放 PR 的来源分支。合入自用版后，功能已经由上游覆盖的改动可随同步移除。
- 首页输入框采用原生宽度，单独跟踪 [#464](https://github.com/Fei-Away/Codex-Dream-Skin/issues/464)。Windows 问题卡布局取自 [#446](https://github.com/Fei-Away/Codex-Dream-Skin/pull/446) 的窗口规则，升级时分别核对这两个场景。
