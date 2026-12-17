import * as path from 'node:path';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as vscode from 'vscode';
import {
  LanguageClient,
  State,
  type LanguageClientOptions,
  type ServerOptions
} from 'vscode-languageclient/node.js';
import { findCompilerRootFrom, selectToolchainPython } from './toolchainCore.js';

export interface ResolvedToolchainPaths {
  readonly pythonPath: string;
  readonly compilerRoot: string;
  readonly lspSrcRoot: string;
  readonly dapSrcRoot: string;
  readonly lldbDapPath: string | undefined;
  readonly pythonFallbackNote?: string;
}

export function resolveToolchainPaths(extensionPath: string): ResolvedToolchainPaths {
  const config = vscode.workspace.getConfiguration('cy');
  const configuredPython = config.get<string>('pythonPath', '').trim();
  const { pythonPath, fallbackNote } = selectToolchainPython(configuredPython);

  let realExtensionPath = extensionPath;
  try {
    realExtensionPath = fs.realpathSync(extensionPath);
  } catch {
    realExtensionPath = extensionPath;
  }

  const configuredRoot = config.get<string>('compilerRoot', '').trim();
  const activeDocDir = vscode.window.activeTextEditor?.document.uri.fsPath
    ? path.dirname(vscode.window.activeTextEditor.document.uri.fsPath)
    : undefined;
  let workspaceCandidate: string | undefined;
  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    const found = findCompilerRootFrom(folder.uri.fsPath);
    if (found) {
      workspaceCandidate = found;
      break;
    }
  }
  const homeDefaultCandidate = findCompilerRootFrom(path.join(os.homedir(), 'Codes', 'cy-lang'));

  const compilerRoot =
    configuredRoot ||
    findCompilerRootFrom(path.resolve(realExtensionPath, '..')) ||
    findCompilerRootFrom(path.resolve(extensionPath, '..')) ||
    workspaceCandidate ||
    findCompilerRootFrom(activeDocDir) ||
    findCompilerRootFrom(process.env.CY_COMPILER_ROOT) ||
    homeDefaultCandidate ||
    path.resolve(realExtensionPath, '..');

  const lspSrcRoot = path.join(compilerRoot, 'lsp', 'src');
  const dapSrcRoot = path.join(compilerRoot, 'dap', 'src');
  const configuredLldbDap = config.get<string>('lldbDapPath', '').trim();
  const homebrewLldbDapCandidates = [
    '/opt/homebrew/opt/lldb/bin/lldb-dap',
    '/usr/local/opt/lldb/bin/lldb-dap',
    '/opt/homebrew/opt/llvm/bin/lldb-dap',
    '/usr/local/opt/llvm/bin/lldb-dap'
  ];
  const discoveredHomebrewLldbDap = homebrewLldbDapCandidates.find((candidate) =>
    fs.existsSync(candidate)
  );
  const lldbDapPath = configuredLldbDap || discoveredHomebrewLldbDap;

  return {
    pythonPath,
    compilerRoot,
    lspSrcRoot,
    dapSrcRoot,
    lldbDapPath,
    pythonFallbackNote: fallbackNote
  };
}

export function buildPythonPathEnv(paths: ResolvedToolchainPaths): Record<string, string> {
  const entries = [paths.lspSrcRoot, paths.dapSrcRoot, paths.compilerRoot];
  const existing = process.env.PYTHONPATH;
  if (existing) {
    entries.push(existing);
  }
  const cleanEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      cleanEnv[key] = value;
    }
  }
  cleanEnv.PYTHONPATH = entries.join(path.delimiter);
  return cleanEnv;
}

export class CyLspClientManager implements vscode.Disposable {
  private client: LanguageClient | undefined;
  private readonly outputChannel: vscode.OutputChannel;
  private readonly statusBarItem: vscode.StatusBarItem;
  private readonly editorListener: vscode.Disposable;
  private readonly configListener: vscode.Disposable;

  public constructor(private readonly context: vscode.ExtensionContext) {
    this.outputChannel = vscode.window.createOutputChannel('Cy Language Server');
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );
    this.statusBarItem.name = 'Cy Language Server';
    this.statusBarItem.command = 'cy.restartLanguageServer';
    this.updateStatusBar('starting');
    this.syncStatusBarVisibility();

