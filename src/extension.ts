import * as path from 'node:path';
import * as vscode from 'vscode';
import { CyBuildFailureReporter } from './buildFeedback.js';
import {
  CyDebugAdapterDescriptorFactory,
  CyDebugConfigurationProvider
} from './debugProvider.js';
import { quotePosixArg } from './debugConfigCore.js';
import { CyInlineValuesProvider } from './inlineValuesProvider.js';
import {
  buildPythonPathEnv,
  CyLspClientManager,
  resolveToolchainPaths
} from './lspClient.js';

let lspManager: CyLspClientManager | undefined;
let runTerminal: vscode.Terminal | undefined;

async function waitForShellIntegration(
  terminal: vscode.Terminal,
  timeoutMs: number
): Promise<vscode.TerminalShellIntegration | undefined> {
  if (terminal.shellIntegration) {
    return terminal.shellIntegration;
  }
  return new Promise<vscode.TerminalShellIntegration | undefined>((resolve) => {
    const timer = setTimeout(() => {
      sub.dispose();
      resolve(terminal.shellIntegration);
    }, timeoutMs);
    const sub = vscode.window.onDidChangeTerminalShellIntegration((ev) => {
      if (ev.terminal === terminal) {
        clearTimeout(timer);
        sub.dispose();
        resolve(ev.shellIntegration);
      }
    });
  });
}

async function resolveTargetCyUri(uri?: vscode.Uri): Promise<vscode.Uri | undefined> {
  if (uri && uri.fsPath.endsWith('.cy')) {
    for (const doc of vscode.workspace.textDocuments) {
      if (doc.isDirty && doc.uri.fsPath === uri.fsPath) {
        await doc.save();
      }
    }
    return uri;
  }
  const active = vscode.window.activeTextEditor?.document;
  if (active && active.languageId === 'cy') {
    if (active.isDirty) {
      await active.save();
    }
    return active.uri;
  }
  void vscode.window.showErrorMessage('Please open a .cy file first.');
  return undefined;
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  lspManager = new CyLspClientManager(context);
  context.subscriptions.push(lspManager);

  const configProvider = new CyDebugConfigurationProvider();
  context.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider('cy', configProvider),
    vscode.debug.registerDebugConfigurationProvider(
      'cy',
      configProvider,
      vscode.DebugConfigurationProviderTriggerKind.Dynamic
    ),
    vscode.debug.registerDebugAdapterDescriptorFactory(
      'cy',
      new CyDebugAdapterDescriptorFactory(context.extensionPath)
    ),
    vscode.languages.registerInlineValuesProvider(
      { language: 'cy' },
      new CyInlineValuesProvider()
    ),
    new CyBuildFailureReporter()
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('cy.runFile', async (uri?: vscode.Uri) => {
      const target = await resolveTargetCyUri(uri);
      if (!target) {
        return;
      }
      const toolchain = resolveToolchainPaths(context.extensionPath);
      const folder = vscode.workspace.getWorkspaceFolder(target);
      const runCwd = folder?.uri.fsPath ?? path.dirname(target.fsPath);
      const isNewTerminal = !runTerminal || runTerminal.exitStatus !== undefined;
      if (isNewTerminal) {
        runTerminal = vscode.window.createTerminal({
          name: 'Cy',
          cwd: runCwd,
          env: buildPythonPathEnv(toolchain)
        });
      }
      const activeTerminal = runTerminal!;
      activeTerminal.show(true);
      const cmdLine =
        process.platform === 'win32'
          ? `${JSON.stringify(toolchain.pythonPath)} -m cyc.main run ${JSON.stringify(target.fsPath)}`
          : `/usr/bin/env ${quotePosixArg(toolchain.pythonPath)} -m cyc.main run ${quotePosixArg(target.fsPath)}`;
      const shellInt = isNewTerminal
        ? await waitForShellIntegration(activeTerminal, 2500)
        : activeTerminal.shellIntegration;
      if (shellInt) {
        shellInt.executeCommand(cmdLine);
      } else {
        activeTerminal.sendText(cmdLine, true);
      }
    }),
    vscode.commands.registerCommand('cy.debugFile', async (uri?: vscode.Uri) => {
      const target = await resolveTargetCyUri(uri);
      if (!target) {
        return;
      }
      const folder = vscode.workspace.getWorkspaceFolder(target);
      await vscode.debug.startDebugging(folder, {
        name: 'Cy Debugger: Current File',
        type: 'cy',
        request: 'launch',
        program: target.fsPath,
        cwd: folder?.uri.fsPath ?? path.dirname(target.fsPath),
        console: 'integratedTerminal',
        internalConsoleOptions: 'neverOpen'
      });
    }),
    vscode.commands.registerCommand('cy.restartLanguageServer', async () => {
      if (lspManager) {
        await lspManager.restart();
        void vscode.window.showInformationMessage('Cy Language Server restarted.');
      }
    })
  );

  await lspManager.start();
}

export async function deactivate(): Promise<void> {
  if (lspManager) {
    await lspManager.stop();
  }
}
