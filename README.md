# Cy VS Code Extension

Official VS Code support for the Cy programming language:

- Zero-drift TextMate lexical syntax highlighting generated directly from `cyc/grammar/definition/Cy.g4`
- Language Server (`cy-lang-server`) integration for diagnostics, semantic tokens, hover, go-to-definition, document symbols, completion, and signature help
- Python-Debugger-like debugging (`cy-lang-dap`) with editor title Run/Debug buttons, zero-config `F5`, integrated terminal I/O, clean `Locals`/`Globals` variable trees, Cy exception breakpoints, and inline variable values

## Development

```bash
npm install
npm run generate:syntax
npm run typecheck
npm run build
```
