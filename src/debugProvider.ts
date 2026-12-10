import * as path from 'node:path';
import * as vscode from 'vscode';
import { buildPythonPathEnv, resolveToolchainPaths } from './lspClient.js';

export class CyDebugConfigurationProvider implements vscode.DebugConfigurationProvider {
  public resolveDebugConfiguration(
    folder: vscode.WorkspaceFolder | undefined,
    config: vscode.DebugConfiguration
  ): vscode.ProviderResult<vscode.DebugConfiguration> {
    if (!config.type && !config.request && !config.name) {
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.languageId === 'cy') {
        config.type = 'cy';
        config.name = 'Cy Debugger: Current File';
        config.request = 'launch';
        config.program = '${file}';
        config.console = 'integratedTerminal';
      }
    }

    if (!config.program) {
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.languageId === 'cy') {
        config.program = editor.document.uri.fsPath;
      } else {
        void vscode.window.showErrorMessage('Cannot launch Cy Debugger: no active .cy file found.');
        return undefined;
      }
    }

    if (!config.cwd) {
      config.cwd = folder?.uri.fsPath ?? path.dirname(String(config.program));
    }
    if (!config.console) {
      config.console = 'integratedTerminal';
    }
    return config;
  }
}

export class CyDebugAdapterDescriptorFactory implements vscode.DebugAdapterDescriptorFactory {
  public constructor(private readonly extensionPath: string) {}

  public createDebugAdapterDescriptor(
    _session: vscode.DebugSession
  ): vscode.ProviderResult<vscode.DebugAdapterDescriptor> {
    const toolchain = resolveToolchainPaths(this.extensionPath);
    const args = ['-m', 'cy_lang_dap', '--stdio', '--compiler-root', toolchain.compilerRoot];
    if (toolchain.lldbDapPath) {
      args.push('--lldb-dap-path', toolchain.lldbDapPath);
    }
    return new vscode.DebugAdapterExecutable(toolchain.pythonPath, args, {
      cwd: toolchain.compilerRoot,
      env: buildPythonPathEnv(toolchain)
    });
  }
}