    this.editorListener = vscode.window.onDidChangeActiveTextEditor(() => {
      this.syncStatusBarVisibility();
    });
    this.configListener = vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration('cy.pythonPath') ||
        event.affectsConfiguration('cy.compilerRoot')
      ) {
        void this.restart();
      } else if (
        event.affectsConfiguration('cy.analysis.typeflowDiagnostics') &&
        this.client
      ) {
        const typeflowEnabled = vscode.workspace
          .getConfiguration('cy')
          .get<boolean>('analysis.typeflowDiagnostics', false);
        void this.client.sendNotification('workspace/didChangeConfiguration', {
          settings: {
            cy: {
              analysis: {
                typeflowDiagnostics: typeflowEnabled
              }
            }
          }
        });
      }
    });
  }

  public async start(): Promise<void> {
    if (this.client) {
      return;
    }
    this.updateStatusBar('starting');
    const toolchain = resolveToolchainPaths(this.context.extensionPath);
    if (toolchain.pythonFallbackNote) {
      this.outputChannel.appendLine(`[Cy LSP] ${toolchain.pythonFallbackNote}`);
    }
    this.outputChannel.appendLine(
      `[Cy LSP] pythonPath=${toolchain.pythonPath} | compilerRoot=${toolchain.compilerRoot}`
    );
    if (!fs.existsSync(path.join(toolchain.lspSrcRoot, 'cy_lang_server'))) {
      this.updateStatusBar('error');
      const msg = `Cy Language Server package not found at ${toolchain.lspSrcRoot}. Set "cy.compilerRoot" in VS Code settings.`;
      this.outputChannel.appendLine(`[Cy LSP] ${msg}`);
      void vscode.window.showErrorMessage(msg, 'Open Log').then((choice) => {
        if (choice === 'Open Log') {
          this.outputChannel.show(true);
        }
      });
      return;
    }

    const typeflowDiagnostics = vscode.workspace
      .getConfiguration('cy')
      .get<boolean>('analysis.typeflowDiagnostics', false);
    const args = ['-m', 'cy_lang_server', '--stdio', '--compiler-root', toolchain.compilerRoot];
    const serverOptions: ServerOptions = {
      command: toolchain.pythonPath,
      args,
      options: {
        cwd: toolchain.compilerRoot,
        env: buildPythonPathEnv(toolchain)
      }
    };
    const clientOptions: LanguageClientOptions = {
      documentSelector: [{ scheme: 'file', language: 'cy' }],
      outputChannel: this.outputChannel,
      initializationOptions: {
        compilerRoot: toolchain.compilerRoot,
        typeflowDiagnostics
      }
    };
    const client = new LanguageClient(
      'cy-lang-server',
      'Cy Language Server',
      serverOptions,
      clientOptions
    );
    this.client = client;
    client.onDidChangeState((change) => {
      if (this.client !== client) {
        return;
      }
      if (change.newState === State.Running) {
        this.updateStatusBar('running');
      } else if (change.newState === State.Starting) {
        this.updateStatusBar('starting');
      } else {
        this.updateStatusBar('stopped');
      }
    });
    try {
      await client.start();
      this.updateStatusBar('running');
    } catch (err) {
      if (this.client === client) {
        this.client = undefined;
      }
      this.updateStatusBar('error');
      const errMsg = `Failed to start Cy Language Server: ${String(err)}`;
      this.outputChannel.appendLine(`[Cy LSP] ${errMsg}`);
      void vscode.window.showErrorMessage(errMsg, 'Open Cy Log').then((choice) => {
        if (choice === 'Open Cy Log') {
          this.outputChannel.show(true);
        }
      });
    }
  }

  public async restart(): Promise<void> {
    await this.stop();
    await this.start();
  }

  public async stop(): Promise<void> {
    if (!this.client) {
      return;
    }
    const active = this.client;
    this.client = undefined;
    this.updateStatusBar('stopped');
    if (active.isRunning()) {
      try {
        await active.stop();
      } catch {
        // Ignore transport teardown errors when the server already exited.
      }
    }
  }

  public dispose(): void {
    this.editorListener.dispose();
    this.configListener.dispose();
    this.statusBarItem.dispose();
    void this.stop();
    this.outputChannel.dispose();
  }

  private updateStatusBar(state: 'starting' | 'running' | 'stopped' | 'error'): void {
    if (state === 'running') {
      this.statusBarItem.text = '$(check) Cy';
      this.statusBarItem.tooltip = 'Cy Language Server is running (click to restart)';
    } else if (state === 'starting') {
      this.statusBarItem.text = '$(sync~spin) Cy';
      this.statusBarItem.tooltip = 'Starting Cy Language Server...';
    } else if (state === 'error') {
      this.statusBarItem.text = '$(warning) Cy';
      this.statusBarItem.tooltip = 'Cy Language Server failed to start (click to retry)';
    } else {
      this.statusBarItem.text = '$(circle-slash) Cy';
      this.statusBarItem.tooltip = 'Cy Language Server stopped (click to start)';
    }
  }

  private syncStatusBarVisibility(): void {
    const activeDoc = vscode.window.activeTextEditor?.document;
    if (activeDoc && activeDoc.languageId === 'cy') {
      this.statusBarItem.show();
    } else {
      this.statusBarItem.hide();
    }
  }
}
