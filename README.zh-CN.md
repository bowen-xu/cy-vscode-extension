> **语言 / Language**: [English](README.md) · **简体中文**

<p align="center">
  <img src="images/cy-lang-logo.png" alt="Cy VS Code 插件" width="96" />
</p>

# Cy VS Code 插件

[Cy 编程语言](https://github.com/bowen-xu/cy-lang) 的官方 Visual Studio Code 扩展。

## 特性

- **与编译器同步的语法高亮**：TextMate 语法规则直接从 `cyc/grammar/definition/Cy.g4` 自动生成。
- **语言服务器集成（`cy-lang-server`）**：支持诊断、语义高亮、悬停提示、跳转定义、查找引用、文档大纲、代码补全与签名帮助。
- **源码级调试（`cy-lang-dap`）**：编辑器右上角 Run/Debug 按钮、零配置 `F5` 启动、集成终端 I/O、干净的 `Locals`/`Globals` 变量树、Cy 异常断点以及行内变量值显示。
- **调试构建反馈**：`F5` 编译程序期间，状态栏显示随编译阶段变化、可取消的进度指示；程序自上次构建以来没有变化时，进度指示报告已是最新，调试器无需重新编译即可启动。构建失败时，错误弹窗显示第一条错误，Debug Console 自动打开并把每条编译错误列为跳转到对应源码行的链接。

## 本地打包与安装

> [!NOTE]
> 由于 Cy 仍处于早期发展阶段，本扩展**尚未上架 VS Code 官方插件市场**。

有兴趣的开发者可以自行在本地构建、打包并安装：

```bash
npm install
npm run build
npx @vscode/vsce package
code --install-extension cy-vscode-extension-*.vsix
```

安装完成后，确保已在 Cy 使用的 Python 3.14 环境中安装了 `cy-lang-server` 与 `cy-lang-dap`（在 `cy-lang` 根目录执行 `pip install -e ./lsp -e ./dap`），然后在 VS Code 用户配置 `settings.json` 中加入以下设置，即可在任意目录使用 Cy 语法高亮、LSP 与 `F5` 调试：

```json
{
  "cy.pythonPath": "/path/to/your/cylang/bin/python",
  "cy.compilerRoot": "/path/to/cy-lang",
  "cy.lldbDapPath": "/path/to/llvm/bin/lldb-dap"
}
```

你也可以直接在 VS Code 中打开本目录并按 `F5` 启动扩展调试宿主。

## 配置项

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `cy.pythonPath` | `"python"` | 已安装 Cy 依赖的 Python 3.14 解释器路径。 |
| `cy.compilerRoot` | `""` | 可选，显式指定 `cy-lang` 仓库根目录路径。 |
| `cy.lldbDapPath` | `""` | 可选，显式指定 LLVM `lldb-dap` 可执行文件路径。 |
| `cy.debug.showInlineValues` | `true` | 单步调试时在编辑器行内显示变量值。 |
| `cy.analysis.typeflowDiagnostics` | `false` | 保存时运行可选的 TypeFlow 静态检查。 |

## 开发与测试

```bash
npm install
npm run generate:syntax
npm run typecheck
npm run build
npm test
```

检查生成的 TextMate 语法是否与 `Cy.g4` 保持一致：

```bash
npm run check:syntax
```

## 开源许可

本项目采用 [MIT License](LICENSE) 开源。
