> **Language**: **English** · [简体中文](README.zh-CN.md)

<p align="center">
  <img src="images/cy-lang-logo.png" alt="Cy VS Code Extension" width="96" />
</p>

# Cy VS Code Extension

Official Visual Studio Code extension for the [Cy programming language](https://github.com/bowen-xu/cy-lang).

## Features

- **Grammar-Synced Syntax Highlighting**: TextMate grammar generated directly from `cyc/grammar/definition/Cy.g4` so highlighting stays in sync with the compiler.
- **Language Server Integration (`cy-lang-server`)**: Diagnostics, semantic tokens, hover, go-to-definition, references, document symbols, completion, and signature help.
- **Source-Level Debugging (`cy-lang-dap`)**: Editor title Run/Debug buttons, zero-config `F5` launch, integrated terminal I/O, clean `Locals`/`Globals` trees, Cy exception breakpoints, and inline variable values.
- **Debug Build Feedback**: While `F5` compiles the program, the status bar shows a cancellable progress indicator that follows the compiler stages; when the program has not changed since the last build, the indicator reports that it is already up to date and the debugger starts without recompiling. If the build fails, the error popup shows the first error and the Debug Console opens with every compile error as a link to its source line.

## Installation (Local Package)

> [!NOTE]
> Because Cy is still under active development, this extension is **not yet published to the official VS Code Marketplace**.

Interested developers can package and install it locally:

```bash
npm install
npm run build
npx @vscode/vsce package
code --install-extension cy-vscode-extension-*.vsix
```

After installing, make sure `cy-lang-server` and `cy-lang-dap` are installed in your Cy Python 3.14 environment (`pip install -e ./lsp -e ./dap` from the `cy-lang` root), then add the following to your VS Code `settings.json` so the extension works in any folder:

```json
{
  "cy.pythonPath": "/path/to/your/cylang/bin/python",
  "cy.compilerRoot": "/path/to/cy-lang",
  "cy.lldbDapPath": "/path/to/llvm/bin/lldb-dap"
}
```

You can also open this directory in VS Code and press `F5` to launch an Extension Development Host.

## Configuration

| Setting | Default | Description |
| --- | --- | --- |
| `cy.pythonPath` | `"python"` | Path to the Python 3.14 interpreter with Cy dependencies installed. |
| `cy.compilerRoot` | `""` | Optional explicit path to the `cy-lang` repository root. |
| `cy.lldbDapPath` | `""` | Optional explicit path to the LLVM `lldb-dap` executable. |
| `cy.debug.showInlineValues` | `true` | Show inline variable values in the editor while stepping. |
| `cy.analysis.typeflowDiagnostics` | `false` | Run optional TypeFlow static checks on save. |

## Development

```bash
npm install
npm run generate:syntax
npm run typecheck
npm run build
npm test
```

To verify that the generated TextMate grammar is up to date with `Cy.g4`:

```bash
npm run check:syntax
```

## License

Licensed under the [MIT License](LICENSE).
