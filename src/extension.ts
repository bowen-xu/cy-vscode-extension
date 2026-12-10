import * as path from 'node:path';
import * as vscode from 'vscode';
import {
  CyDebugAdapterDescriptorFactory,
  CyDebugConfigurationProvider
} from './debugProvider.js';
import { CyInlineValuesProvider } from './inlineValuesProvider.js';
import {
  buildPythonPathEnv,
  CyLspClientManager,
  resolveToolchainPaths
} from './lspClient.js';

let lspManager: CyLspClientManager | undefined;
let runTerminal: vscode.Terminal | undefined;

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
    )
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
      if (!runTerminal || runTerminal.exitStatus !== undefined) {
        runTerminal = vscode.window.createTerminal({
          name: 'Cy',
          cwd: runCwd,
          env: buildPythonPathEnv(toolchain)
        });
      }
      runTerminal.show(true);
      const quotedPy = JSON.stringify(toolchain.pythonPath);
      const quotedFile = JSON.stringify(target.fsPath);
      runTerminal.sendText(`${quotedPy} -m cyc.main run ${quotedFile}`);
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
        console: 'integratedTerminal'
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
