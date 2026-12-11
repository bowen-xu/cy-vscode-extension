# Cy VS Code Extension

Official Visual Studio Code extension for the [Cy programming language](https://github.com/bowen-xu/cy-lang).

## Features

- **Zero-Drift Syntax Highlighting**: TextMate grammar generated directly from `cyc/grammar/definition/Cy.g4`.
- **Language Server Integration (`cy-lang-server`)**: Diagnostics, semantic tokens, hover, go-to-definition, references, document symbols, completion, and signature help.
- **Source-Level Debugging (`cy-lang-dap`)**: Editor title Run/Debug buttons, zero-config `F5` launch, integrated terminal I/O, clean `Locals`/`Globals` trees, Cy exception breakpoints, and inline variable values.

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
