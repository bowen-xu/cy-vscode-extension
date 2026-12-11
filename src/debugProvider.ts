import * as vscode from 'vscode';
import {
  createInitialCyDebugConfigurations,
  resolveCyLaunchConfiguration,
  type RawCyDebugConfig
} from './debugConfigCore.js';
import { buildPythonPathEnv, resolveToolchainPaths } from './lspClient.js';

export class CyDebugConfigurationProvider implements vscode.DebugConfigurationProvider {
  public provideDebugConfigurations(
    _folder: vscode.WorkspaceFolder | undefined
  ): vscode.ProviderResult<vscode.DebugConfiguration[]> {
    return createInitialCyDebugConfigurations() as vscode.DebugConfiguration[];
  }

  public resolveDebugConfiguration(
    folder: vscode.WorkspaceFolder | undefined,
    config: vscode.DebugConfiguration
  ): vscode.ProviderResult<vscode.DebugConfiguration> {
    const editor = vscode.window.activeTextEditor;
    const activeCtx = editor
      ? {
          languageId: editor.document.languageId,
          fsPath: editor.document.uri.fsPath
        }
      : undefined;

    const outcome = resolveCyLaunchConfiguration(
      config as RawCyDebugConfig,
      folder?.uri.fsPath,
      activeCtx
    );
    if (outcome.errorMessage || !outcome.config) {
      void vscode.window.showErrorMessage(
        outcome.errorMessage ?? 'Failed to resolve Cy debug configuration.'
      );
      return undefined;
    }
    return outcome.config as vscode.DebugConfiguration;
  }

  public async resolveDebugConfigurationWithSubstitutedVariables(
    _folder: vscode.WorkspaceFolder | undefined,
    config: vscode.DebugConfiguration
  ): Promise<vscode.DebugConfiguration | undefined> {
    const programPath = typeof config.program === 'string' ? config.program : '';
    if (programPath) {
      for (const doc of vscode.workspace.textDocuments) {
        if (doc.isDirty && doc.uri.fsPath === programPath) {
          await doc.save();
        }
      }
    }
    if (config.console !== 'internalConsole' && !config.internalConsoleOptions) {
      config.internalConsoleOptions = 'neverOpen';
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
