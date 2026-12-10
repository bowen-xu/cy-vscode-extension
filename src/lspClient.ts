import * as path from 'node:path';
import * as fs from 'node:fs';
import * as vscode from 'vscode';
import {
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions
} from 'vscode-languageclient/node.js';

export interface ResolvedToolchainPaths {
  readonly pythonPath: string;
  readonly compilerRoot: string;
  readonly lspSrcRoot: string;
  readonly dapSrcRoot: string;
  readonly lldbDapPath: string | undefined;
}

export function resolveToolchainPaths(extensionPath: string): ResolvedToolchainPaths {
  const config = vscode.workspace.getConfiguration('cy');
  const configuredPython = config.get<string>('pythonPath', '').trim();
  const defaultCondaPython = '/opt/homebrew/Caskroom/miniforge/base/envs/cylang/bin/python';
  const pythonPath =
    configuredPython && configuredPython !== 'python'
      ? configuredPython
      : fs.existsSync(defaultCondaPython)
        ? defaultCondaPython
        : configuredPython || 'python3';

  const configuredRoot = config.get<string>('compilerRoot', '').trim();
  const siblingRoot = path.resolve(extensionPath, '..');
  const compilerRoot =
    configuredRoot ||
    (fs.existsSync(path.join(siblingRoot, 'cyc'))
      ? siblingRoot
      : vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? siblingRoot);

  const lspSrcRoot = path.join(compilerRoot, 'lsp', 'src');
  const dapSrcRoot = path.join(compilerRoot, 'dap', 'src');
  const configuredLldbDap = config.get<string>('lldbDapPath', '').trim();
  const homebrewLldbDap = '/opt/homebrew/opt/llvm/bin/lldb-dap';
  const lldbDapPath =
    configuredLldbDap || (fs.existsSync(homebrewLldbDap) ? homebrewLldbDap : undefined);

  return {
    pythonPath,
    compilerRoot,
    lspSrcRoot,
    dapSrcRoot,
    lldbDapPath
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

  public constructor(private readonly context: vscode.ExtensionContext) {
    this.outputChannel = vscode.window.createOutputChannel('Cy Language Server');
  }

  public async start(): Promise<void> {
    if (this.client) {
      return;
    }
    const toolchain = resolveToolchainPaths(this.context.extensionPath);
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
      outputChannel: this.outputChannel
    };
    this.client = new LanguageClient(
      'cy-lang-server',
      'Cy Language Server',
      serverOptions,
      clientOptions
    );
    await this.client.start();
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
    await active.stop();
  }

  public dispose(): void {
    void this.stop();
    this.outputChannel.dispose();
  }
}
